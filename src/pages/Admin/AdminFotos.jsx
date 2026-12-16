import { useState, useMemo } from 'react';
import {
  Folder,
  FolderOpen,
  Search,
  Users,
  CalendarDays,
  RefreshCw,
  Download,
  ChevronRight,
  ArrowLeft,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  X,
  ZoomIn,
  Image as ImageIcon,
  User,
  Hash,
  FileArchive,
} from 'lucide-react';
import { useAdminFotos } from '../../hooks/useAdminFotos';
import { getCurrentMonthBR, formatDateBR } from '../../utils/dateUtils';
import { baixarFotoIndividual } from '../../utils/zipUtils';
import ModalZoomFoto from '../../components/ModalZoomFoto';

export default function AdminFotos() {
  const {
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
    recarregar,
    baixandoZip,
    progressoZip,
    feedbackZip,
    setFeedbackZip,
    baixarOrdensComoZip,
    cancelarDownloadZip,
  } = useAdminFotos();

  // Navegação no explorador de pastas
  const [mesSelecionado, setMesSelecionado] = useState(null);
  const [dataSelecionada, setDataSelecionada] = useState(null);
  const [osSelecionadaId, setOsSelecionadaId] = useState(null);
  const [fotoModal, setFotoModal] = useState(null);

  const limparNavegacao = () => {
    setMesSelecionado(null);
    setDataSelecionada(null);
    setOsSelecionadaId(null);
  };

  const handleAlterarMesAno = (novoMes) => {
    limparNavegacao();
    setMesAnoFiltro(novoMes);
  };

  const handleAlterarTecnico = (novoTecnico) => {
    limparNavegacao();
    setTecnicoFiltro(novoTecnico);
  };

  const modoBuscaDireta = Boolean(busca.trim() || tecnicoFiltro);

  // Nós selecionados na árvore
  const mesAtualNode = useMemo(
    () => arvorePastas.find((m) => m.mesAno === mesSelecionado) || null,
    [arvorePastas, mesSelecionado]
  );

  const diaAtualNode = useMemo(
    () => mesAtualNode?.dias.find((d) => d.data === dataSelecionada) || null,
    [mesAtualNode, dataSelecionada]
  );

  const osAtual = useMemo(
    () => ordensFiltradas.find((o) => o.id === osSelecionadaId) || null,
    [ordensFiltradas, osSelecionadaId]
  );

  const handleVoltarRaiz = () => {
    setMesSelecionado(null);
    setDataSelecionada(null);
    setOsSelecionadaId(null);
  };

  const handleVoltarMes = () => {
    setDataSelecionada(null);
    setOsSelecionadaId(null);
  };

  const handleVoltarDia = () => {
    setOsSelecionadaId(null);
  };

  const nomeZipFiltrado = useMemo(() => {
    const partes = ['sinuelo_fotos'];
    if (mesAnoFiltro) partes.push(mesAnoFiltro);
    else partes.push('todos_meses');
    if (tecnicoFiltro) {
      const tec = tecnicos.find((t) => t.id === tecnicoFiltro);
      if (tec?.nome) partes.push(tec.nome);
    }
    if (busca.trim()) partes.push(busca.trim());
    return partes.join('_');
  }, [mesAnoFiltro, tecnicoFiltro, tecnicos, busca]);

  const percentualZip =
    progressoZip && progressoZip.total > 0
      ? Math.round((progressoZip.atual / progressoZip.total) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center flex-shrink-0">
            <FolderOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-black text-slate-900">Acervo de Fotos</h2>
            <p className="text-xs text-slate-500 font-medium">
              Diretório estruturado por <span className="font-mono font-semibold text-slate-700">Mês-Ano / Data / OS_Cliente</span>.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <span className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700">
            {ordensFiltradas.length} O.S. • {totalFotosFiltradas} foto{totalFotosFiltradas === 1 ? '' : 's'}
          </span>

          <button
            type="button"
            disabled={baixandoZip || totalFotosFiltradas === 0}
            onClick={() => baixarOrdensComoZip(ordensFiltradas, nomeZipFiltrado)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
          >
            {baixandoZip ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileArchive className="w-4 h-4" />
            )}
            <span>Baixar Filtradas (.zip)</span>
          </button>
        </div>
      </div>

      {/* Barra de Filtros e Busca */}
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          {/* Busca por OS / Cliente / MAC */}
          <div className="md:col-span-5 flex flex-col gap-1">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-brand" />
              Buscar Pasta (Nº O.S., Cliente ou MAC)
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setOsSelecionadaId(null);
                }}
                placeholder="Ex: 123456 ou Maria Silva..."
                className="w-full pl-9 pr-9 py-2 rounded-xl border border-slate-300 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand transition-all"
              />
              {busca && (
                <button
                  type="button"
                  onClick={() => setBusca('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  title="Limpar busca"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Filtro por Técnico */}
          <div className="md:col-span-3 flex flex-col gap-1">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-brand" />
              Técnico
            </label>
            <select
              value={tecnicoFiltro}
              onChange={(e) => handleAlterarTecnico(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-brand/30 transition-all"
            >
              <option value="">Todos os Técnicos</option>
              {tecnicos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome || t.email}
                  {t.ativo === false ? ' (Inativo)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Filtro por Mês/Ano */}
          <div className="md:col-span-3 flex flex-col gap-1">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5 text-brand" />
              Mês/Ano
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="month"
                value={mesAnoFiltro}
                onChange={(e) => handleAlterarMesAno(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-brand/30 transition-all"
              />
              {mesAnoFiltro ? (
                <button
                  type="button"
                  onClick={() => handleAlterarMesAno('')}
                  className="px-2.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 whitespace-nowrap cursor-pointer"
                  title="Buscar em todos os meses"
                >
                  Todos
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleAlterarMesAno(getCurrentMonthBR())}
                  className="px-2.5 py-2 rounded-xl border border-brand/30 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-brand whitespace-nowrap cursor-pointer"
                  title="Voltar para o mês atual"
                >
                  Mês Atual
                </button>
              )}
            </div>
          </div>

          {/* Botão Atualizar */}
          <div className="md:col-span-1 flex justify-end">
            <button
              type="button"
              onClick={recarregar}
              disabled={carregando}
              title="Recarregar fotos"
              className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer h-[38px]"
            >
              <RefreshCw className={`w-4 h-4 ${carregando ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {busca.trim() && mesAnoFiltro && (
          <p className="text-xs text-slate-500">
            Buscando em <strong className="text-slate-700">{mesAnoFiltro}</strong>. Para procurar em meses anteriores, clique em{' '}
            <button
              type="button"
              onClick={() => handleAlterarMesAno('')}
              className="text-brand font-bold underline cursor-pointer"
            >
              Todos
            </button>
            .
          </p>
        )}
      </div>

      {/* Progresso do Download ZIP */}
      {baixandoZip && progressoZip && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 space-y-2.5 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-blue-900">
              <Loader2 className="w-4 h-4 animate-spin text-brand" />
              <span>
                {progressoZip.fase === 'compactando'
                  ? 'Gerando arquivo .zip...'
                  : `Baixando fotos (${progressoZip.atual} de ${progressoZip.total})...`}
              </span>
            </div>
            <button
              type="button"
              onClick={cancelarDownloadZip}
              className="px-3 py-1 rounded-lg bg-white border border-red-200 text-red-700 hover:bg-red-50 text-xs font-bold cursor-pointer"
            >
              Cancelar
            </button>
          </div>
          <div className="w-full h-2.5 bg-blue-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-brand transition-all duration-200"
              style={{ width: `${percentualZip}%` }}
            />
          </div>
        </div>
      )}

      {/* Feedback ZIP */}
      {feedbackZip && !baixandoZip && (
        <div
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            feedbackZip.tipo === 'erro'
              ? 'bg-red-50 border-red-200 text-red-800'
              : feedbackZip.tipo === 'aviso'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackZip.tipo === 'sucesso' ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            )}
            <span>{feedbackZip.texto}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackZip(null)}
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Erro de consulta */}
      {erro && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{erro}</span>
        </div>
      )}

      {/* Área Principal: Explorador / Resultados / Galeria */}
      {carregando ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-16 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-7 h-7 animate-spin text-brand" />
          <span className="text-sm font-semibold">Carregando acervo de fotos...</span>
        </div>
      ) : ordensFiltradas.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-14 text-center">
          <Folder className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700">Nenhuma foto encontrada</p>
          <p className="text-xs text-slate-500 mt-1">
            Tente limpar a busca, trocar o técnico ou selecionar outro mês.
          </p>
        </div>
      ) : osAtual ? (
        /* ─── Nível 4: Galeria Interna da Pasta da O.S. ─────────────────────────── */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-5">
          {/* Breadcrumb + Voltar */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={modoBuscaDireta ? () => setOsSelecionadaId(null) : handleVoltarDia}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar</span>
              </button>

              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 flex-wrap">
                <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                  {osAtual.mesAno}
                </span>
                <ChevronRight className="w-3.5 h-3.5" />
                <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                  {osAtual.dataRef}
                </span>
                <ChevronRight className="w-3.5 h-3.5" />
                <span className="font-mono font-bold text-brand-dark bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  {osAtual.folderName}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={baixandoZip}
              onClick={() => baixarOrdensComoZip([osAtual], osAtual.folderName)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all disabled:opacity-50 cursor-pointer self-start sm:self-auto"
            >
              <Download className="w-4 h-4" />
              <span>Baixar Pasta da O.S. (.zip)</span>
            </button>
          </div>

          {/* Info da O.S. */}
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 bg-slate-50 px-4 py-3 rounded-xl border border-slate-200">
            <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
              <Hash className="w-3.5 h-3.5 text-brand" />
              O.S. {osAtual.numero_os}
            </span>
            <span className="font-semibold text-slate-800">{osAtual.cliente_nome}</span>
            <span className="inline-flex items-center gap-1 text-slate-600">
              <User className="w-3.5 h-3.5 text-slate-400" />
              {osAtual.tecnicoNome}
            </span>
            <span className="inline-flex items-center gap-1 text-slate-600">
              <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
              {formatDateBR(osAtual.dataRef)}
            </span>
          </div>

          {/* Grid de Fotos */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {osAtual.fotos.map((foto, idx) => (
              <div
                key={foto.id || idx}
                className="group bg-slate-50 rounded-xl border border-slate-200 overflow-hidden shadow-2xs hover:border-brand/50 transition-all flex flex-col"
              >
                <div
                  onClick={() =>
                    setFotoModal({
                      url: foto.url,
                      titulo: `${osAtual.folderName} • MAC: ${foto.mac}`,
                      nomeDownload: foto.nomeDownloadIndividual,
                    })
                  }
                  className="relative aspect-4/3 w-full bg-slate-200 cursor-pointer overflow-hidden flex items-center justify-center"
                  title="Clique para ampliar"
                >
                  <img
                    src={foto.url}
                    alt={foto.mac}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                    <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/75 text-white px-2.5 py-1.5 rounded-lg flex items-center gap-1 text-xs font-bold">
                      <ZoomIn className="w-3.5 h-3.5" />
                      Ampliar
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-white border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-bold text-slate-900 truncate" title={foto.mac}>
                      {foto.mac}
                    </p>
                    <p className="text-[10px] font-semibold text-emerald-700">
                      {foto.isExtra ? 'Equipamento Extra' : 'Recolhido'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => baixarFotoIndividual(foto.url, foto.nomeDownloadIndividual)}
                    className="p-2 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-800 transition-colors cursor-pointer flex-shrink-0"
                    title="Baixar foto individual"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : modoBuscaDireta ? (
        /* ─── Modo Resultados Diretos (Busca Textual ou Filtro Técnico) ────────── */
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Pastas encontradas ({ordensFiltradas.length})
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {ordensFiltradas.map((os) => (
              <PastaOSCard
                key={os.id}
                os={os}
                baixandoZip={baixandoZip}
                onAbrir={() => setOsSelecionadaId(os.id)}
                onBaixarZip={() => baixarOrdensComoZip([os], os.folderName)}
              />
            ))}
          </div>
        </div>
      ) : (
        /* ─── Modo Explorador de Diretórios (Mês/Ano -> Data -> OS_Cliente) ─────── */
        <div className="space-y-4">
          {/* Breadcrumb */}
          <div className="bg-white px-4 py-3 rounded-xl border border-slate-200 flex items-center gap-2 text-xs font-bold text-slate-600 flex-wrap">
            <button
              type="button"
              onClick={handleVoltarRaiz}
              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                !mesSelecionado ? 'bg-brand/10 text-brand' : 'hover:bg-slate-100 text-slate-700'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Diretório Raiz</span>
            </button>

            {mesAtualNode && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <button
                  type="button"
                  onClick={handleVoltarMes}
                  className={`px-2 py-1 rounded-lg transition-colors cursor-pointer ${
                    !dataSelecionada ? 'bg-brand/10 text-brand' : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  {mesAtualNode.mesAno} ({mesAtualNode.label})
                </button>
              </>
            )}

            {diaAtualNode && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="px-2 py-1 rounded-lg bg-brand/10 text-brand font-mono">
                  {diaAtualNode.data} ({diaAtualNode.label})
                </span>
              </>
            )}
          </div>

          {/* Nível 1: Pastas de Mês/Ano */}
          {!mesAtualNode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {arvorePastas.map((mes) => (
                <div
                  key={mes.mesAno}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs hover:border-amber-400 transition-all flex flex-col justify-between gap-4"
                >
                  <button
                    type="button"
                    onClick={() => setMesSelecionado(mes.mesAno)}
                    className="flex items-start gap-3 text-left cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 group-hover:bg-amber-200 transition-colors">
                      <Folder className="w-6 h-6 fill-amber-300/60" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-slate-400">{mes.mesAno}</p>
                      <h3 className="text-base font-black text-slate-900 truncate group-hover:text-brand transition-colors">
                        {mes.label}
                      </h3>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">
                        {mes.dias.length} dia{mes.dias.length > 1 ? 's' : ''} • {mes.totalOS} O.S. •{' '}
                        {mes.totalFotos} foto{mes.totalFotos > 1 ? 's' : ''}
                      </p>
                    </div>
                  </button>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setMesSelecionado(mes.mesAno)}
                      className="text-xs font-bold text-brand hover:underline cursor-pointer"
                    >
                      Abrir pasta →
                    </button>
                    <button
                      type="button"
                      disabled={baixandoZip}
                      onClick={() =>
                        baixarOrdensComoZip(
                          mes.dias.flatMap((d) => d.ordens),
                          `sinuelo_${mes.mesAno}`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Baixar .zip</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Nível 2: Pastas de Data */}
          {mesAtualNode && !diaAtualNode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {mesAtualNode.dias.map((dia) => (
                <div
                  key={dia.data}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs hover:border-amber-400 transition-all flex flex-col justify-between gap-4"
                >
                  <button
                    type="button"
                    onClick={() => setDataSelecionada(dia.data)}
                    className="flex items-start gap-3 text-left cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 group-hover:bg-amber-200 transition-colors">
                      <Folder className="w-6 h-6 fill-amber-300/60" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-slate-400">{dia.data}</p>
                      <h3 className="text-base font-black text-slate-900 group-hover:text-brand transition-colors">
                        {dia.label}
                      </h3>
                      <p className="text-xs text-slate-500 font-medium mt-0.5">
                        {dia.totalOS} O.S. • {dia.totalFotos} foto{dia.totalFotos > 1 ? 's' : ''}
                      </p>
                    </div>
                  </button>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setDataSelecionada(dia.data)}
                      className="text-xs font-bold text-brand hover:underline cursor-pointer"
                    >
                      Abrir dia →
                    </button>
                    <button
                      type="button"
                      disabled={baixandoZip}
                      onClick={() => baixarOrdensComoZip(dia.ordens, `sinuelo_${dia.data}`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Baixar .zip</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Nível 3: Pastas OS_NomeCliente */}
          {diaAtualNode && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {diaAtualNode.ordens.map((os) => (
                <PastaOSCard
                  key={os.id}
                  os={os}
                  baixandoZip={baixandoZip}
                  onAbrir={() => setOsSelecionadaId(os.id)}
                  onBaixarZip={() => baixarOrdensComoZip([os], os.folderName)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal de Zoom */}
      {fotoModal && (
        <ModalZoomFoto
          fotoUrl={fotoModal.url}
          titulo={fotoModal.titulo}
          nomeDownload={fotoModal.nomeDownload}
          onClose={() => setFotoModal(null)}
        />
      )}
    </div>
  );
}

function PastaOSCard({ os, baixandoZip, onAbrir, onBaixarZip }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs hover:border-brand/50 transition-all flex flex-col justify-between gap-3">
      <button
        type="button"
        onClick={onAbrir}
        className="flex items-start gap-3 text-left cursor-pointer group"
      >
        <div className="w-10 h-10 rounded-xl bg-blue-50 text-brand flex items-center justify-center flex-shrink-0 group-hover:bg-blue-100 transition-colors">
          <Folder className="w-5 h-5 fill-blue-200/70" />
        </div>
        <div className="min-w-0 flex-1">
          <p
            className="font-mono text-xs font-bold text-slate-900 truncate group-hover:text-brand transition-colors"
            title={os.folderName}
          >
            {os.folderName}
          </p>
          <p className="text-xs text-slate-600 font-medium truncate mt-0.5">{os.cliente_nome}</p>

          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
              <CalendarDays className="w-3 h-3" />
              {formatDateBR(os.dataRef)}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold truncate max-w-[140px]">
              <User className="w-3 h-3 flex-shrink-0" />
              <span className="truncate">{os.tecnicoNome}</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
              <ImageIcon className="w-3 h-3" />
              {os.fotos.length} foto{os.fotos.length > 1 ? 's' : ''}
            </span>
          </div>
        </div>
      </button>

      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onAbrir}
          className="text-xs font-bold text-brand hover:underline cursor-pointer"
        >
          Ver fotos ({os.fotos.length}) →
        </button>
        <button
          type="button"
          disabled={baixandoZip}
          onClick={onBaixarZip}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>.zip</span>
        </button>
      </div>
    </div>
  );
}
