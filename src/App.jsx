import React, { useState, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { supabase } from './supabase';
import HomeTecnico from './pages/HomeTecnico';
import AdminDashboard from './pages/Admin/AdminDashboard';
import Login from './pages/Login';
import { Loader2 } from 'lucide-react';
import { limparOrdensAntigas } from './services/syncService';

export default function App() {
  const [session, setSession] = useState(null);
  const [userRole, setUserRole] = useState(null); // 'ADMIN' | 'TECNICO' | null
  const [carregando, setCarregando] = useState(true);
  const userIdAtualRef = useRef(null);

  // Passo 1: Busca a role do usuário na tabela 'usuarios'
  const buscarRoleUsuario = async (userSession) => {
    if (!userSession?.user?.email) {
      setUserRole(null);
      return;
    }

    try {
      // 1. Tenta consultar pela coluna email
      const { data, error } = await supabase
        .from('usuarios')
        .select('role, ativo')
        .eq('email', userSession.user.email)
        .single();

      if (!error && data) {
        if (data.ativo === false) {
          console.warn('Usuário desativado tentando acessar:', userSession.user.email);
          await supabase.auth.signOut();
          setUserRole(null);
          setSession(null);
          return;
        }

        if (data.role) {
          setUserRole(data.role.toUpperCase());
          return;
        }
      }
    } catch (err) {
      console.warn('Aviso ao consultar role de usuário no Supabase:', err);
    }

    // Role padrão para operação de campo caso não encontre
    setUserRole('TECNICO');
  };

  useEffect(() => {
    let montado = true;

    // Executa faxina preventiva no IndexedDB na inicialização do app
    limparOrdensAntigas().catch((err) => console.warn('Aviso faxina inicial no Dexie:', err));

    async function inicializar() {
      try {
        const { data: { session: sessaoAtual } } = await supabase.auth.getSession();
        if (montado) {
          setSession(sessaoAtual);
          if (sessaoAtual) {
            userIdAtualRef.current = sessaoAtual.user?.id || null;
            await buscarRoleUsuario(sessaoAtual);
          }
        }
      } catch (err) {
        console.error('Erro ao inicializar sessão:', err);
      } finally {
        if (montado) {
          setCarregando(false);
        }
      }
    }

    inicializar();

    // Ouve alterações no estado de autenticação (login, logout, refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, novaSessao) => {
      if (!montado) return;
      setSession(novaSessao);

      if (!novaSessao) {
        userIdAtualRef.current = null;
        setUserRole(null);
        setCarregando(false);
        return;
      }

      const novoUserId = novaSessao.user?.id || null;
      const mesmoUsuario = Boolean(novoUserId && novoUserId === userIdAtualRef.current);

      // Evita desmontar/recarregar a tela em TOKEN_REFRESHED ou revalidação ao trocar de aba (Desktop e Mobile)
      if (event === 'TOKEN_REFRESHED' || mesmoUsuario) {
        return;
      }

      userIdAtualRef.current = novoUserId;
      setCarregando(true);
      await buscarRoleUsuario(novaSessao);
      if (montado) {
        setCarregando(false);
      }
    });

    return () => {
      montado = false;
      subscription?.unsubscribe();
    };
  }, []);

  // Ecrã de carregamento enquanto valida sessão e role
  if (carregando) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 text-brand animate-spin" />
        <span className="text-sm font-semibold text-slate-600 tracking-wide">
          A carregar sistema...
        </span>
      </div>
    );
  }

  // Passo 2: Desvio de rotas baseado no role (Role-Based Routing)
  return (
    <BrowserRouter>
      <Routes>
        {session ? (
          <>
            <Route
              path="/"
              element={
                userRole === 'ADMIN' ? (
                  <AdminDashboard session={session} />
                ) : (
                  <HomeTecnico session={session} />
                )
              }
            />
            {userRole === 'ADMIN' && (
              <>
                <Route path="/admin" element={<AdminDashboard session={session} />} />
                <Route path="/admin/tecnicos" element={<AdminDashboard session={session} paginaInicial="TECNICOS" />} />
                <Route path="/admin/agenda" element={<AdminDashboard session={session} paginaInicial="AGENDA" />} />
                <Route path="/admin/importar" element={<AdminDashboard session={session} paginaInicial="IMPORTAR" />} />
                <Route path="/admin/exportar" element={<AdminDashboard session={session} paginaInicial="EXPORTAR" />} />
              </>
            )}
            <Route path="/login" element={<Navigate to="/" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : (
          <>
            <Route path="/login" element={<Login />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </>
        )}
      </Routes>
    </BrowserRouter>
  );
}
