import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import imageCompression from 'browser-image-compression';
import { db } from '../db/db';
import { getTodayBR, formatDateBR } from '../utils/dateUtils';
import { sincronizarPendentes } from '../services/syncService';
import { comprimirFotoMAC } from '../utils/imageCompression';
import { 
  X, 
  MapPin, 
  Navigation, 
  MessageCircle, 
  Phone, 
  Clock, 
  AlertTriangle, 
  Camera, 
  Image as ImageIcon,
  CheckCircle, 
  XCircle, 
  User, 
  Hash,
  Loader2,
  Trash2,
  Cloud,
  Router,
  Plus
} from 'lucide-react';

export default function ModalDetalhesOS({ os, onClose }) {
  // 2. Retenção da Aba de Encerramento Pós-Câmera
  // 'detalhes' | 'concluir' | 'improdutiva'
  const [abaAtiva, setAbaAtiva] = useState(() => {
    return (os?.id && sessionStorage.getItem(`modal_aba_ativa_${os.id}`)) || 'detalhes';
  });

  const mudarAba = (novaAba) => {
    setAbaAtiva(novaAba);
    try {
      if (novaAba && novaAba !== 'detalhes') {
        if (os?.id) sessionStorage.setItem(`modal_aba_ativa_${os.id}`, novaAba);
      } else {
        if (os?.id) sessionStorage.removeItem(`modal_aba_ativa_${os.id}`);
      }
    } catch (e) {
      console.warn('Erro ao salvar aba ativa no sessionStorage:', e);
    }
  };

  const handleFecharModal = () => {
    try {
      if (os?.id) {
        sessionStorage.removeItem(`modal_aba_ativa_${os.id}`);
        sessionStorage.removeItem(`aparelhos_extras_${os.id}`);
      }
    } catch (e) {}
    onClose();
  };
  
  // 1. Fotos indexadas por chave de equipamento: { [equipKey]: { file, previewUrl, equipamento_id } }
  const [fotos, setFotos] = useState({});
  // 3. Equipamentos marcados individualmente como 'Não Entregue': { [equipKey]: true }
  const [naoEntregues, setNaoEntregues] = useState({});

  const [comprimindoKeys, setComprimindoKeys] = useState({});
  const [salvando, setSalvando] = useState(false);
  const [equipamentosPrevistos, setEquipamentosPrevistos] = useState([]);
  const urlsAtivasRef = useRef(new Set());

  const registrarPreviewUrl = (url) => {
    if (typeof url === 'string' && url.startsWith('blob:')) {
      urlsAtivasRef.current.add(url);
    }
    return url;
  };

  const revogarPreviewUrl = (url) => {
    if (typeof url === 'string' && url.startsWith('blob:')) {
      urlsAtivasRef.current.delete(url);
      try {
        URL.revokeObjectURL(url);
      } catch {
        // URL já revogada anteriormente
      }
    }
  };

  useEffect(() => {
    const urls = urlsAtivasRef.current;
    return () => {
      urls.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // URL já revogada anteriormente
        }
      });
      urls.clear();
    };
  }, []);

  // Aparelhos extras com persistência no sessionStorage para sobreviver à abertura da câmera mobile
  const [aparelhosExtras, setAparelhosExtras] = useState(() => {
    if (!os?.id) return [];
    try {
      const salvo = sessionStorage.getItem(`aparelhos_extras_${os.id}`);
      return salvo ? JSON.parse(salvo) : [];
    } catch {
      return [];
    }
  });

  const salvarAparelhosExtras = (novosExtras) => {
    setAparelhosExtras(novosExtras);
    if (os?.id) {
      try {
        sessionStorage.setItem(`aparelhos_extras_${os.id}`, JSON.stringify(novosExtras));
      } catch (err) {
        console.warn('Erro ao salvar aparelhos extras:', err);
      }
    }
  };

  // Observação do Técnico (usada na Conclusão e na Improdutiva)
  const [motivoImprodutiva, setMotivoImprodutiva] = useState('Cliente ausente');
  const [obsTecnico, setObsTecnico] = useState(() => os?.observacao_tecnico || '');

  const historicoImprodutivas = useLiveQuery(
    () => (os?.id ? db.historico_improdutivas.where('os_id').equals(os.id).toArray() : []),
    [os?.id],
    []
  );

  useEffect(() => {
    if (os?.id) {
      setObsTecnico(os?.observacao_tecnico || '');
    }
  }, [os?.id]);

  // Endereço e Google Maps (com encadeamento opcional seguro)
  const enderecoCompleto = `${os?.endereco || ''}${os?.bairro ? ` - ${os.bairro}` : ''}${os?.cidade ? `, ${os.cidade}` : ''}`;
  const mapsUrl = os?.link_maps || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(enderecoCompleto)}`;
  
  // Lista de Contatos (CONTATO_1 e CONTATO_2)
  const listaContatos = [];
  const c1 = os?.telefone_1;
  const c2 = os?.telefone_2;
  if (c1 && String(c1).trim()) listaContatos.push(String(c1).trim());
  if (c2 && String(c2).trim() && String(c2).trim() !== String(c1).trim()) listaContatos.push(String(c2).trim());

  const obsCliente = os?.observacao_cliente;

  // Carrega fotos rascunho persistidas no Dexie caso o app da câmera tenha reciclado a RAM
  useEffect(() => {
    let ativo = true;
    async function carregarFotosSalvas() {
      if (!os?.id) return;
      try {
        const osLocal = await db.ordens_servico.get(os.id);
        if (ativo && (!osLocal?.status || osLocal?.status === 'PENDENTE')) {
          if (osLocal?.fotos_por_equipamento && typeof osLocal.fotos_por_equipamento === 'object') {
            const fotosRestauradas = {};
            for (const [k, v] of Object.entries(osLocal.fotos_por_equipamento)) {
              if (v) {
                const blob = v instanceof Blob ? v : (v?.file || v?.blob);
                // Nunca reutilizar blob: URL persistida no Dexie; sempre recriar a partir do Blob
                if (blob instanceof Blob) {
                  const pUrl = registrarPreviewUrl(URL.createObjectURL(blob));
                  fotosRestauradas[k] = {
                    file: blob,
                    previewUrl: pUrl,
                    equipamento_id: k
                  };
                }
              }
            }
            setFotos(fotosRestauradas);
          }
          if (osLocal?.equipamentos_nao_entregues && typeof osLocal.equipamentos_nao_entregues === 'object') {
            setNaoEntregues(osLocal.equipamentos_nao_entregues);
          }
        }
      } catch (err) {
        console.warn('Erro ao carregar fotos locais do Dexie:', err);
      }
    }
    carregarFotosSalvas();
    return () => { ativo = false; };
  }, [os?.id]);

  // URLs de fotos de OS já concluída (para exibição no card de histórico)
  const fotosConcluidaUrls = useMemo(() => {
    if (!Array.isArray(os?.fotos_recolhimento)) return [];
    return os.fotos_recolhimento.map((f) => {
      if (typeof f === 'string') return f;
      if (f instanceof Blob) return URL.createObjectURL(f);
      return null;
    }).filter(Boolean);
  }, [os?.fotos_recolhimento]);

  useEffect(() => {
    return () => {
      fotosConcluidaUrls.forEach((url) => {
        if (typeof url === 'string' && url.startsWith('blob:')) {
          try { URL.revokeObjectURL(url); } catch (e) {}
        }
      });
    };
  }, [fotosConcluidaUrls]);

  // Carrega lista de equipamentos / MACs vinculados à OS no Dexie
  useEffect(() => {
    let ativo = true;
    async function carregarEquipamentos() {
      if (!os) return;
      try {
        let items = [];

        // Tenta busca direta por os_id = os.id (funciona se os.id é o UUID Supabase)
        if (os.id) {
          items = await db.equipamentos.where({ os_id: os.id }).toArray();
        }

        // Se não achou (os.id é autoincrement Dexie), tenta via numero_os para obter UUID real
        if ((!items || items.length === 0) && os.numero_os) {
          const osLocal = await db.ordens_servico.where({ numero_os: os.numero_os }).first();
          if (osLocal && osLocal.id && osLocal.id !== os.id) {
            items = await db.equipamentos.where({ os_id: osLocal.id }).toArray();
          }
        }

        if (!items) items = [];

        if (ativo) {
          setEquipamentosPrevistos(items);
        }
      } catch (err) {
        console.error('Erro ao buscar equipamentos previstos no Dexie:', err);
      }
    }
    carregarEquipamentos();
    return () => { ativo = false; };
  }, [os?.id, os?.numero_os]);

  // Comprime via createImageBitmap subamostrado (baixa RAM) antes de fallback para browser-image-compression
  const comprimirParaBlob = async (file) => {
    try {
      const blob = await comprimirFotoMAC(file);
      if (blob instanceof Blob) return blob;
    } catch (errCanvas) {
      console.warn('Fallback para browser-image-compression:', errCanvas);
    }

    let resultado;
    try {
      resultado = await imageCompression(file, {
        maxSizeMB: 0.25,
        maxWidthOrHeight: 800,
        useWebWorker: false,
      });
    } catch (errLib) {
      console.warn('Falha na compressão secundária (desconectando bytes do arquivo):', errLib);
      resultado = file;
    }

    if (resultado instanceof Blob && resultado !== file) {
      return resultado;
    }

    const buffer = await resultado.arrayBuffer();
    return new Blob([buffer], { type: resultado.type || file.type || 'image/jpeg' });
  };

  // Atualização atômica de rascunho no Dexie (evita corrida entre capturas rápidas)
  const atualizarRascunhoDexie = async (updater) => {
    if (!os?.id) return;
    await db.transaction('rw', db.ordens_servico, async () => {
      const osLocal = await db.ordens_servico.get(os.id);
      if (!osLocal) return;
      const patch = updater(osLocal);
      if (patch) {
        await db.ordens_servico.update(os.id, patch);
      }
    });
  };

  // Captura de foto mobile resiliente: não renderiza arquivo bruto na RAM antes de comprimir
  const handleCapturaFoto = async (eqId, e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setNaoEntregues((prev) => {
      if (!prev[eqId]) return prev;
      const copy = { ...prev };
      delete copy[eqId];
      return copy;
    });

    setComprimindoKeys((prev) => ({ ...prev, [eqId]: true }));

    try {
      const blobComprimido = await comprimirParaBlob(file);
      const previewComprimido = registrarPreviewUrl(URL.createObjectURL(blobComprimido));

      setFotos((prev) => {
        if (prev[eqId]?.previewUrl && prev[eqId].previewUrl !== previewComprimido) {
          revogarPreviewUrl(prev[eqId].previewUrl);
        }
        return {
          ...prev,
          [eqId]: {
            file: blobComprimido,
            previewUrl: previewComprimido,
            equipamento_id: eqId,
          },
        };
      });

      await atualizarRascunhoDexie((osLocal) => {
        const fotosAtuais = (osLocal.fotos_por_equipamento && typeof osLocal.fotos_por_equipamento === 'object')
          ? { ...osLocal.fotos_por_equipamento }
          : {};
        fotosAtuais[eqId] = blobComprimido;

        const patch = { fotos_por_equipamento: fotosAtuais };
        if (osLocal.equipamentos_nao_entregues?.[eqId]) {
          const naoEnt = { ...osLocal.equipamentos_nao_entregues };
          delete naoEnt[eqId];
          patch.equipamentos_nao_entregues = naoEnt;
        }
        return patch;
      });
    } catch (err) {
      console.error('Erro ao processar/persistir foto no dispositivo:', err);
      alert('Não foi possível salvar a foto localmente. Tente capturar novamente.');
    } finally {
      setComprimindoKeys((prev) => {
        const next = { ...prev };
        delete next[eqId];
        return next;
      });
    }
  };

  const handleRemoverFotoEquipamento = async (eqId) => {
    setFotos((prev) => {
      const copy = { ...prev };
      if (copy[eqId]?.previewUrl) {
        revogarPreviewUrl(copy[eqId].previewUrl);
      }
      delete copy[eqId];
      return copy;
    });

    try {
      await atualizarRascunhoDexie((osLocal) => {
        if (!osLocal.fotos_por_equipamento) return null;
        const fotosAtualizadas = { ...osLocal.fotos_por_equipamento };
        delete fotosAtualizadas[eqId];
        return { fotos_por_equipamento: fotosAtualizadas };
      });
    } catch (err) {
      console.warn('Erro ao remover foto do Dexie:', err);
    }
  };

  // 3. Botão 'Não Entregue' Individual por MAC com persistência atômica no Dexie
  const handleToggleNaoEntregue = async (eqId) => {
    const novoStatusNaoEntregue = !naoEntregues[eqId];

    setNaoEntregues((prev) => {
      const next = { ...prev };
      if (novoStatusNaoEntregue) {
        next[eqId] = true;
      } else {
        delete next[eqId];
      }
      return next;
    });

    if (novoStatusNaoEntregue) {
      setFotos((prev) => {
        if (!prev[eqId]) return prev;
        const copy = { ...prev };
        if (copy[eqId]?.previewUrl) {
          revogarPreviewUrl(copy[eqId].previewUrl);
        }
        delete copy[eqId];
        return copy;
      });
    }

    try {
      await atualizarRascunhoDexie((osLocal) => {
        const naoEntAtual = (osLocal.equipamentos_nao_entregues && typeof osLocal.equipamentos_nao_entregues === 'object')
          ? { ...osLocal.equipamentos_nao_entregues }
          : {};
        if (novoStatusNaoEntregue) {
          naoEntAtual[eqId] = true;
        } else {
          delete naoEntAtual[eqId];
        }

        const patch = { equipamentos_nao_entregues: naoEntAtual };
        if (novoStatusNaoEntregue && osLocal.fotos_por_equipamento?.[eqId]) {
          const fotosAtuais = { ...osLocal.fotos_por_equipamento };
          delete fotosAtuais[eqId];
          patch.fotos_por_equipamento = fotosAtuais;
        }
        return patch;
      });
    } catch (errDexie) {
      console.warn('Erro ao persistir estado de não entregue no Dexie:', errDexie);
    }
  };

  const handleAdicionarAparelhoExtra = () => {
    const novoIndex = aparelhosExtras.length + 1;
    const novos = [
      ...aparelhosExtras,
      { key: `extra-${os?.id || 'os'}-${Date.now()}-${novoIndex}`, mac_esperado: `Aparelho Extra #${novoIndex}`, isExtra: true },
    ];
    salvarAparelhosExtras(novos);
  };

  const handleRemoverAparelhoExtra = (keyParaRemover) => {
    const novos = aparelhosExtras.filter((item) => item.key !== keyParaRemover);
    salvarAparelhosExtras(novos);
    handleRemoverFotoEquipamento(keyParaRemover);
  };

  // Lista unificada para o formulário de recolhimento
  const listaRecolhimento = equipamentosPrevistos.length > 0 
    ? [...equipamentosPrevistos, ...aparelhosExtras]
    : [
        { key: 'avulso-1', mac_esperado: 'Aparelho Recolhido (ONU/Roteador)', isPadrao: true },
        ...aparelhosExtras
      ];

  // 3. Regra de Habilitação do Botão 'Concluir O.S.':
  // O botão 'Concluir' deve ser habilitado quando todos os equipamentos da O.S. possuírem um status definido
  // (ou seja, para cada equipamento em os.equipamentos, deve haver foto em fotos[eq.id] OU estar marcado com nao_entregue === true).
  const totalEquipamentos = listaRecolhimento.length;
  const equipamentosDefinidosQtd = listaRecolhimento.filter((eq) => {
    const k = eq.id !== undefined && eq.id !== null ? String(eq.id) : (eq.key || eq.mac_esperado);
    const temFoto = Boolean(fotos[k]?.previewUrl || fotos[k]?.file);
    const isNaoEntregue = Boolean(naoEntregues[k]);
    return temFoto || isNaoEntregue;
  }).length;

  const todosEquipamentosDefinidos = totalEquipamentos > 0
    ? equipamentosDefinidosQtd === totalEquipamentos
    : Object.keys(fotos).length > 0;

  const totalFotosAnexadas = Object.keys(fotos).filter((k) => Boolean(fotos[k]?.previewUrl || fotos[k]?.file)).length;
  const temNaoEntregue = Object.values(naoEntregues).some(Boolean);

  // Flag de Auditoria (requer_verificacao):
  // Se pelo menos 1 equipamento da O.S. for marcado como 'Não Entregue'
  // (ou se o número de fotos capturadas for menor que o total de equipamentos e houver >1 equipamento),
  // defina requer_verificacao = true na Ordem de Serviço.
  const requerVerificacao = temNaoEntregue || (totalEquipamentos > 1 && totalFotosAnexadas < totalEquipamentos);

  const isComprimindoAlgum = Object.values(comprimindoKeys).some(Boolean);
  const podeConcluir = todosEquipamentosDefinidos && !isComprimindoAlgum && !salvando;

  // Encerramento Produtivo com salvamento local no Dexie e disparo imediato em background
  const handleSalvarConclusao = async (e) => {
    e.preventDefault();
    if (!podeConcluir) return;

    try {
      setSalvando(true);

      // Persistência no Dexie dos equipamentos:
      // Para equipamentos com foto -> foi_recolhido = true
      // Para equipamentos marcados como 'Não Entregue' -> foi_recolhido = false
      for (const eq of equipamentosPrevistos) {
        const eqId = eq.id !== undefined && eq.id !== null ? String(eq.id) : (eq.mac_esperado || '');
        const temFoto = Boolean(fotos[eqId]?.previewUrl || fotos[eqId]?.file || fotos[eqId]?.blob);
        const isNaoEntregue = Boolean(naoEntregues[eqId]);

        if (eq.id !== undefined && eq.id !== null) {
          await db.equipamentos.update(eq.id, {
            foi_recolhido: temFoto && !isNaoEntregue,
          });
        }
      }

      // Persistência dos equipamentos extras no Dexie (evita duplicidade se re-submetido)
      for (const extra of aparelhosExtras) {
        const k = extra.key;
        const temFoto = Boolean(fotos[k]?.previewUrl || fotos[k]?.file || fotos[k]?.blob);
        if (temFoto) {
          const existente = await db.equipamentos
            .where({ os_id: os.id })
            .filter((item) => item.temp_key === k)
            .first();
          if (!existente) {
            await db.equipamentos.add({
              os_id: os.id,
              mac_esperado: 'EXTRA',
              foi_recolhido: true,
              is_extra: true,
              temp_key: k,
            });
          } else {
            await db.equipamentos.update(existente.id, { foi_recolhido: true });
          }
        }
      }

      // Salvar apenas Blobs puros no Dexie (nunca persistir URLs blob: temporárias)
      const fotosBlobsPorEquip = {};
      for (const [k, item] of Object.entries(fotos)) {
        const blob = item instanceof Blob ? item : (item?.file || item?.blob);
        if (blob instanceof Blob) {
          fotosBlobsPorEquip[k] = blob;
        }
      }

      const arrayFotosBlobs = Object.values(fotosBlobsPorEquip);

      // Regra de Negócio: Se TODOS os equipamentos forem marcados como "não entregue" (nenhuma foto anexada),
      // a O.S. deve ser automaticamente encerrada como IMPRODUTIVA com o motivo equivalente.
      const todosNaoEntregues = totalFotosAnexadas === 0 && temNaoEntregue;

      if (todosNaoEntregues) {
        const agoraIso = new Date().toISOString();
        const obsFinal = obsTecnico.trim() || 'Todos os equipamentos marcados como não entregues pelo cliente.';

        await db.ordens_servico.update(os.id, {
          status: 'IMPRODUTIVA',
          status_sincronizacao: 'pendente',
          sync_status: 'pendente',
          sincronizado: false,
          requer_verificacao: false,
          fotos_recolhimento: null,
          fotos_por_equipamento: null,
          equipamentos_nao_entregues: naoEntregues,
          observacao_tecnico: obsFinal,
          concluido_em: agoraIso,
        });

        await db.historico_improdutivas.add({
          os_id: os.id,
          data_visita: os.data_agendada || getTodayBR(),
          motivo: 'Equipamento não localizado',
          observacao_tecnico: obsFinal,
          tecnico_id: os.tecnico_id || null,
          registrado_em: agoraIso,
          sincronizado: false,
        });
      } else {
        // Salva no Dexie local como CONCLUIDA com status_sincronizacao = 'pendente'
        await db.ordens_servico.update(os.id, {
          status: 'CONCLUIDA',
          status_sincronizacao: 'pendente',
          sync_status: 'pendente',
          sincronizado: false,
          requer_verificacao: requerVerificacao,
          fotos_recolhimento: arrayFotosBlobs,
          fotos_por_equipamento: fotosBlobsPorEquip,
          equipamentos_nao_entregues: naoEntregues,
          observacao_tecnico: obsTecnico.trim() || null,
          concluido_em: new Date().toISOString(),
        });
      }

      // Limpa retenção de aba e extras temporários
      try {
        if (os?.id) {
          sessionStorage.removeItem(`modal_aba_ativa_${os.id}`);
          sessionStorage.removeItem(`aparelhos_extras_${os.id}`);
        }
      } catch (err) {}

      // Fecha o modal instantaneamente (otimista)
      onClose();

      // Disparo imediato em background sem travar a interface
      sincronizarPendentes().catch((err) => console.warn('Erro sync automático em background:', err));
    } catch (err) {
      console.error('Erro ao finalizar O.S.:', err);
      alert('Falha ao salvar conclusão da O.S.');
    } finally {
      setSalvando(false);
    }
  };

  // Encerramento Improdutivo: Limpeza completa de fotos, requer_verificacao = false e sync imediato
  const handleRegistrarImprodutiva = async (e) => {
    e.preventDefault();
    if (motivoImprodutiva === 'Outro' && !obsTecnico.trim()) {
      alert('Observação obrigatória ao selecionar o motivo "Outro".');
      return;
    }

    try {
      setSalvando(true);

      const agoraIso = new Date().toISOString();

      await db.ordens_servico.update(os.id, {
        status: 'IMPRODUTIVA',
        status_sincronizacao: 'pendente',
        sync_status: 'pendente',
        sincronizado: false,
        requer_verificacao: false,
        fotos_recolhimento: null,
        fotos_por_equipamento: null,
        equipamentos_nao_entregues: null,
        observacao_tecnico: obsTecnico.trim(),
        concluido_em: agoraIso,
      });

      await db.historico_improdutivas.add({
        os_id: os.id,
        data_visita: os.data_agendada || getTodayBR(),
        motivo: motivoImprodutiva,
        observacao_tecnico: obsTecnico.trim() || null,
        tecnico_id: os.tecnico_id || null,
        registrado_em: agoraIso,
        sincronizado: false,
      });

      // Reverte status de equipamentos previstos
      if (equipamentosPrevistos.length > 0) {
        for (const eq of equipamentosPrevistos) {
          if (eq.id !== undefined && eq.id !== null) {
            await db.equipamentos.update(eq.id, { foi_recolhido: false });
          }
        }
      }

      // Limpa retenção de aba e extras temporários
      try {
        if (os?.id) {
          sessionStorage.removeItem(`modal_aba_ativa_${os.id}`);
          sessionStorage.removeItem(`aparelhos_extras_${os.id}`);
        }
      } catch (err) {}

      // Fecha o modal instantaneamente
      onClose();

      // Disparo imediato em background sem travar a interface
      sincronizarPendentes().catch((err) => console.warn('Erro sync automático em background:', err));
    } catch (err) {
      console.error('Erro ao registrar improdutiva:', err);
      alert('Falha ao registrar improdutiva.');
    } finally {
      setSalvando(false);
    }
  };

  const handleAbrirImprodutiva = () => {
    setFotos((prev) => {
      Object.values(prev).forEach((item) => {
        if (item?.previewUrl) revogarPreviewUrl(item.previewUrl);
      });
      return {};
    });
    setNaoEntregues({});
    mudarAba('improdutiva');
  };

  if (!os) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom duration-200">
        
        {/* Header Modal */}
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 text-xs font-bold text-brand bg-brand/10 px-2.5 py-1 rounded">
              <Hash className="w-3.5 h-3.5" />
              {os.numero_os}
            </span>
            {os.horario_marcado && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-950 border border-action-alert">
                <Clock className="w-3 h-3 text-action-alert" />
                {os.horario_marcado}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleFecharModal}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Corpo com Scroll */}
        <div className="p-4 overflow-y-auto space-y-4">
          {/* Cliente */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              <User className="w-3.5 h-3.5" />
              Cliente
            </div>
            <h2 className="text-lg font-bold text-brand-dark">
              {os.cliente_nome || 'Nome não informado'}
            </h2>
          </div>

          {/* Endereço Completo & Botão Google Maps */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2.5">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                Endereço Completo
              </div>
              <p className="text-sm font-medium text-slate-800">
                {os.endereco || 'Endereço não informado'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {os.bairro ? `Bairro: ${os.bairro}` : ''} {os.cidade ? ` • ${os.cidade}` : ''}
              </p>
            </div>

            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold shadow-xs hover:bg-slate-50 active:scale-98 transition-all"
            >
              <Navigation className="w-4 h-4 text-blue-600" />
              <span>Abrir no Google Maps</span>
            </a>
          </div>

          {/* Lista de Contatos: Telefone e WhatsApp */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wider">
              <Phone className="w-3.5 h-3.5 text-slate-400" />
              Contatos
            </div>
            {listaContatos.length > 0 ? (
              <div className="space-y-2">
                {listaContatos.map((numero, idx) => {
                  const cleanNum = numero.replace(/\D/g, '');
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 p-2.5 bg-white rounded-lg border border-slate-200"
                    >
                      <span className="text-sm font-semibold text-slate-800 font-mono">
                        {numero}
                      </span>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <a
                          href={`tel:${cleanNum}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold hover:bg-blue-100 active:scale-95 transition-all"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          Ligar
                        </a>
                        <a
                          href={`https://wa.me/55${cleanNum}?text=${encodeURIComponent(`Olá, sou o técnico da Sinuelo referente à retirada da O.S. ${os.numero_os}.`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold hover:bg-emerald-100 active:scale-95 transition-all"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-slate-400 italic">Nenhum contato informado.</p>
            )}
          </div>

          {/* Bloco Visual de Conferência de MACs Recomendados (quando na aba de detalhes) */}
          {abaAtiva === 'detalhes' && (
            <div className="bg-blue-50/90 border-2 border-blue-300 p-3.5 rounded-xl space-y-2.5 shadow-2xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-blue-600 text-white rounded-lg shadow-xs">
                    <Router className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-blue-950 uppercase tracking-wider block">
                      Aparelhos / MACs Recomendados
                    </span>
                    <span className="text-[11px] text-blue-700 font-medium">
                      Conferir na etiqueta do equipamento antes de recolher
                    </span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-blue-100 text-blue-900 border border-blue-300">
                  {equipamentosPrevistos.length} {equipamentosPrevistos.length === 1 ? 'item' : 'itens'}
                </span>
              </div>

              {equipamentosPrevistos.length > 0 ? (
                <div className="space-y-1.5 pt-1">
                  {equipamentosPrevistos.map((eq, idx) => {
                    const mac = eq.mac_esperado || 'MAC não informado';
                    const jaRecolhido = eq.foi_recolhido;
                    return (
                      <div
                        key={eq.id || idx}
                        className="flex items-center justify-between p-2.5 bg-white rounded-lg border border-blue-200 shadow-2xs"
                      >
                        <div className="flex items-center gap-2 overflow-hidden">
                          <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center flex-shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-mono text-sm font-bold text-slate-900 tracking-wider truncate">
                            {mac}
                          </span>
                        </div>
                        {jaRecolhido ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded flex-shrink-0">
                            <CheckCircle className="w-3 h-3 text-emerald-600" />
                            Recolhido
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded flex-shrink-0">
                            A Recolher
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-2.5 bg-white/80 rounded-lg border border-dashed border-blue-300 text-center">
                  <p className="text-xs font-medium text-slate-600">
                    Nenhum MAC específico cadastrado para esta O.S.
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Recolha os aparelhos da operadora presentes no local.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Destaque de Observações da OS */}
          {obsCliente && (
            <div className="bg-yellow-50 border-l-4 border-yellow-500 text-yellow-900 p-3 rounded-r-xl shadow-xs">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider mb-1 text-yellow-800">
                <AlertTriangle className="w-4 h-4 text-yellow-600 flex-shrink-0" />
                Observação do Cliente
              </div>
              <p className="text-sm font-medium leading-relaxed">
                {obsCliente}
              </p>
            </div>
          )}

          {/* Formulário Condicional: Finalizar OS (Sucesso) - Aba 'concluir' */}
          {abaAtiva === 'concluir' && (
            <form onSubmit={handleSalvarConclusao} className="p-4 bg-emerald-50/90 rounded-2xl border-2 border-emerald-300 space-y-4 animate-in fade-in">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-emerald-950 flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-action-success" />
                  Equipamentos Recolhidos & Fotos
                </h3>
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-white text-slate-700 border border-emerald-200">
                  {totalFotosAnexadas} foto(s) anexada(s)
                </span>
              </div>

              {/* Status Dinâmico de Triagem e Auditoria */}
              <div className="p-2.5 bg-white rounded-xl border border-emerald-200 text-xs">
                {!todosEquipamentosDefinidos ? (
                  <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                    <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0" />
                    <span>
                      Defina o status de cada item ({equipamentosDefinidosQtd} de {totalEquipamentos} definidos): tire foto ou marque "Não Entregue".
                    </span>
                  </div>
                ) : requerVerificacao ? (
                  <div className="flex items-center gap-1.5 text-amber-800 font-bold">
                    <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span>
                      Requer Auditoria: {temNaoEntregue ? 'Contém item marcado como Não Entregue.' : `${totalFotosAnexadas} de ${totalEquipamentos} recolhidos.`} A O.S. será finalizada com flag de auditoria.
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-emerald-800 font-bold">
                    <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <span>
                      Triagem Automática: Todos os {totalEquipamentos} equipamentos recolhidos com foto. Pronto para conclusão!
                    </span>
                  </div>
                )}
              </div>

              {/* Lista de Seleção de Equipamentos com Galeria, Câmera, Toggle Não Entregue e Preview */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <span className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Itens da O.S. (Anexe a foto ou marque Não Entregue):
                  </span>
                  <p className="text-[11px] text-slate-600 leading-snug">
                    Celular com pouca RAM? Tire as fotos no app da câmera primeiro e anexe por <span className="font-semibold">Galeria</span>.
                  </p>
                </div>

                {listaRecolhimento.map((eq, idx) => {
                  const eqId = eq.id !== undefined && eq.id !== null ? String(eq.id) : (eq.key || eq.mac_esperado || `eq-${idx}`);
                  const isExtra = Boolean(eq.isExtra || eq.is_extra || eq.mac_esperado === 'EXTRA');
                  const mac = eq.mac_esperado || (isExtra ? `Aparelho Extra #${idx + 1}` : 'Aparelho');
                  const temFoto = Boolean(fotos[eqId]?.previewUrl || fotos[eqId]?.file);
                  const isNaoEntregue = Boolean(naoEntregues[eqId]);
                  const isComprimindoEste = Boolean(comprimindoKeys[eqId]);

                  return (
                    <div
                      key={eqId}
                      className={`p-3.5 rounded-xl border transition-all ${
                        temFoto 
                          ? 'bg-white border-emerald-400 shadow-xs ring-1 ring-emerald-300' 
                          : isNaoEntregue
                            ? 'bg-amber-50/70 border-amber-300 shadow-2xs'
                            : isExtra
                              ? 'bg-purple-50/50 border-purple-200 shadow-2xs'
                              : 'bg-white/90 border-slate-200 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 overflow-hidden">
                          <span className={`w-5 h-5 rounded-full text-xs font-bold flex items-center justify-center flex-shrink-0 ${
                            temFoto 
                              ? 'bg-emerald-100 text-emerald-800' 
                              : isNaoEntregue
                                ? 'bg-amber-200 text-amber-900'
                                : isExtra
                                  ? 'bg-purple-100 text-purple-800'
                                  : 'bg-slate-100 text-slate-700'
                          }`}>
                            {idx + 1}
                          </span>
                          <div className="overflow-hidden">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-xs font-bold text-slate-900 block truncate">
                                {mac}
                              </span>
                              {isExtra && (
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-purple-100 text-purple-800 border border-purple-200">
                                  Extra
                                </span>
                              )}
                            </div>
                            <span className={`text-[10px] font-semibold block ${
                              isComprimindoEste
                                ? 'text-blue-700'
                                : temFoto 
                                  ? 'text-emerald-700' 
                                  : isNaoEntregue
                                    ? 'text-amber-800'
                                    : 'text-slate-500'
                            }`}>
                              {isComprimindoEste
                                ? 'Comprimindo foto...'
                                : temFoto 
                                  ? 'Foto anexada' 
                                  : isNaoEntregue
                                    ? '⚠️ Não entregue pelo cliente'
                                    : 'Pendente de definição'}
                            </span>
                          </div>
                        </div>

                        {isExtra && !salvando && (
                          <button
                            type="button"
                            onClick={() => handleRemoverAparelhoExtra(eq.key || eqId)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 transition-colors cursor-pointer flex-shrink-0"
                            title="Remover este equipamento extra"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* Ações Touch-Friendly: [Galeria] (baixa RAM), [Câmera] e [Não Entregue] */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <label className={`flex-1 min-w-[96px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs ${
                          isComprimindoEste || salvando
                            ? 'opacity-60 pointer-events-none bg-slate-200 text-slate-600'
                            : temFoto
                              ? 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200 border border-emerald-300'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700 active:scale-95'
                        }`}>
                          {isComprimindoEste ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Processando...</span>
                            </>
                          ) : (
                            <>
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>{temFoto ? 'Trocar Galeria' : 'Galeria'}</span>
                            </>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            disabled={salvando || isComprimindoEste}
                            onClick={(e) => {
                              e.target.value = '';
                            }}
                            onChange={(e) => handleCapturaFoto(eqId, e)}
                            className="sr-only"
                          />
                        </label>

                        <label className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs ${
                          isComprimindoEste || salvando
                            ? 'opacity-60 pointer-events-none bg-slate-200 text-slate-600'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300 active:scale-95'
                        }`}>
                          <Camera className="w-3.5 h-3.5" />
                          <span>Câmera</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            disabled={salvando || isComprimindoEste}
                            onClick={(e) => {
                              e.target.value = '';
                            }}
                            onChange={(e) => handleCapturaFoto(eqId, e)}
                            className="sr-only"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => handleToggleNaoEntregue(eqId)}
                          disabled={salvando || isComprimindoEste}
                          className={`px-2.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                            isNaoEntregue
                              ? 'bg-amber-500 text-white shadow-xs border border-amber-600'
                              : 'bg-slate-100 text-slate-600 hover:bg-amber-100 hover:text-amber-900 border border-slate-200'
                          }`}
                        >
                          <span>Não Entregue</span>
                        </button>
                      </div>

                      {/* 1. Preview Visual da Thumbnail instantânea com w-full h-40 */}
                      {fotos[eqId]?.previewUrl && (
                        <div className="mt-2.5 pt-2 border-t border-slate-100">
                          <div className="relative">
                            <img
                              src={fotos[eqId]?.previewUrl}
                              alt={`Foto do equipamento ${mac}`}
                              className="w-full h-40 object-cover rounded-lg border mt-2 shadow-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoverFotoEquipamento(eqId)}
                              disabled={salvando}
                              className="absolute top-3 right-3 p-1.5 bg-black/60 hover:bg-red-600 text-white rounded-lg transition-colors backdrop-blur-xs cursor-pointer"
                              title="Remover foto deste equipamento"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <p className="text-[11px] text-emerald-700 font-medium mt-1">
                            ✓ Foto vinculada a este equipamento
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Botão para adicionar equipamento extra não listado na O.S. */}
                <button
                  type="button"
                  onClick={handleAdicionarAparelhoExtra}
                  className="w-full py-2 px-3 border border-dashed border-emerald-400 bg-white/70 hover:bg-emerald-50 text-emerald-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Adicionar Aparelho Extra Recolhido</span>
                </button>
              </div>

              {/* Campo Opcional: Observação do Técnico */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observação do Técnico <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <textarea
                  rows="2"
                  placeholder="Observação adicional sobre o recolhimento (opcional)..."
                  value={obsTecnico}
                  onChange={(e) => setObsTecnico(e.target.value)}
                  disabled={salvando}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-action-success placeholder:text-slate-400 resize-none"
                />
              </div>

              {/* Botões de Ação do Formulário de Sucesso */}
              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={!podeConcluir}
                  className={`flex-1 py-3 px-4 text-white font-bold text-sm rounded-xl shadow transition-all ${
                    podeConcluir
                      ? 'bg-action-success hover:opacity-95 active:scale-98 cursor-pointer' 
                      : 'bg-slate-300 cursor-not-allowed opacity-70'
                  }`}
                >
                  {salvando 
                    ? 'Salvando...' 
                    : !todosEquipamentosDefinidos 
                      ? `Defina todos os itens (${equipamentosDefinidosQtd}/${totalEquipamentos})` 
                      : 'Concluir O.S.'}
                </button>
                <button
                  type="button"
                  onClick={() => mudarAba('detalhes')}
                  disabled={salvando}
                  className="py-3 px-4 bg-slate-200 text-slate-700 font-semibold text-sm rounded-xl hover:bg-slate-300 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {/* Formulário Condicional: Visita Improdutiva (Falha) - Aba 'improdutiva' */}
          {abaAtiva === 'improdutiva' && (
            <form onSubmit={handleRegistrarImprodutiva} className="p-4 bg-red-50 rounded-xl border border-red-200 space-y-3 animate-in fade-in">
              <h3 className="text-sm font-bold text-red-950 flex items-center gap-1.5">
                <XCircle className="w-4 h-4 text-action-danger" />
                Registrar Visita Improdutiva
              </h3>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Motivo da improdutiva
                </label>
                <select
                  value={motivoImprodutiva}
                  onChange={(e) => setMotivoImprodutiva(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-action-danger"
                >
                  <option value="Cliente ausente">Cliente ausente</option>
                  <option value="Endereço não encontrado">Endereço não encontrado</option>
                  <option value="Equipamento não localizado">Equipamento não localizado</option>
                  <option value="Outro">Outro</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observação do Técnico {motivoImprodutiva === 'Outro' && <span className="text-red-600">*</span>}
                </label>
                <textarea
                  rows="3"
                  required={motivoImprodutiva === 'Outro'}
                  placeholder={motivoImprodutiva === 'Outro' ? 'Descreva obrigatoriamente o motivo...' : 'Observação adicional (opcional)...'}
                  value={obsTecnico}
                  onChange={(e) => setObsTecnico(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-action-danger"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={salvando}
                  className="flex-1 py-3 px-4 bg-action-danger text-white font-bold text-sm rounded-xl shadow hover:opacity-95 active:scale-98 transition-all cursor-pointer"
                >
                  {salvando ? 'Registrando...' : 'Registrar Falha'}
                </button>
                <button
                  type="button"
                  onClick={() => mudarAba('detalhes')}
                  disabled={salvando}
                  className="py-3 px-4 bg-slate-200 text-slate-700 font-semibold text-sm rounded-xl hover:bg-slate-300 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {/* Histórico de Visitas Improdutivas Anteriores (quando O.S. foi reagendada) */}
          {historicoImprodutivas && historicoImprodutivas.length > 0 && (!os.status || os.status === 'PENDENTE') && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5">
              <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                Histórico de visitas improdutivas ({historicoImprodutivas.length})
              </p>
              <div className="space-y-1">
                {historicoImprodutivas.map((h, i) => (
                  <div key={h.id || i} className="text-[11px] text-amber-900 bg-white/80 px-2.5 py-1.5 rounded-lg border border-amber-100">
                    <span className="font-bold">{formatDateBR(h.data_visita)}:</span> {h.motivo}
                    {h.observacao_tecnico ? ` — ${h.observacao_tecnico}` : ''}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Exibição de Fotos e Resolução para O.S. Concluída ou Improdutiva */}
          {os.status && os.status !== 'PENDENTE' && (
            <div className="space-y-3 pt-2">
              <div className={`p-3.5 rounded-xl border text-xs font-bold space-y-1.5 ${
                os.status === 'CONCLUIDA'
                  ? 'bg-emerald-50 text-emerald-950 border-emerald-200'
                  : 'bg-red-50 text-red-950 border-red-200'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-sm">
                    {os.status === 'CONCLUIDA' ? (
                      <CheckCircle className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-600" />
                    )}
                    {os.status === 'CONCLUIDA' ? 'O.S. Concluída' : 'Visita Improdutiva'}
                  </span>
                  {os.sincronizado || os.status_sincronizacao === 'sincronizado' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                      <Cloud className="w-3 h-3 text-blue-600" />
                      Enviado para a nuvem
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                      Pendente de Sincronização
                    </span>
                  )}
                </div>

                {os.status === 'IMPRODUTIVA' && historicoImprodutivas.length > 0 && (() => {
                  const ultimoHist = [...historicoImprodutivas].sort(
                    (a, b) => new Date(b.registrado_em || b.data_visita) - new Date(a.registrado_em || a.data_visita)
                  )[0];
                  return ultimoHist?.motivo ? (
                    <p className="text-xs text-red-800 font-medium">
                      Motivo: <span className="font-bold">{ultimoHist.motivo}</span>
                    </p>
                  ) : null;
                })()}

                {os.observacao_tecnico && (
                  <p className="text-xs text-slate-700 font-normal">
                    Obs: {os.observacao_tecnico}
                  </p>
                )}
              </div>

              {/* Miniaturas de fotos anexadas ou URLs públicas da nuvem */}
              {fotosConcluidaUrls.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-slate-700">Fotos Registradas</span>
                  <div className="grid grid-cols-2 gap-2">
                    {fotosConcluidaUrls.map((src, idx) => (
                      <img
                        key={idx}
                        src={src}
                        alt={`Registro ${idx + 1}`}
                        className="w-full h-24 object-cover rounded-lg border border-slate-300 shadow-2xs"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Rodapé: Botões de Ação Principal (apenas na aba 'detalhes' de O.S. PENDENTE) */}
        {abaAtiva === 'detalhes' && (!os.status || os.status === 'PENDENTE') && (
          <div className="p-4 border-t border-slate-100 bg-slate-50 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => mudarAba('concluir')}
              className="w-full py-3.5 px-4 bg-action-success text-white font-bold text-base rounded-xl shadow-md hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle className="w-5 h-5" />
              <span>Finalizar O.S.</span>
            </button>

            <button
              type="button"
              onClick={handleAbrirImprodutiva}
              className="w-full py-3.5 px-4 bg-action-danger text-white font-bold text-base rounded-xl shadow-md hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <XCircle className="w-5 h-5" />
              <span>Visita Improdutiva</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
