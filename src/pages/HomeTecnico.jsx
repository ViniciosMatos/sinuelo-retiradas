import React, { useState, useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { getTodayBR } from '../utils/dateUtils';
import { sincronizarPendentes, baixarCargaDoDia, limparOrdensAntigas } from '../services/syncService';
import Header from '../components/Header';
import CardOS from '../components/CardOS';
import ModalDetalhesOS from '../components/ModalDetalhesOS';
import { Database, CheckCircle2, Clock, Search, X } from 'lucide-react';

const normalizarTexto = (texto) =>
  String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export default function HomeTecnico() {
  const [abaAtiva, setAbaAtiva] = useState('PENDENTES'); // 'PENDENTES' | 'CONCLUIDAS'
  const [busca, setBusca] = useState(() => {
    try {
      return sessionStorage.getItem('home_tecnico_busca') || '';
    } catch {
      return '';
    }
  });
  const [osSelecionadaId, setOsSelecionadaId] = useState(() => {
    return sessionStorage.getItem('os_selecionada_id') || null;
  });

  const handleAlterarBusca = (valor) => {
    setBusca(valor);
    try {
      if (valor) {
        sessionStorage.setItem('home_tecnico_busca', valor);
      } else {
        sessionStorage.removeItem('home_tecnico_busca');
      }
    } catch {
      // Ignora indisponibilidade de sessionStorage
    }
  };

  // Escutadores nativos de sincronização automática orientada a eventos (sem polling / sem setInterval)
  useEffect(() => {
    // 1. Faxina automática no Dexie na montagem da tela
    limparOrdensAntigas().catch((err) => console.warn('Erro faxina inicial:', err));

    const handleOnline = () => {
      // Envio de pendências é imediato; busca de novas O.S. respeita cooldown de 3 min
      sincronizarPendentes().catch((err) => console.warn('Erro sync automático (online):', err));
      baixarCargaDoDia(false).catch((err) => console.warn('Erro busca automática (online):', err));
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        // Envio de pendências: imediato sem cooldown
        sincronizarPendentes().catch((err) => console.warn('Erro sync automático (visibility):', err));
        // Busca de novas tarefas: só executa se > 3 min da última busca (economia de bateria/dados)
        baixarCargaDoDia(false).catch((err) => console.warn('Erro busca automática (visibility):', err));
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);

    // Carga inicial no mount do componente (force = true ignora cooldown)
    if (navigator.onLine) {
      sincronizarPendentes().catch((err) => console.warn('Erro sync pendentes inicial:', err));
      baixarCargaDoDia(true).catch((err) => console.warn('Erro busca carga inicial:', err));
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Lê direto do Dexie (IndexedDB) ordenado por ordem_importacao.
  // Filtro estrito: exibe apenas O.S. de hoje OU locais pendentes de envio.
  // Garante que ao abrir o dia sem rede tarefas antigas concluídas não apareçam.
  const ordens = useLiveQuery(async () => {
    const hoje = getTodayBR();
    const todas = await db.ordens_servico.toArray();
    todas.sort((a, b) => (a.ordem_importacao ?? Infinity) - (b.ordem_importacao ?? Infinity));
    return todas.filter(
      (os) =>
        os.data_agendada === hoje ||
        os.status_sincronizacao === 'pendente' ||
        os.sync_status === 'pendente'
    );
  }, []);

  // Mantém a OS selecionada sincronizada com o Dexie e persistente contra reciclagens de RAM
  const osSelecionada = useLiveQuery(async () => {
    if (!osSelecionadaId) return null;
    const porId = await db.ordens_servico.get(
      isNaN(Number(osSelecionadaId)) ? osSelecionadaId : Number(osSelecionadaId)
    );
    if (porId) return porId;
    return await db.ordens_servico.where({ numero_os: osSelecionadaId }).first();
  }, [osSelecionadaId]);

  const handleSelecionarOS = (os) => {
    const idIdentificador = os.id || os.numero_os;
    setOsSelecionadaId(idIdentificador);
    try {
      sessionStorage.setItem('os_selecionada_id', String(idIdentificador));
    } catch (e) {
      console.warn('Aviso ao persistir os_selecionada_id:', e);
    }
  };

  const handleFecharModal = () => {
    try {
      if (osSelecionadaId) {
        sessionStorage.removeItem(`modal_aba_ativa_${osSelecionadaId}`);
        sessionStorage.removeItem(`aparelhos_extras_${osSelecionadaId}`);
      }
      sessionStorage.removeItem('os_selecionada_id');
    } catch (e) {
      console.warn('Aviso ao remover os_selecionada_id:', e);
    }
    setOsSelecionadaId(null);
  };

  const termoNormalizado = normalizarTexto(busca);

  // Mantém a ordenação padrão (ordem_importacao) vinda do Dexie antes e depois do filtro
  const ordensFiltradas = (ordens || []).filter((os) => {
    const bateAba =
      abaAtiva === 'PENDENTES'
        ? !os.status || os.status === 'PENDENTE'
        : os.status === 'CONCLUIDA' || os.status === 'IMPRODUTIVA';

    if (!bateAba) return false;
    if (!termoNormalizado) return true;

    const campos = [os.cliente_nome, os.endereco, os.bairro, os.cidade];
    return campos.some((campo) => normalizarTexto(campo).includes(termoNormalizado));
  });

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col items-center">
      <div className="w-full max-w-md p-4 space-y-4">
        {/* Header com Status Online/Offline e Sincronização */}
        <Header />

        {/* Abas de Navegação */}
        <nav className="grid grid-cols-2 p-1 bg-slate-200 rounded-xl text-sm font-semibold text-slate-600">
          <button
            type="button"
            onClick={() => setAbaAtiva('PENDENTES')}
            className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              abaAtiva === 'PENDENTES'
                ? 'bg-white text-brand shadow-sm font-bold'
                : 'hover:text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Pendentes</span>
          </button>
          <button
            type="button"
            onClick={() => setAbaAtiva('CONCLUIDAS')}
            className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              abaAtiva === 'CONCLUIDAS'
                ? 'bg-white text-brand shadow-sm font-bold'
                : 'hover:text-slate-900'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Concluídas</span>
          </button>
        </nav>

        {/* Barra de Pesquisa Persistente */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={busca}
            onChange={(e) => handleAlterarBusca(e.target.value)}
            placeholder="Buscar cliente, endereço, bairro ou cidade..."
            aria-label="Pesquisar ordens de serviço por cliente, endereço, bairro ou cidade"
            className="w-full min-h-[44px] pl-10 pr-11 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-medium text-slate-900 placeholder:text-slate-400 shadow-xs focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
          />
          {busca && (
            <button
              type="button"
              onClick={() => handleAlterarBusca('')}
              aria-label="Limpar pesquisa"
              className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-lg active:scale-95 transition-all cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Lista de Ordens de Serviço */}
        <main className="space-y-3">
          {ordens === undefined ? (
            <div className="text-center py-12 text-sm text-slate-500">
              Carregando dados locais...
            </div>
          ) : ordensFiltradas.length === 0 ? (
            <div className="text-center py-12 px-4 bg-white rounded-xl border border-dashed border-slate-300">
              <Database className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">
                Nenhuma ordem {abaAtiva.toLowerCase()} encontrada
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {termoNormalizado
                  ? 'Nenhum resultado para a pesquisa atual.'
                  : abaAtiva === 'PENDENTES' 
                    ? 'Use o botão "Buscar novas" acima para atualizar sua rota.'
                    : 'Nenhuma ordem foi finalizada ainda hoje.'}
              </p>
            </div>
          ) : (
            ordensFiltradas.map((os) => (
              <CardOS
                key={os.id || os.numero_os}
                os={os}
                onClick={() => handleSelecionarOS(os)}
              />
            ))
          )}
        </main>
      </div>

      {/* Modal de Detalhes da OS */}
      {osSelecionada && (
        <ModalDetalhesOS
          os={osSelecionada}
          onClose={handleFecharModal}
        />
      )}
    </div>
  );
}
