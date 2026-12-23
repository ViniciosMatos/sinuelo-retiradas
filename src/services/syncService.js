import { supabase } from '../supabase';
import { db } from '../db/db';
import { getTodayBR } from '../utils/dateUtils';

export const COOLDOWN_BUSCA_MS = 180000; // 3 minutos
export const CHAVE_ULTIMA_BUSCA = 'ultima_busca_os';
export const CHAVE_HORA_SYNC = 'hora_ultima_sincronizacao';

/**
 * Faxina Automática de O.S. Antigas:
 * - Executada na inicialização do app e no início de baixarCargaDoDia().
 * - Remove do IndexedDB local tarefas onde data_agendada !== hoje E status_sincronizacao !== 'pendente'.
 * - Remove registros filhos correspondentes na tabela local equipamentos (onde os_id pertence às ordens removidas).
 * - Trava de Segurança: NUNCA apaga registros locais com status_sincronizacao === 'pendente', independentemente da data.
 */
export async function limparOrdensAntigas() {
  try {
    const hoje = getTodayBR();
    const todasLocais = await db.ordens_servico.toArray();

    // Filtra tarefas já sincronizadas de dias anteriores
    // Trava de segurança: nunca apagar ordens pendentes de envio ou com rascunhos locais
    const paraRemover = todasLocais.filter((os) => {
      const temRascunhoFotos =
        os.fotos_por_equipamento &&
        typeof os.fotos_por_equipamento === 'object' &&
        Object.keys(os.fotos_por_equipamento).length > 0;
      const isPendente =
        os.status_sincronizacao === 'pendente' ||
        os.sync_status === 'pendente' ||
        temRascunhoFotos;
      if (isPendente) return false;

      const dataOS = os.data_agendada || os.data || '';
      return dataOS && dataOS !== hoje;
    });

    if (paraRemover.length === 0) {
      return 0;
    }

    const idsParaRemover = paraRemover
      .map((os) => os.id)
      .filter((id) => id !== undefined && id !== null);

    for (const osId of idsParaRemover) {
      // Remove equipamentos e histórico local vinculados à OS antiga
      try {
        await db.equipamentos.where('os_id').equals(osId).delete();
        await db.historico_improdutivas.where('os_id').equals(osId).delete();
        if (typeof osId === 'number') {
          await db.equipamentos.where('os_id').equals(String(osId)).delete();
          await db.historico_improdutivas.where('os_id').equals(String(osId)).delete();
        } else if (!isNaN(Number(osId))) {
          await db.equipamentos.where('os_id').equals(Number(osId)).delete();
          await db.historico_improdutivas.where('os_id').equals(Number(osId)).delete();
        }
      } catch (eqErr) {
        console.warn(`Aviso ao remover equipamentos/histórico da OS ${osId}:`, eqErr);
      }

      // Remove a OS antiga do Dexie
      try {
        await db.ordens_servico.delete(osId);
      } catch (osErr) {
        console.warn(`Aviso ao remover OS ${osId} do Dexie:`, osErr);
      }
    }

    console.log(`[Faxina] ${idsParaRemover.length} O.S. antigas sincronizadas removidas do cache local.`);
    return idsParaRemover.length;
  } catch (err) {
    console.warn('Erro ao executar limparOrdensAntigas no Dexie:', err);
    return 0;
  }
}

/**
 * Passo 1 - A) Baixa O.S. do Supabase com Merge Inteligente no Dexie.js:
 * - Executa faxina no Dexie para manter o app zerado no início do dia.
 * - Cooldown de 3 minutos (180.000 ms) via sessionStorage (ignorado quando force === true).
 * - Filtra estritamente pelo técnico logado e pela data de hoje no Supabase:
 *   .from('ordens_servico').select('*, equipamentos(*)').eq('tecnico_id', userId).eq('data_agendada', hoje)
 * - Identifica O.S. locais pendentes de envio (status_sincronizacao === 'pendente').
 * - NUNCA sobrescreve nem apaga O.S. locais pendentes de sincronização.
 * - Adiciona novas O.S. não presentes no dispositivo.
 * - Atualiza apenas O.S. já totalmente sincronizadas.
 */
export async function baixarCargaDoDia(force = false) {
  // 1. Faxina automática no início de cada busca
  await limparOrdensAntigas();

  if (!navigator.onLine) {
    return { 
      total: 0, 
      ordens: [], 
      novas: 0, 
      atualizadas: 0, 
      pendentesPreservadas: 0, 
      semConexao: true 
    };
  }

  // 2. Cooldown de 3 minutos para economia de bateria e dados (salvo em sessionStorage)
  if (!force) {
    const ultimaBuscaStr = sessionStorage.getItem(CHAVE_ULTIMA_BUSCA);
    if (ultimaBuscaStr) {
      const ultimaBusca = Number(ultimaBuscaStr);
      const agora = Date.now();
      if (!isNaN(ultimaBusca) && agora - ultimaBusca < COOLDOWN_BUSCA_MS) {
        const segundosRestantes = Math.round((COOLDOWN_BUSCA_MS - (agora - ultimaBusca)) / 1000);
        console.log(`[Cooldown] Busca de novas O.S. em cooldown (${segundosRestantes}s restantes).`);
        return { 
          total: 0, 
          ordens: [], 
          novas: 0, 
          atualizadas: 0, 
          pendentesPreservadas: 0, 
          ignoradoPorCooldown: true 
        };
      }
    }
  }

  const hoje = getTodayBR();

  // 3. Identifica técnico autenticado (userId)
  let userId = null;
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      userId = user.id;
      try {
        const { data: usuario } = await supabase
          .from('usuarios')
          .select('id')
          .or(`id.eq.${user.id},email.eq.${user.email}`)
          .maybeSingle();
        if (usuario?.id) {
          userId = usuario.id;
        }
      } catch (uErr) {
        // mantém user.id se busca em usuarios falhar
      }
    }
  } catch (authErr) {
    console.warn('Aviso ao obter técnico autenticado no Supabase:', authErr);
  }

  if (!userId) {
    console.warn('Nenhum técnico logado identificado para baixar carga.');
    return { total: 0, ordens: [], novas: 0, atualizadas: 0, pendentesPreservadas: 0 };
  }

  // 4. Busca remota estrita: técnico logado + data de hoje
  const { data: ordens, error } = await supabase
    .from('ordens_servico')
    .select('*, equipamentos(*), historico_improdutivas(*)')
    .eq('tecnico_id', userId)
    .eq('data_agendada', hoje);

  if (error) {
    console.error('Erro ao buscar ordens no Supabase:', error);
    throw error;
  }

  // Registra timestamp da busca bem-sucedida para o cooldown e para o cabeçalho
  try {
    const agoraTs = Date.now();
    sessionStorage.setItem(CHAVE_ULTIMA_BUSCA, String(agoraTs));
    const horaFormatada = `Atualizado às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    sessionStorage.setItem(CHAVE_HORA_SYNC, horaFormatada);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('rota_sincronizada', { detail: { hora: horaFormatada } }));
    }
  } catch (storageErr) {
    console.warn('Aviso ao registrar sessionStorage da busca:', storageErr);
  }

  if (!ordens || ordens.length === 0) {
    return { total: 0, ordens: [], novas: 0, atualizadas: 0, pendentesPreservadas: 0 };
  }

  // 5. Deduplicação in-memory de ordens remotas
  const dadosUnicos = ordens.reduce((acc, os) => {
    if (!acc.some((item) => item.numero_os === os.numero_os)) {
      acc.push(os);
    }
    return acc;
  }, []);

  // 6. Lê o banco local Dexie para mapear tarefas e identificar pendências de envio
  const todasLocais = await db.ordens_servico.toArray();

  const pendentesEnvioIds = new Set();
  const mapaLocaisPorId = new Map();
  const mapaLocaisPorNum = new Map();

  for (const local of todasLocais) {
    const temRascunhoFotos =
      local.fotos_por_equipamento &&
      typeof local.fotos_por_equipamento === 'object' &&
      Object.keys(local.fotos_por_equipamento).length > 0;
    const temRascunhoNaoEntregue =
      !local.sincronizado &&
      local.equipamentos_nao_entregues &&
      typeof local.equipamentos_nao_entregues === 'object' &&
      Object.keys(local.equipamentos_nao_entregues).length > 0;

    const isPendenteEnvio =
      local.status_sincronizacao === 'pendente' ||
      local.sync_status === 'pendente' ||
      (local.status && local.status !== 'PENDENTE' && !local.sincronizado) ||
      ((local.fotos_recolhimento && local.fotos_recolhimento.length > 0) && !local.sincronizado) ||
      temRascunhoFotos ||
      temRascunhoNaoEntregue;

    if (isPendenteEnvio) {
      if (local.id !== undefined && local.id !== null) {
        pendentesEnvioIds.add(String(local.id));
      }
      if (local.numero_os) {
        pendentesEnvioIds.add(String(local.numero_os));
      }
    }

    if (local.id !== undefined && local.id !== null) {
      mapaLocaisPorId.set(String(local.id), local);
    }
    if (local.numero_os) {
      mapaLocaisPorNum.set(String(local.numero_os), local);
    }
  }

  // 7. Merge inteligente: NUNCA sobrescreve O.S. pendente; adiciona novas; atualiza apenas sincronizadas
  let novas = 0;
  let atualizadas = 0;
  let pendentesPreservadas = 0;

  for (const remota of dadosUnicos) {
    const isLocalPendente =
      (remota.id && pendentesEnvioIds.has(String(remota.id))) ||
      (remota.numero_os && pendentesEnvioIds.has(String(remota.numero_os)));

    // NUNCA sobrescreve ou apaga O.S. local que esteja pendente de sincronização
    if (isLocalPendente) {
      pendentesPreservadas++;
      continue;
    }

    const localExistente =
      (remota.id && mapaLocaisPorId.get(String(remota.id))) ||
      (remota.numero_os && mapaLocaisPorNum.get(String(remota.numero_os)));

    const { historico_improdutivas: histRemoto, ...remotaLimpa } = remota;

    try {
      if (!localExistente) {
        // Nova O.S. vinda do Supabase ainda não presente no dispositivo
        await db.ordens_servico.put({
          ...remotaLimpa,
          sync_status: 'synced',
          status_sincronizacao: 'synced',
        });
        novas++;
      } else {
        // O.S. já existente e totalmente sincronizada: atualiza dados mantendo a PK local
        // Se foi reagendada no servidor (status === 'PENDENTE'), limpa flags locais antigas
        const resetReagendada =
          remotaLimpa.status === 'PENDENTE'
            ? {
                equipamentos_nao_entregues: null,
                fotos_por_equipamento: null,
                fotos_recolhimento: null,
                sincronizado: false,
              }
            : {};

        await db.ordens_servico.put({
          ...localExistente,
          ...remotaLimpa,
          ...resetReagendada,
          id: localExistente.id, // preserva ID local caso numérico no Dexie
          sync_status: 'synced',
          status_sincronizacao: 'synced',
        });
        atualizadas++;
      }
    } catch (saveErr) {
      console.warn(`Erro ao sincronizar OS ${remota.numero_os} no Dexie:`, saveErr);
    }

    // Sincroniza histórico de improdutivas vindo do Supabase (1:N) sem apagar registros locais não sincronizados
    if (Array.isArray(histRemoto)) {
      try {
        await db.historico_improdutivas
          .where('os_id')
          .equals(remota.id)
          .filter((h) => h.sincronizado !== false)
          .delete();

        if (histRemoto.length > 0) {
          const itensHist = histRemoto.map((h) => ({
            remote_id: h.id,
            os_id: h.os_id || remota.id,
            data_visita: h.data_visita,
            motivo: h.motivo,
            observacao_tecnico: h.observacao_tecnico || null,
            tecnico_id: h.tecnico_id || null,
            registrado_em: h.registrado_em,
            sincronizado: true,
          }));
          await db.historico_improdutivas.bulkAdd(itensHist);
        }
      } catch (histErr) {
        console.warn(`Aviso ao sincronizar histórico improdutivo da OS ${remota.numero_os}:`, histErr);
      }
    }

    // Sincroniza equipamentos embutidos da remota se houver
    if (remota.equipamentos && Array.isArray(remota.equipamentos)) {
      for (const eq of remota.equipamentos) {
        try {
          const localEq = await db.equipamentos.get(eq.id);
          // Se já foi recolhido localmente, não sobrescreve
          if (localEq && (localEq.foi_recolhido || localEq.recolhido)) {
            continue;
          }
          await db.equipamentos.put(eq);
        } catch (errEq) {
          console.warn(`Erro ao salvar equipamento embutido ${eq.id} no Dexie:`, errEq);
        }
      }
    }
  }

  // 8. Busca equipamentos previstos associados às OS baixadas caso não embutidos
  try {
    const osIds = dadosUnicos.map((o) => o.id).filter(Boolean);
    if (osIds.length > 0) {
      const { data: equipamentos, error: eqError } = await supabase
        .from('equipamentos')
        .select('*')
        .in('os_id', osIds);

      if (!eqError && equipamentos && equipamentos.length > 0) {
        for (const eq of equipamentos) {
          try {
            const localEq = await db.equipamentos.get(eq.id);
            // Se já foi recolhido localmente, não sobrescreve
            if (localEq && (localEq.foi_recolhido || localEq.recolhido)) {
              continue;
            }
            await db.equipamentos.put(eq);
          } catch (errEq) {
            console.warn(`Erro ao salvar equipamento ${eq.id} no Dexie:`, errEq);
          }
        }
      }
    }
  } catch (eqErr) {
    console.warn('Aviso ao sincronizar equipamentos previstos:', eqErr);
  }

  return { 
    total: novas + atualizadas, 
    novas, 
    atualizadas, 
    pendentesPreservadas,
    ordens: dadosUnicos 
  };
}

let isSyncing = false;

/**
 * Passo 1 - B) Sincronização automática instantânea (orientada a eventos):
 * Se online, faz upload das fotos para Supabase Storage, atualiza Supabase PostgreSQL
 * e atualiza Dexie local para status_sincronizacao = 'sincronizado'.
 */
export async function sincronizarPendentes() {
  if (!navigator.onLine) {
    return { total: 0 };
  }

  if (isSyncing) {
    return { total: 0 };
  }

  isSyncing = true;

  try {
    // 1. Busca no Dexie tarefas pendentes de sincronização
    const tarefasPendentesSync = await db.ordens_servico
      .filter((t) => 
        t.status_sincronizacao === 'pendente' ||
        t.sync_status === 'pendente' ||
        (t.status && t.status !== 'PENDENTE' && !t.sincronizado)
      )
      .toArray();

    if (tarefasPendentesSync.length === 0) {
      return { total: 0 };
    }

    let sincronizadasComSucesso = 0;

    for (const tarefa of tarefasPendentesSync) {
      // 2. Monta objeto de atualização — apenas colunas reais em ordens_servico
      const payload = {
        status: tarefa.status,
        observacao_tecnico: tarefa.observacao_tecnico || null,
        requer_verificacao: Boolean(tarefa.requer_verificacao),
        concluido_em: tarefa.status !== 'PENDENTE' ? (tarefa.concluido_em || new Date().toISOString()) : null,
      };

      // 3. Update na tabela ordens_servico do Supabase
      let query = supabase.from('ordens_servico').update(payload);
      if (tarefa.id && isNaN(Number(tarefa.id))) {
        query = query.eq('id', tarefa.id);
      } else if (tarefa.numero_os) {
        query = query.eq('numero_os', tarefa.numero_os);
      } else {
        query = query.eq('id', tarefa.id);
      }

      const { error: updateError } = await query;

      if (updateError) {
        console.error(`Erro ao atualizar OS ${tarefa.numero_os} no Supabase:`, updateError);
        throw updateError;
      }

      // 4. Sincroniza equipamentos (único envio de fotos, sem duplicidade)
      try {
        const fotosPorEquip = (tarefa.fotos_por_equipamento && typeof tarefa.fotos_por_equipamento === 'object')
          ? tarefa.fotos_por_equipamento
          : {};

        const equipLocais = await db.equipamentos.where({ os_id: tarefa.id }).toArray();

        for (const eq of equipLocais) {
          if (eq.foi_recolhido) {
            let fotoUrl = null;
            // Busca pelo ID ou pela chave temporária (equipamentos extras)
            const item = fotosPorEquip[String(eq.id)] || (eq.temp_key ? fotosPorEquip[eq.temp_key] : null);
            const blob = (item instanceof Blob) ? item : (item?.file || item?.blob);

            if (blob instanceof Blob) {
              const mimeMap = {
                'image/png': 'png',
                'image/webp': 'webp',
                'image/jpeg': 'jpg',
                'image/jpg': 'jpg',
              };
              const ext = mimeMap[blob.type] || 'jpg';
              const nome = `${tarefa.numero_os}_${eq.is_extra ? `extra_${Date.now()}` : eq.id}.${ext}`;
              const { error: upErr } = await supabase.storage
                .from('fotos-os')
                .upload(nome, blob, { contentType: blob.type || 'image/jpeg', upsert: true });

              if (upErr) {
                console.error(`Falha upload foto equipamento ${eq.id}:`, upErr);
                throw upErr;
              }
              const { data: urlData } = supabase.storage.from('fotos-os').getPublicUrl(nome);
              fotoUrl = urlData?.publicUrl || null;
            } else if (typeof item === 'string' && item.startsWith('http')) {
              fotoUrl = item;
            }

            // Opção 1: Equipamentos extras recebem INSERT com MAC "EXTRA" conectando à OS
            if (eq.is_extra || eq.mac_esperado === 'EXTRA') {
              const { data: insData, error: insErr } = await supabase
                .from('equipamentos')
                .insert([{
                  os_id: tarefa.id,
                  mac_esperado: 'EXTRA',
                  foi_recolhido: true,
                  foto_url: fotoUrl,
                }])
                .select()
                .single();

              if (!insErr && insData?.id) {
                await db.equipamentos.update(eq.id, { id: insData.id, foto_url: fotoUrl });
              } else if (insErr) {
                console.warn('Erro ao inserir equipamento extra no Supabase:', insErr);
              }
            } else {
              // Equipamento padrão existente na OS
              await supabase
                .from('equipamentos')
                .update({ foi_recolhido: true, ...(fotoUrl ? { foto_url: fotoUrl } : {}) })
                .eq('id', eq.id);
            }
          } else {
            // Equipamento não entregue / não recolhido
            await supabase
              .from('equipamentos')
              .update({ foi_recolhido: false, foto_url: null })
              .eq('id', eq.id);
          }
        }
      } catch (eqSyncErr) {
        console.warn('Erro ao sincronizar equipamentos/fotos (mantendo O.S. pendente para retentativa):', eqSyncErr);
        throw eqSyncErr;
      }

      // Insere histórico de improdutiva no Supabase a partir da tabela local historico_improdutivas
      if (tarefa.status === 'IMPRODUTIVA') {
        const histLocaisPendentes = await db.historico_improdutivas
          .where('os_id')
          .equals(tarefa.id)
          .filter((h) => h.sincronizado === false)
          .toArray();

        if (histLocaisPendentes.length > 0) {
          for (const h of histLocaisPendentes) {
            const { error: histInsErr } = await supabase
              .from('historico_improdutivas')
              .insert([{
                os_id: tarefa.id,
                data_visita: h.data_visita || tarefa.data_agendada || getTodayBR(),
                motivo: h.motivo || 'Não informado',
                observacao_tecnico: h.observacao_tecnico || tarefa.observacao_tecnico || null,
                tecnico_id: h.tecnico_id || tarefa.tecnico_id || null,
                registrado_em: h.registrado_em || payload.concluido_em || new Date().toISOString(),
              }]);

            if (histInsErr) {
              console.error(`Erro ao inserir historico_improdutivas da OS ${tarefa.numero_os}:`, histInsErr);
              throw histInsErr;
            }

            await db.historico_improdutivas.update(h.id, { sincronizado: true });
          }
        }
      }

      // 5. Atualiza registro no Dexie marcando status_sincronizacao = 'sincronizado'
      await db.ordens_servico.update(tarefa.id, {
        status_sincronizacao: 'sincronizado',
        sync_status: 'synced',
        sincronizado: true,
        fotos_por_equipamento: null,
        equipamentos_nao_entregues: null,
      });

      sincronizadasComSucesso++;
    }

    return { total: sincronizadasComSucesso };
  } finally {
    isSyncing = false;
  }
}

export const sincronizarConcluidas = sincronizarPendentes;
