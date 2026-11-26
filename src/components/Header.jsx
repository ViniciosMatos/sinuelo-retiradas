import React, { useState, useEffect } from 'react';
import { supabase } from '../supabase';
import { baixarCargaDoDia, sincronizarPendentes } from '../services/syncService';
import { 
  RefreshCw, 
  Wifi, 
  WifiOff, 
  LogOut, 
  CheckCircle2,
  AlertTriangle,
  X
} from 'lucide-react';

export default function Header() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [atualizando, setAtualizando] = useState(false);
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState(() => {
    return sessionStorage.getItem('hora_ultima_sincronizacao') || '';
  });
  const [feedback, setFeedback] = useState(null); // { tipo: 'sucesso' | 'erro' | 'info', texto: '' }

  // Monitora conectividade de rede com window.addEventListener e sincronizações bem-sucedidas
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      mostrarFeedback('Conexão restabelecida. Você está online.', 'info');
    };

    const handleOffline = () => {
      setIsOnline(false);
      mostrarFeedback('Conexão perdida. Modo offline ativado.', 'erro');
    };

    const handleRotaSync = (e) => {
      if (e.detail?.hora) {
        setUltimaAtualizacao(e.detail.hora);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('rota_sincronizada', handleRotaSync);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('rota_sincronizada', handleRotaSync);
    };
  }, []);

  const mostrarFeedback = (texto, tipo = 'info') => {
    setFeedback({ texto, tipo });
    setTimeout(() => {
      setFeedback((prev) => (prev?.texto === texto ? null : prev));
    }, 4500);
  };

  /**
   * Botão Manual: Envia pendências locais primeiro e busca novas tarefas no Supabase (forçando a busca sem cooldown)
   */
  const handleAtualizar = async () => {
    if (!navigator.onLine) {
      mostrarFeedback('Sem internet. Não é possível atualizar a rota offline.', 'erro');
      return;
    }

    try {
      setAtualizando(true);

      // 1. Envia pendências locais imediatamente
      await sincronizarPendentes();

      // 2. Busca novas O.S. no Supabase com force = true (ignora cooldown)
      const res = await baixarCargaDoDia(true);

      const agora = new Date();
      const horaStr = `Atualizado às ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
      setUltimaAtualizacao(horaStr);
      try {
        sessionStorage.setItem('hora_ultima_sincronizacao', horaStr);
      } catch (e) {}

      // 3. Toast rápido com o resultado
      if (res?.novas > 0) {
        mostrarFeedback(
          `${res.novas} nova${res.novas > 1 ? 's' : ''} O.S. adicionada${res.novas > 1 ? 's' : ''} à rota`,
          'sucesso'
        );
      } else {
        mostrarFeedback('Rota já está atualizada', 'info');
      }
    } catch (err) {
      console.error('Erro ao atualizar rota:', err);
      mostrarFeedback(err.message || 'Erro ao conectar ao Supabase.', 'erro');
    } finally {
      setAtualizando(false);
    }
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error('Erro ao encerrar sessão:', err);
    }
  };

  return (
    <header className="space-y-3 pt-2 pb-2 border-b border-slate-200">
      {/* Toast / Alerta Flutuante */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-2 p-3 rounded-xl text-xs font-semibold shadow-md transition-all animate-in fade-in slide-in-from-top-2 ${
            feedback.tipo === 'sucesso'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
              : feedback.tipo === 'erro'
              ? 'bg-red-50 text-red-800 border border-red-300'
              : 'bg-blue-50 text-blue-800 border border-blue-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.tipo === 'sucesso' && <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />}
            {feedback.tipo === 'erro' && <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />}
            {feedback.tipo === 'info' && <Wifi className="w-4 h-4 text-blue-600 flex-shrink-0" />}
            <span>{feedback.texto}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded hover:bg-black/5"
          >
            <X className="w-3.5 h-3.5 opacity-70" />
          </button>
        </div>
      )}

      {/* Linha 1: Título do App e Logout */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-black text-brand-dark tracking-tight">
            Agenda de Retiradas
          </h1>
          <p className="text-xs text-brand-gray font-medium">
            Operação de Campo - Sinuelo
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 min-h-[44px] px-3 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 rounded-xl shadow-xs hover:bg-red-50 hover:text-red-700 hover:border-red-200 active:scale-95 transition-all cursor-pointer"
            title="Sair do aplicativo"
          >
            <LogOut className="w-4 h-4 text-slate-500" />
            <span>Sair</span>
          </button>
        </div>
      </div>

      {/* Linha 2: Indicador de Rede, Última Atualização e Botão Manual 'Buscar novas O.S.' */}
      <div className="flex items-center justify-between gap-2 p-2 bg-white rounded-xl border border-slate-200 shadow-xs">
        {/* Indicador Visual Online/Offline e Timestamp */}
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
              }`}
              aria-hidden="true"
            />
            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
              {isOnline ? 'Online' : 'Offline'}
            </span>
          </div>
          {ultimaAtualizacao && (
            <span className="text-[10px] text-slate-500 font-medium">
              {ultimaAtualizacao}
            </span>
          )}
        </div>

        {/* Botão Manual 'Buscar novas O.S.' (Alvo de toque >= 44px) */}
        <button
          type="button"
          onClick={handleAtualizar}
          disabled={atualizando}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-50 text-slate-700 border border-slate-300 hover:bg-brand hover:text-white hover:border-brand active:scale-95 transition-all shadow-xs disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
          title="Buscar novas O.S. e sincronizar rota"
          aria-label="Atualizar rota e buscar novas ordens de serviço"
        >
          <RefreshCw className={`w-4 h-4 ${atualizando ? 'animate-spin text-brand' : 'text-slate-600'}`} />
          <span>{atualizando ? 'Buscando...' : 'Buscar novas'}</span>
        </button>
      </div>
    </header>
  );
}
