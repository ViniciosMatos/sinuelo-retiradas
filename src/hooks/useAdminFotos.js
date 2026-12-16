import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '../supabase';
import {
  getCurrentMonthBR,
  getMonthRangeBR,
  getLocalDateString,
  formatDateBR,
  formatMonthNameBR,
} from '../utils/dateUtils';
import { sanitizarNomeArquivo, gerarEBaixarZipFotos } from '../utils/zipUtils';

function normalizarTextoBusca(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function useAdminFotos() {
  const [tecnicos, setTecnicos] = useState([]);
  const [ordensBrutas, setOrdensBrutas] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  // Filtros
  const [mesAnoFiltro, setMesAnoFiltro] = useState(getCurrentMonthBR()); // '' = todos os meses
  const [tecnicoFiltro, setTecnicoFiltro] = useState('');
  const [busca, setBusca] = useState('');

  // Estado de download em lote (.zip)
  const [baixandoZip, setBaixandoZip] = useState(false);
  const [progressoZip, setProgressoZip] = useState(null);
  const [feedbackZip, setFeedbackZip] = useState(null);
  const abortControllerRef = useRef(null);

  // Carrega técnicos (incluindo inativos para histórico de fotos)
  useEffect(() => {
    supabase
      .from('usuarios')
      .select('id, nome, email, ativo')
      .eq('role', 'TECNICO')
      .order('nome', { ascending: true })
      .then(({ data, error }) => {
        if (!error && data) {
          setTecnicos(data);
        }
      });
  }, []);

  const carregarOrdensComFotos = useCallback(async () => {
    setCarregando(true);
    setErro('');
    try {
      let query = supabase
        .from('ordens_servico')
        .select(
          'id, numero_os, cliente_nome, data_agendada, concluido_em, tecnico_id, status, turno, bairro, cidade, equipamentos(id, mac_esperado, foi_recolhido, foto_url)'
        )
        .eq('status', 'CONCLUIDA')
        .order('data_agendada', { ascending: false })
        .order('numero_os', { ascending: true });

      if (mesAnoFiltro) {
        const { primeiroDia, ultimoDia } = getMonthRangeBR(mesAnoFiltro);
        query = query.gte('data_agendada', primeiroDia).lte('data_agendada', ultimoDia);
      }

      if (tecnicoFiltro) {
        query = query.eq('tecnico_id', tecnicoFiltro);
      }

      const { data, error: err } = await query;
      if (err) throw err;

      setOrdensBrutas(data || []);
    } catch (err) {
      console.error('Erro ao buscar acervo de fotos:', err);
      setErro(err?.message || 'Não foi possível carregar as fotos.');
    } finally {
      setCarregando(false);
    }
  }, [mesAnoFiltro, tecnicoFiltro]);

  useEffect(() => {
    let ativo = true;
    Promise.resolve().then(() => {
      if (ativo) carregarOrdensComFotos();
    });
    return () => {
      ativo = false;
    };
  }, [carregarOrdensComFotos]);

  const mapaTecnicos = useMemo(() => {
    const mapa = new Map();
    for (const t of tecnicos) {
      mapa.set(t.id, t);
    }
    return mapa;
  }, [tecnicos]);

  // Normaliza O.S. e monta caminhos de pasta padronizados: mesAno/data/os_nomeCliente
  const ordensNormalizadas = useMemo(() => {
    return ordensBrutas
      .map((os) => {
        const dataRef = os.data_agendada || getLocalDateString(os.concluido_em) || 'sem-data';
        const mesAno = dataRef.length >= 7 && dataRef !== 'sem-data' ? dataRef.slice(0, 7) : 'sem-mes';
        const numSanitizado = sanitizarNomeArquivo(String(os.numero_os || os.id), 'OS', 30);
        const clienteSanitizado = sanitizarNomeArquivo(os.cliente_nome, 'Cliente', 50);
        const folderName = `${numSanitizado}_${clienteSanitizado}`;
        const caminhoPasta = `${mesAno}/${dataRef}/${folderName}`;

        const tecnicoObj = os.tecnico_id ? mapaTecnicos.get(os.tecnico_id) : null;
        const tecnicoNome = tecnicoObj?.nome || tecnicoObj?.email || 'Não atribuído';

        let extraCount = 0;
        const fotos = (os.equipamentos || [])
          .filter((eq) => Boolean(eq.foto_url))
          .map((eq) => {
            const isExtra = eq.mac_esperado === 'EXTRA' || eq.is_extra;
            if (isExtra) extraCount++;
            const macLabel = isExtra ? `EXTRA #${extraCount}` : eq.mac_esperado || 'Equipamento';
            const macSanitizado = isExtra
              ? `EXTRA_${extraCount}`
              : sanitizarNomeArquivo(eq.mac_esperado, 'equip', 40);

            return {
              id: eq.id,
              mac: macLabel,
              isExtra,
              url: eq.foto_url,
              caminhoPasta,
              nomeArquivoBase: `${numSanitizado}_${macSanitizado}`,
              nomeDownloadIndividual: `${folderName}_${macSanitizado}`,
            };
          });

        return {
          ...os,
          dataRef,
          mesAno,
          folderName,
          caminhoPasta,
          tecnicoNome,
          fotos,
        };
      })
      .filter((os) => os.fotos.length > 0);
  }, [ordensBrutas, mapaTecnicos]);

  // Aplica busca textual (número da O.S., nome do cliente ou MAC)
  const ordensFiltradas = useMemo(() => {
    const termo = normalizarTextoBusca(busca);
    if (!termo) return ordensNormalizadas;

    return ordensNormalizadas.filter((os) => {
      const matchOS = normalizarTextoBusca(os.numero_os).includes(termo);
      const matchCliente = normalizarTextoBusca(os.cliente_nome).includes(termo);
      const matchPasta = normalizarTextoBusca(os.folderName).includes(termo);
      const matchMac = os.fotos.some((f) => normalizarTextoBusca(f.mac).includes(termo));
      return matchOS || matchCliente || matchPasta || matchMac;
    });
  }, [ordensNormalizadas, busca]);

  // Agrupamento hierárquico: Mês/Ano -> Data -> O.S.
  const arvorePastas = useMemo(() => {
    const mesesMap = new Map();

    for (const os of ordensFiltradas) {
      if (!mesesMap.has(os.mesAno)) {
        mesesMap.set(os.mesAno, {
          mesAno: os.mesAno,
          label: os.mesAno === 'sem-mes' ? 'Sem Mês Definido' : formatMonthNameBR(os.mesAno),
          totalOS: 0,
          totalFotos: 0,
          diasMap: new Map(),
        });
      }

      const mesNode = mesesMap.get(os.mesAno);
      mesNode.totalOS += 1;
      mesNode.totalFotos += os.fotos.length;

      if (!mesNode.diasMap.has(os.dataRef)) {
        mesNode.diasMap.set(os.dataRef, {
          data: os.dataRef,
          mesAno: os.mesAno,
          label: os.dataRef === 'sem-data' ? 'Sem Data' : formatDateBR(os.dataRef),
          totalOS: 0,
          totalFotos: 0,
          ordens: [],
        });
      }

      const diaNode = mesNode.diasMap.get(os.dataRef);
      diaNode.totalOS += 1;
      diaNode.totalFotos += os.fotos.length;
      diaNode.ordens.push(os);
    }

    return Array.from(mesesMap.values())
      .sort((a, b) => b.mesAno.localeCompare(a.mesAno))
      .map((mes) => ({
        mesAno: mes.mesAno,
        label: mes.label,
        totalOS: mes.totalOS,
        totalFotos: mes.totalFotos,
        dias: Array.from(mes.diasMap.values()).sort((a, b) => b.data.localeCompare(a.data)),
      }));
  }, [ordensFiltradas]);

  const totalFotosFiltradas = useMemo(
    () => ordensFiltradas.reduce((acc, os) => acc + os.fotos.length, 0),
    [ordensFiltradas]
  );

  const baixarOrdensComoZip = useCallback(async (listaOrdens, nomeZip = 'fotos_sinuelo') => {
    const itens = (listaOrdens || []).flatMap((os) => os.fotos || []);
    if (itens.length === 0) {
      setFeedbackZip({ tipo: 'erro', texto: 'Nenhuma foto encontrada para compactar.' });
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setBaixandoZip(true);
    setFeedbackZip(null);
    setProgressoZip({ atual: 0, total: itens.length, sucessos: 0, erros: 0, fase: 'baixando' });

    try {
      const resultado = await gerarEBaixarZipFotos({
        itens,
        nomeZip,
        signal: controller.signal,
        onProgress: (prog) => setProgressoZip(prog),
      });

      if (resultado.erros > 0) {
        setFeedbackZip({
          tipo: 'aviso',
          texto: `ZIP gerado com ${resultado.sucessos} foto(s). ${resultado.erros} arquivo(s) falharam (detalhes em erros_download.txt).`,
        });
      } else {
        setFeedbackZip({
          tipo: 'sucesso',
          texto: `ZIP baixado com sucesso (${resultado.sucessos} foto${resultado.sucessos > 1 ? 's' : ''})!`,
        });
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        setFeedbackZip({ tipo: 'aviso', texto: 'Download em lote cancelado.' });
      } else {
        console.error('Erro ao gerar ZIP:', err);
        setFeedbackZip({ tipo: 'erro', texto: err?.message || 'Falha ao gerar arquivo ZIP.' });
      }
    } finally {
      setBaixandoZip(false);
      setProgressoZip(null);
      abortControllerRef.current = null;
    }
  }, []);

  const cancelarDownloadZip = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  return {
    tecnicos,
    carregando,
    erro,
    mesAnoFiltro,
    setMesAnoFiltro,
    tecnicoFiltro,
    setTecnicoFiltro,
    busca,
    setBusca,
    ordensFiltradas,
    arvorePastas,
    totalFotosFiltradas,
    recarregar: carregarOrdensComFotos,
    baixandoZip,
    progressoZip,
    feedbackZip,
    setFeedbackZip,
    baixarOrdensComoZip,
    cancelarDownloadZip,
  };
}
