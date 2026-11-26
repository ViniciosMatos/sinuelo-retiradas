import React, { useState, useEffect, useCallback } from 'react';
import { supabase, supabaseAdminAuth } from '../../supabase';
import { formatDateBR } from '../../utils/dateUtils';
import {
  Users,
  UserPlus,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Loader2,
  RefreshCw,
  Power,
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  X,
  ShieldCheck,
  Calendar
} from 'lucide-react';

export default function AdminTecnicos() {
  const [tecnicos, setTecnicos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [atualizandoStatusId, setAtualizandoStatusId] = useState(null);
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('TODOS'); // 'TODOS' | 'ATIVOS' | 'INATIVOS'

  // Modal de Novo Técnico
  const [modalNovoAberto, setModalNovoAberto] = useState(false);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [ativoAoCriar, setAtivoAoCriar] = useState(true);
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState('');

  // Modal de Confirmação para Desativar
  const [tecnicoParaDesativar, setTecnicoParaDesativar] = useState(null);
  const [desativando, setDesativando] = useState(false);

  // Feedback Toast
  const [feedback, setFeedback] = useState(null); // { tipo: 'sucesso' | 'erro', texto: '' }

  const mostrarFeedback = (texto, tipo = 'sucesso') => {
    setFeedback({ texto, tipo });
    setTimeout(() => {
      setFeedback((prev) => (prev?.texto === texto ? null : prev));
    }, 4500);
  };

  // Busca lista de técnicos no Supabase
  const carregarTecnicos = useCallback(async () => {
    setCarregando(true);
    try {
      const { data, error } = await supabase
        .from('usuarios')
        .select('*')
        .eq('role', 'TECNICO')
        .order('nome', { ascending: true });

      if (error) throw error;
      setTecnicos(data || []);
    } catch (err) {
      console.error('Erro ao buscar técnicos:', err);
      mostrarFeedback('Não foi possível carregar a lista de técnicos.', 'erro');
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregarTecnicos();
  }, [carregarTecnicos]);

  // Ativação direta de técnico
  const handleAtivar = async (tecnico) => {
    setAtualizandoStatusId(tecnico.id);
    try {
      const { error } = await supabase
        .from('usuarios')
        .update({ ativo: true })
        .eq('id', tecnico.id);

      if (error) throw error;

      setTecnicos((prev) =>
        prev.map((t) => (t.id === tecnico.id ? { ...t, ativo: true } : t))
      );
      mostrarFeedback(`Técnico ${tecnico.nome} foi ativado com sucesso!`, 'sucesso');
    } catch (err) {
      console.error('Erro ao ativar técnico:', err);
      mostrarFeedback('Erro ao ativar o técnico.', 'erro');
    } finally {
      setAtualizandoStatusId(null);
    }
  };

  // Confirmação e desativação de técnico (soft delete + liberação de OS pendentes)
  const confirmarDesativacao = async () => {
    if (!tecnicoParaDesativar) return;

    setDesativando(true);
    try {
      // 1. Marca ativo = false na tabela usuarios
      const { error: errUser } = await supabase
        .from('usuarios')
        .update({ ativo: false })
        .eq('id', tecnicoParaDesativar.id);

      if (errUser) throw errUser;

      // 2. Desvincula O.S. pendentes do técnico para que voltem à fila (Não Atribuído)
      const { error: errOS } = await supabase
        .from('ordens_servico')
        .update({ tecnico_id: null })
        .eq('tecnico_id', tecnicoParaDesativar.id)
        .eq('status', 'PENDENTE');

      if (errOS) {
        console.warn('Aviso ao desvincular O.S. pendentes do técnico:', errOS);
      }

      setTecnicos((prev) =>
        prev.map((t) => (t.id === tecnicoParaDesativar.id ? { ...t, ativo: false } : t))
      );
      mostrarFeedback(`Técnico ${tecnicoParaDesativar.nome} foi desativado.`, 'sucesso');
      setTecnicoParaDesativar(null);
    } catch (err) {
      console.error('Erro ao desativar técnico:', err);
      mostrarFeedback('Erro ao desativar técnico.', 'erro');
    } finally {
      setDesativando(false);
    }
  };

  // Cadastro de novo técnico
  const handleCadastrarTecnico = async (e) => {
    e.preventDefault();
    setErroForm('');

    const nomeLimpo = nome.trim();
    const emailLimpo = email.trim().toLowerCase();

    if (!nomeLimpo) {
      setErroForm('Por favor, informe o nome completo do técnico.');
      return;
    }

    if (!emailLimpo || !emailLimpo.includes('@')) {
      setErroForm('Por favor, informe um endereço de e-mail válido.');
      return;
    }

    if (senha.length < 6) {
      setErroForm('A senha deve conter no mínimo 6 caracteres.');
      return;
    }

    if (senha !== confirmarSenha) {
      setErroForm('A confirmação de senha não confere.');
      return;
    }

    setSalvando(true);

    try {
      // 1. Cria o usuário no Supabase Auth usando o cliente isolado (sem deslogar o admin)
      const { data: authData, error: authError } = await supabaseAdminAuth.auth.signUp({
        email: emailLimpo,
        password: senha,
        options: {
          data: {
            nome: nomeLimpo,
            role: 'TECNICO',
          },
        },
      });

      if (authError) {
        if (authError.message.includes('already registered')) {
          throw new Error('Este e-mail já está cadastrado no sistema.');
        }
        throw authError;
      }

      // Trava de duplicidade caso o Supabase retorne user vazio por proteção
      if (!authData?.user || (authData.user.identities && authData.user.identities.length === 0)) {
        throw new Error('Este e-mail já pertence a outro usuário cadastrado.');
      }

      const novoUserId = authData.user.id;

      // 2. Insere na tabela 'usuarios' vinculando ao ID do Supabase Auth
      const { data: novoTecnicoDb, error: dbError } = await supabase
        .from('usuarios')
        .insert([
          {
            id: novoUserId,
            nome: nomeLimpo,
            email: emailLimpo,
            role: 'TECNICO',
            ativo: ativoAoCriar,
          },
        ])
        .select()
        .single();

      if (dbError) {
        // Se já existia registro na tabela usuarios com esse email, tenta atualizar
        if (dbError.code === '23505') {
          throw new Error('Já existe um técnico cadastrado com este e-mail no banco.');
        }
        throw dbError;
      }

      // Atualiza estado local
      setTecnicos((prev) => [novoTecnicoDb, ...prev]);
      mostrarFeedback(`Técnico ${nomeLimpo} cadastrado com sucesso!`, 'sucesso');

      // Limpa formulário e fecha modal
      setNome('');
      setEmail('');
      setSenha('');
      setConfirmarSenha('');
      setAtivoAoCriar(true);
      setModalNovoAberto(false);
    } catch (err) {
      console.error('Erro ao cadastrar técnico:', err);
      setErroForm(err.message || 'Falha ao registrar novo técnico.');
    } finally {
      setSalvando(false);
    }
  };

  // Filtros aplicados
  const tecnicosFiltrados = tecnicos.filter((t) => {
    const textoBusca = busca.toLowerCase().trim();
    const bateTexto =
      !textoBusca ||
      (t.nome && t.nome.toLowerCase().includes(textoBusca)) ||
      (t.email && t.email.toLowerCase().includes(textoBusca));

    if (!bateTexto) return false;

    if (filtroStatus === 'ATIVOS') return t.ativo === true;
    if (filtroStatus === 'INATIVOS') return t.ativo === false;
    return true;
  });

  const totalAtivos = tecnicos.filter((t) => t.ativo).length;
  const totalInativos = tecnicos.filter((t) => !t.ativo).length;

  return (
    <div className="space-y-6">
      {/* Toast Flutuante de Feedback */}
      {feedback && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center justify-between gap-3 p-4 rounded-xl text-xs font-semibold shadow-xl border animate-in slide-in-from-bottom-3 max-w-sm ${
            feedback.tipo === 'sucesso'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
              : 'bg-red-50 text-red-800 border-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.tipo === 'sucesso' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0" />
            )}
            <span>{feedback.texto}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded hover:bg-black/5"
          >
            <X className="w-4 h-4 opacity-70" />
          </button>
        </div>
      )}

      {/* Header com Ações */}
      <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-brand-dark tracking-tight">
              Equipe de Técnicos
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-blue-100 text-brand-dark uppercase">
              {tecnicos.length} cadastrados
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            Cadastre novos técnicos no banco com e-mail e senha, e controle permissões de acesso ao app.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={carregarTecnicos}
            disabled={carregando}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all disabled:opacity-50 cursor-pointer shadow-xs"
            title="Atualizar lista"
          >
            <RefreshCw className={`w-4 h-4 ${carregando ? 'animate-spin text-brand' : 'text-slate-500'}`} />
            <span className="hidden sm:inline">Atualizar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setErroForm('');
              setModalNovoAberto(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold shadow-md hover:shadow-lg active:scale-98 transition-all cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Novo Técnico</span>
          </button>
        </div>
      </div>

      {/* Cards de Métricas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total de Técnicos</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{tecnicos.length}</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-brand flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider">Técnicos Ativos</p>
            <p className="text-2xl font-black text-emerald-800 mt-1">{totalAtivos}</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Desativados</p>
            <p className="text-2xl font-black text-slate-600 mt-1">{totalInativos}</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center">
            <XCircle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Barra de Filtros e Busca */}
      <div className="bg-white p-4 rounded-2xl shadow-xs border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
        {/* Campo de Busca */}
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por nome ou e-mail..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
          />
          {busca && (
            <button
              type="button"
              onClick={() => setBusca('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filtro por Status */}
        <div className="flex items-center gap-1.5 w-full sm:w-auto bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setFiltroStatus('TODOS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              filtroStatus === 'TODOS'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Todos ({tecnicos.length})
          </button>
          <button
            type="button"
            onClick={() => setFiltroStatus('ATIVOS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              filtroStatus === 'ATIVOS'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-emerald-700'
            }`}
          >
            Ativos ({totalAtivos})
          </button>
          <button
            type="button"
            onClick={() => setFiltroStatus('INATIVOS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              filtroStatus === 'INATIVOS'
                ? 'bg-slate-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Inativos ({totalInativos})
          </button>
        </div>
      </div>

      {/* Lista de Técnicos */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
        {carregando ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-brand animate-spin" />
            <p className="text-xs font-semibold text-slate-500">Carregando técnicos...</p>
          </div>
        ) : tecnicosFiltrados.length === 0 ? (
          <div className="py-16 px-4 text-center">
            <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-700">Nenhum técnico encontrado</p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {busca || filtroStatus !== 'TODOS'
                ? 'Nenhum resultado com os filtros selecionados. Tente ajustar os termos da busca.'
                : 'Nenhum técnico cadastrado ainda. Clique no botão "Novo Técnico" acima para cadastrar o primeiro.'}
            </p>
          </div>
        ) : (
          <>
            {/* Tabela para Telas Médias e Grandes */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/75 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3.5 px-5">Técnico</th>
                    <th className="py-3.5 px-5">E-mail de Acesso</th>
                    <th className="py-3.5 px-5">Data de Criação</th>
                    <th className="py-3.5 px-5 text-center">Status</th>
                    <th className="py-3.5 px-5 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                  {tecnicosFiltrados.map((t) => {
                    const inicial = (t.nome || t.email || 'T')[0].toUpperCase();
                    const isAtualizando = atualizandoStatusId === t.id;

                    return (
                      <tr key={t.id} className="hover:bg-slate-50/60 transition-colors">
                        {/* Nome & Avatar */}
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-brand/10 text-brand font-bold flex items-center justify-center text-sm flex-shrink-0">
                              {inicial}
                            </div>
                            <div>
                              <p className="font-bold text-slate-900 text-sm">{t.nome || 'Sem nome'}</p>
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 mt-0.5">
                                {t.role || 'TECNICO'}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* E-mail */}
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-1.5 text-slate-600 font-semibold">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                            <span>{t.email}</span>
                          </div>
                        </td>

                        {/* Data Criação */}
                        <td className="py-4 px-5 text-slate-500">
                          {t.criado_em ? formatDateBR(t.criado_em) : '--'}
                        </td>

                        {/* Status Badge */}
                        <td className="py-4 px-5 text-center">
                          {t.ativo ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                              Ativo
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              <span className="w-2 h-2 rounded-full bg-slate-400" />
                              Desativado
                            </span>
                          )}
                        </td>

                        {/* Botão de Alternância */}
                        <td className="py-4 px-5 text-right">
                          {t.ativo ? (
                            <button
                              type="button"
                              onClick={() => setTecnicoParaDesativar(t)}
                              disabled={isAtualizando}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                              title="Desativar técnico"
                            >
                              <Power className="w-3.5 h-3.5 text-red-600" />
                              <span>Desativar</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAtivar(t)}
                              disabled={isAtualizando}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                              title="Reativar técnico"
                            >
                              {isAtualizando ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              )}
                              <span>Ativar</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Cards para Telas Pequenas (Mobile) */}
            <div className="md:hidden divide-y divide-slate-100">
              {tecnicosFiltrados.map((t) => {
                const inicial = (t.nome || t.email || 'T')[0].toUpperCase();
                const isAtualizando = atualizandoStatusId === t.id;

                return (
                  <div key={t.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-brand/10 text-brand font-bold flex items-center justify-center text-sm flex-shrink-0">
                          {inicial}
                        </div>
                        <div>
                          <p className="font-bold text-slate-900 text-sm">{t.nome || 'Sem nome'}</p>
                          <p className="text-xs text-slate-500 font-medium">{t.email}</p>
                        </div>
                      </div>

                      {t.ativo ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex-shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Ativo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200 flex-shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                          Inativo
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-400 font-medium">
                        Desde {t.criado_em ? formatDateBR(t.criado_em) : '--'}
                      </span>

                      {t.ativo ? (
                        <button
                          type="button"
                          onClick={() => setTecnicoParaDesativar(t)}
                          disabled={isAtualizando}
                          className="min-h-[44px] px-4 py-2 inline-flex items-center gap-1.5 rounded-xl text-xs font-bold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 active:scale-95 transition-all cursor-pointer"
                        >
                          <Power className="w-4 h-4 text-red-600" />
                          <span>Desativar</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAtivar(t)}
                          disabled={isAtualizando}
                          className="min-h-[44px] px-4 py-2 inline-flex items-center gap-1.5 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 active:scale-95 transition-all cursor-pointer"
                        >
                          {isAtualizando ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          )}
                          <span>Ativar</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Modal: Cadastrar Novo Técnico */}
      {modalNovoAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            {/* Topo do Modal */}
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-brand flex items-center justify-center text-white">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base tracking-tight">Cadastrar Novo Técnico</h3>
                  <p className="text-[11px] text-gray-400 font-medium">
                    Acesso para o aplicativo de campo
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalNovoAberto(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Formulário */}
            <form onSubmit={handleCadastrarTecnico} className="p-6 space-y-4">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-900 leading-relaxed">
                💡 <strong>Login Imediato:</strong> Desative a opção <em>"Confirm email"</em> no Supabase (<strong>Authentication &gt; Providers &gt; Email</strong>) para que o técnico entre direto com a senha sem aguardar e-mail.
              </div>

              {erroForm && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2 animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
                  <span className="font-semibold">{erroForm}</span>
                </div>
              )}

              {/* Nome Completo */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Nome Completo
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    placeholder="Ex: Carlos Silva"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
                  />
                </div>
              </div>

              {/* E-mail */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  E-mail de Acesso
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    placeholder="tecnico@sinuelo.com.br"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
                  />
                </div>
              </div>

              {/* Senha */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Senha Inicial
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={mostrarSenha ? 'text' : 'password'}
                    required
                    placeholder="Mínimo 6 caracteres"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSenha(!mostrarSenha)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {mostrarSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Confirmação de Senha */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Confirmar Senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={mostrarSenha ? 'text' : 'password'}
                    required
                    placeholder="Repita a mesma senha"
                    value={confirmarSenha}
                    onChange={(e) => setConfirmarSenha(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand focus:border-transparent transition-all"
                  />
                </div>
              </div>

              {/* Checkbox de Ativação Inicial */}
              <div className="pt-1">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={ativoAoCriar}
                    onChange={(e) => setAtivoAoCriar(e.target.checked)}
                    className="w-4 h-4 text-brand rounded border-slate-300 focus:ring-brand cursor-pointer"
                  />
                  <span className="text-xs font-semibold text-slate-700">
                    Cadastrar técnico com status <strong className="text-emerald-700">Ativo</strong>
                  </span>
                </label>
              </div>

              {/* Ações do Modal */}
              <div className="pt-4 flex items-center justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalNovoAberto(false)}
                  disabled={salvando}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all cursor-pointer"
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  disabled={salvando}
                  className="px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold shadow-md hover:shadow-lg active:scale-98 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {salvando ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Cadastrando...</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>Salvar Técnico</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirmação de Desativação */}
      {tecnicoParaDesativar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <Power className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-base font-black text-slate-900">
                Desativar Técnico?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Você está desativando o acesso de{' '}
                <strong className="text-slate-900">{tecnicoParaDesativar.nome}</strong>.
              </p>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-left text-[11px] text-amber-900 font-medium space-y-1 mt-2">
                <p className="font-bold flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> Atenção:
                </p>
                <p>• O técnico será desconectado e não conseguirá mais entrar no aplicativo.</p>
                <p>• As O.S. pendentes vinculadas a ele ficarão disponíveis para nova atribuição.</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setTecnicoParaDesativar(null)}
                disabled={desativando}
                className="flex-1 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-all cursor-pointer"
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={confirmarDesativacao}
                disabled={desativando}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {desativando ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span>Sim, Desativar</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}