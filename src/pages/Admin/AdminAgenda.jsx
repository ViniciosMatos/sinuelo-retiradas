import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "../../supabase";
import { getTodayBR, formatDateBR, addDiasBR } from "../../utils/dateUtils";
import ModalZoomFoto from "../../components/ModalZoomFoto";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CalendarDays,
  Users,
  RefreshCw,
  Hash,
  User,
  MapPin,
  Clock,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Pencil,
  X,
  Save,
  Loader2,
  Cloud,
  Camera,
  MessageCircle,
  Router,
  Ban,
  Eye,
  ZoomIn,
  History,
  CalendarPlus,
} from "lucide-react";

// ─── Helpers ────────────────────────────────────────────────────────────────

const formatarData = formatDateBR;
const addDias = addDiasBR;
const hojeISO = getTodayBR;

// ─── Modal de Edição ─────────────────────────────────────────────────────────

function ModalEditarOS({ os, tecnicos, onClose, onSaved }) {
  const isReagendamento = os.status === "IMPRODUTIVA" && !os._reagendadaDeHistorico;
  const [form, setForm] = useState({
    endereco: os.endereco || "",
    bairro: os.bairro || "",
    cidade: os.cidade || "",
    observacao_cliente: os.observacao_cliente || "",
    horario_marcado: os.horario_marcado || "",
    data_agendada: isReagendamento ? hojeISO() : (os.data_agendada || ""),
    tecnico_id: os.tecnico_id || "",
    status: isReagendamento ? "PENDENTE" : (os.status || "PENDENTE"),
  });
  const [salvando, setSalvando] = useState(false);
  const [erroModal, setErroModal] = useState("");

  const handleChange = (field) => (e) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleSalvar = async () => {
    setSalvando(true);
    setErroModal("");
    try {
      const payload = {
        endereco: form.endereco,
        bairro: form.bairro,
        cidade: form.cidade,
        observacao_cliente: form.observacao_cliente || null,
        horario_marcado: form.horario_marcado || null,
        data_agendada: form.data_agendada || null,
        tecnico_id: form.tecnico_id || null,
        status: isReagendamento ? "PENDENTE" : form.status,
      };

      if (isReagendamento) {
        payload.observacao_tecnico = null;
        payload.concluido_em = null;
        payload.requer_verificacao = false;
      }

      const { error } = await supabase
        .from("ordens_servico")
        .update(payload)
        .eq("id", os.id);

      if (error) throw error;
      onSaved();
      onClose();
    } catch (e) {
      setErroModal(e.message || "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  };

  const labelCls =
    "block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1";
  const inputCls =
    "w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand transition-colors";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50 flex-shrink-0">
          <div className="flex items-center gap-2">
            {isReagendamento ? (
              <CalendarPlus className="w-4 h-4 text-amber-600" />
            ) : (
              <Pencil className="w-4 h-4 text-brand" />
            )}
            <h2 className="font-bold text-slate-800 text-sm">
              {isReagendamento ? "Reagendar O.S. Improdutiva" : "Editar O.S."}{" "}
              <span className="text-brand">#{os.numero_os}</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {isReagendamento && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
              Ao confirmar, a O.S. voltará para <strong>Pendente</strong> na nova data escolhida. A tentativa improdutiva anterior já está preservada no histórico.
            </div>
          )}
          {/* Endereço */}
          <div>
            <label className={labelCls}>Endereço</label>
            <input
              className={inputCls}
              value={form.endereco}
              onChange={handleChange("endereco")}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Bairro</label>
              <input
                className={inputCls}
                value={form.bairro}
                onChange={handleChange("bairro")}
              />
            </div>
            <div>
              <label className={labelCls}>Cidade</label>
              <input
                className={inputCls}
                value={form.cidade}
                onChange={handleChange("cidade")}
              />
            </div>
          </div>

          {/* Observação */}
          <div>
            <label className={labelCls}>Observação do Cliente</label>
            <textarea
              className={inputCls + " resize-none"}
              rows={3}
              value={form.observacao_cliente}
              onChange={handleChange("observacao_cliente")}
            />
          </div>

          {/* Data + Horário */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Data Agendada</label>
              <input
                type="date"
                className={inputCls}
                value={form.data_agendada}
                onChange={handleChange("data_agendada")}
              />
            </div>
            <div>
              <label className={labelCls}>Horário Marcado</label>
              <input
                type="time"
                className={inputCls}
                value={form.horario_marcado}
                onChange={handleChange("horario_marcado")}
              />
            </div>
          </div>

          {/* Técnico */}
          <div>
            <label className={labelCls}>Técnico Responsável</label>
            <select
              className={inputCls}
              value={form.tecnico_id}
              onChange={handleChange("tecnico_id")}
            >
              <option value="">— Não atribuído —</option>
              {tecnicos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome || t.email}{t.ativo === false ? ' (Inativo)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Status */}
          {!isReagendamento && (
            <div>
              <label className={labelCls}>Status</label>
              <select
                className={inputCls}
                value={form.status}
                onChange={handleChange("status")}
              >
                <option value="PENDENTE">Pendente</option>
                <option value="CONCLUIDA">Concluída</option>
                <option value="IMPRODUTIVA">Improdutiva</option>
              </select>
            </div>
          )}

          {erroModal && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              {erroModal}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-slate-100 bg-slate-50 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSalvar}
            disabled={salvando}
            className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-brand hover:bg-brand-light disabled:opacity-60 transition-all flex items-center gap-2"
          >
            {salvando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {isReagendamento ? "Confirmar Reagendamento" : "Salvar Alterações"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Card Admin ──────────────────────────────────────────────────────────────

function CardOSAdmin({ os, tecnicos, onEditar, somenteLeitura }) {
  const [expandido, setExpandido] = useState(false);
  const [fotoModal, setFotoModal] = useState(null); // { url, titulo }
  const temHorario = Boolean(os.horario_marcado?.trim());
  const obsCliente = os.observacao_cliente || os.obs_cliente;
  const temObs = Boolean(obsCliente?.trim());
  const nomeTecnico = tecnicos.find((t) => t.id === os.tecnico_id);

  const isReagendadaHistorico = Boolean(os._reagendadaDeHistorico);
  const histRegistro = os._reagendadaDeHistorico;
  const historicoOrdenado = [...(os.historico_improdutivas || [])].sort(
    (a, b) => new Date(b.registrado_em || b.data_visita) - new Date(a.registrado_em || a.data_visita)
  );

  const isEncerrada = os.status === "CONCLUIDA" || os.status === "IMPRODUTIVA";
  const equipamentos = os.equipamentos || [];
  const equipNormais = equipamentos.filter((e) => e.mac_esperado !== "EXTRA");
  const equipExtras = equipamentos.filter((e) => e.mac_esperado === "EXTRA");

  const statusBadge = () => {
    if (isReagendadaHistorico)
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
          <History className="w-3.5 h-3.5" /> Improdutiva (Reagendada)
        </span>
      );
    if (os.status === "CONCLUIDA")
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
          <CheckCircle className="w-3.5 h-3.5" /> Concluída
        </span>
      );
    if (os.status === "IMPRODUTIVA")
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-red-100 text-red-800 border border-red-300">
          <XCircle className="w-3.5 h-3.5" /> Improdutiva
        </span>
      );
    if (somenteLeitura)
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
          <Ban className="w-3.5 h-3.5" /> Não Encerrada
        </span>
      );
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
        Pendente
      </span>
    );
  };

  const podeEditar = !isReagendadaHistorico && !somenteLeitura && !isEncerrada;
  const podeReagendar = !isReagendadaHistorico && os.status === "IMPRODUTIVA";

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl bg-white shadow-md border transition-all ${
        isEncerrada && os.status === "CONCLUIDA"
          ? "border-emerald-200"
          : isEncerrada && os.status === "IMPRODUTIVA"
            ? "border-red-200"
            : somenteLeitura
              ? "border-amber-200"
              : "border-slate-200"
      } flex flex-col text-left`}
    >
      {/* Tarja lateral */}
      {temHorario && (
        <div
          className="w-full h-1 bg-action-alert flex-shrink-0"
          aria-hidden="true"
        />
      )}

      <div className="flex-1 p-4 flex flex-col gap-2.5">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-1 text-xs font-semibold text-brand bg-slate-100 px-2.5 py-1 rounded-md">
            <Hash className="w-3.5 h-3.5" />
            <span>{os.numero_os}</span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {temHorario && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-950 border border-action-alert">
                <Clock className="w-3.5 h-3.5 text-action-alert" />
                {os.horario_marcado}
              </span>
            )}
            {os.turno && (
              <span className="text-xs font-medium px-2 py-0.5 rounded bg-slate-200 text-slate-700 uppercase">
                {os.turno}
              </span>
            )}
            {statusBadge()}
          </div>
        </div>

        {/* Técnico */}
        {nomeTecnico && (
          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <User className="w-3.5 h-3.5 text-slate-400" />
            <span>{nomeTecnico.nome || nomeTecnico.email}</span>
          </div>
        )}

        {/* Cliente */}
        <div className="flex items-start gap-2">
          <User className="w-5 h-5 text-brand mt-0.5 flex-shrink-0" />
          <h3 className="font-bold text-base text-brand-dark leading-snug break-words">
            {os.cliente_nome || "Cliente não informado"}
          </h3>
        </div>

        {/* Endereço */}
        <div className="flex items-start gap-2 text-sm text-slate-600">
          <MapPin className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
          <p className="line-clamp-2 leading-relaxed">
            {os.endereco || "Endereço não informado"}
            {os.bairro ? ` - ${os.bairro}` : ""}
            {os.cidade ? `, ${os.cidade}` : ""}
          </p>
        </div>

        {/* Contatos */}
        {os.telefone_1 && (
          <div className="text-xs text-slate-600 font-medium">
            {os.telefone_1}
          </div>
        )}
        {os.telefone_2 && (
          <div className="text-xs text-slate-600 font-medium">
            {os.telefone_2}
          </div>
        )}

        {/* Observação */}
        {temObs && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-amber-900 border border-amber-200 text-xs font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 text-action-alert flex-shrink-0" />
            <span className="truncate">⚠️ {obsCliente}</span>
          </div>
        )}

        {/* ─── Painel Expansível de Detalhes / Encerramento ──────────── */}
        {expandido && (
          <div className="mt-2 pt-3 border-t border-slate-200 space-y-3 animate-in fade-in slide-in-from-top-1 duration-200">
            {/* Info de encerramento para CONCLUÍDA */}
            {os.status === "CONCLUIDA" && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-200">
                  <CheckCircle className="w-4 h-4" />
                  <span>Encerrada como Concluída</span>
                  {os.concluido_em && (
                    <span className="ml-auto text-[10px] font-medium text-emerald-600">
                      {new Date(os.concluido_em).toLocaleString("pt-BR")}
                    </span>
                  )}
                </div>

                {os.requer_verificacao && (
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-800 bg-amber-50 px-3 py-2 rounded-lg border border-amber-200">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Requer verificação administrativa</span>
                  </div>
                )}

                {os.observacao_tecnico && (
                  <div className="text-xs text-slate-700 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                    <span className="font-bold text-slate-500 uppercase text-[10px] tracking-wider block mb-1">
                      Obs. do Técnico
                    </span>
                    {os.observacao_tecnico}
                  </div>
                )}

                {/* Galeria de Fotos dos Equipamentos Recolhidos (2 por linha com zoom) */}
                {equipamentos.filter((e) => e.foto_url).length > 0 && (
                  <div className="space-y-2 pt-1">
                    <span className="font-bold text-[10px] text-slate-500 uppercase tracking-wider block">
                      Fotos dos Equipamentos Recolhidos (
                      {equipamentos.filter((e) => e.foto_url).length})
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      {equipamentos
                        .filter((e) => e.foto_url)
                        .map((eq, idx) => {
                          const macLabel =
                            eq.mac_esperado === "EXTRA"
                              ? `EXTRA #${idx + 1}`
                              : eq.mac_esperado;
                          return (
                            <div
                              key={eq.id || idx}
                              className="group relative bg-slate-50 rounded-xl border border-slate-200 overflow-hidden shadow-2xs hover:border-brand/50 transition-all flex flex-col"
                            >
                              {/* Container da Foto com botão de Zoom */}
                              <div
                                onClick={() =>
                                  setFotoModal({
                                    url: eq.foto_url,
                                    titulo: `Equipamento MAC: ${macLabel}`,
                                  })
                                }
                                className="relative aspect-4/3 w-full bg-slate-200 cursor-pointer overflow-hidden flex items-center justify-center"
                                title="Clique para expandir e dar zoom"
                              >
                                <img
                                  src={eq.foto_url}
                                  alt={`MAC ${macLabel}`}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                  loading="lazy"
                                />
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                                  <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-black/75 text-white p-1.5 rounded-lg flex items-center gap-1 text-[11px] font-bold backdrop-blur-xs">
                                    <ZoomIn className="w-3.5 h-3.5" />
                                    <span>Zoom</span>
                                  </span>
                                </div>
                              </div>

                              {/* MAC e Identificação abaixo da Foto */}
                              <div className="p-2 bg-white flex flex-col gap-0.5 border-t border-slate-100">
                                <span
                                  className="font-mono text-xs font-bold text-slate-900 truncate"
                                  title={macLabel}
                                >
                                  {macLabel}
                                </span>
                                <span className="text-[10px] font-semibold text-emerald-700 flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                                  {eq.mac_esperado === "EXTRA"
                                    ? "Aparelho Extra"
                                    : "Recolhido"}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}

                {/* Lista Textual de Equipamentos */}
                {equipNormais.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <span className="font-bold text-[10px] text-slate-500 uppercase tracking-wider block">
                      Status da Relação de Equipamentos ({equipNormais.length})
                    </span>
                    {equipNormais.map((eq) => (
                      <div
                        key={eq.id}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs ${
                          eq.foi_recolhido
                            ? "bg-emerald-50/70 border-emerald-200"
                            : "bg-amber-50/70 border-amber-200"
                        }`}
                      >
                        <Router className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                        <span className="font-mono font-bold text-slate-800">
                          {eq.mac_esperado}
                        </span>
                        <span
                          className={`ml-auto font-bold text-[10px] uppercase ${
                            eq.foi_recolhido
                              ? "text-emerald-700"
                              : "text-amber-700"
                          }`}
                        >
                          {eq.foi_recolhido ? "✓ Recolhido" : "✗ Não entregue"}
                        </span>
                        {eq.foto_url && (
                          <button
                            type="button"
                            onClick={() =>
                              setFotoModal({
                                url: eq.foto_url,
                                titulo: `Equipamento MAC: ${eq.mac_esperado}`,
                              })
                            }
                            className="p-1 rounded bg-white border border-slate-200 hover:border-brand text-brand transition-colors cursor-pointer"
                            title="Ver foto com zoom"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Extras */}
                {equipExtras.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <span className="font-bold text-[10px] text-purple-600 uppercase tracking-wider block">
                      Extras ({equipExtras.length})
                    </span>
                    {equipExtras.map((eq) => (
                      <div
                        key={eq.id}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-purple-200 bg-purple-50/50 text-xs"
                      >
                        <Router className="w-3.5 h-3.5 text-purple-400 flex-shrink-0" />
                        <span className="font-bold text-purple-800">
                          Equipamento Extra
                        </span>
                        {eq.foto_url && (
                          <button
                            type="button"
                            onClick={() =>
                              setFotoModal({
                                url: eq.foto_url,
                                titulo: "Equipamento Extra Recolhido",
                              })
                            }
                            className="ml-auto p-1 rounded bg-white border border-purple-200 hover:border-brand text-brand transition-colors cursor-pointer"
                            title="Ver foto com zoom"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Info de visita improdutiva passada (quando já reagendada para outra data) */}
            {isReagendadaHistorico && histRegistro && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-amber-900 bg-amber-50 px-3 py-2 rounded-lg border border-amber-200">
                  <span className="flex items-center gap-1.5">
                    <History className="w-4 h-4 text-amber-600" />
                    Visita improdutiva nesta data
                  </span>
                  {os.data_agendada && (
                    <span className="text-[11px] font-bold text-brand bg-white px-2 py-0.5 rounded border border-amber-200">
                      Reagendada para {formatarData(os.data_agendada)}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-700 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                  <span className="font-bold text-slate-500 uppercase text-[10px] tracking-wider block mb-1">
                    Motivo na data
                  </span>
                  {histRegistro.motivo}
                  {histRegistro.observacao_tecnico ? ` — ${histRegistro.observacao_tecnico}` : ""}
                </div>
              </div>
            )}

            {/* Info de encerramento para IMPRODUTIVA */}
            {!isReagendadaHistorico && os.status === "IMPRODUTIVA" && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-red-800 bg-red-50 px-3 py-2 rounded-lg border border-red-200">
                  <XCircle className="w-4 h-4" />
                  <span>Encerrada como Improdutiva</span>
                  {os.concluido_em && (
                    <span className="ml-auto text-[10px] font-medium text-red-600">
                      {new Date(os.concluido_em).toLocaleString("pt-BR")}
                    </span>
                  )}
                </div>

                {historicoOrdenado[0]?.motivo && (
                  <div className="text-xs text-slate-700 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                    <span className="font-bold text-slate-500 uppercase text-[10px] tracking-wider block mb-1">
                      Motivo
                    </span>
                    {historicoOrdenado[0].motivo}
                  </div>
                )}

                {os.observacao_tecnico && (
                  <div className="text-xs text-slate-700 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                    <span className="font-bold text-slate-500 uppercase text-[10px] tracking-wider block mb-1">
                      Obs. do Técnico
                    </span>
                    {os.observacao_tecnico}
                  </div>
                )}
              </div>
            )}

            {/* Status "Não Encerrada" em dias passados */}
            {!isReagendadaHistorico && somenteLeitura && !isEncerrada && (
              <div className="flex items-center gap-2 text-xs font-bold text-amber-800 bg-amber-50 px-3 py-2 rounded-lg border border-amber-200">
                <Ban className="w-4 h-4" />
                <span>
                  Esta O.S. não foi encerrada pelo técnico na data agendada.
                </span>
              </div>
            )}

            {/* Histórico Completo de Visitas Improdutivas (1:N) */}
            {historicoOrdenado.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <span className="font-bold text-[10px] text-amber-800 uppercase tracking-wider flex items-center gap-1">
                  <History className="w-3 h-3" />
                  Histórico de Improdutivas ({historicoOrdenado.length})
                </span>
                <div className="space-y-1.5">
                  {historicoOrdenado.map((h) => {
                    const tecHist = tecnicos.find((t) => t.id === h.tecnico_id);
                    return (
                      <div
                        key={h.id}
                        className="text-xs bg-amber-50/70 border border-amber-200 rounded-lg px-3 py-2 text-slate-700"
                      >
                        <div className="flex items-center justify-between gap-2 font-bold text-amber-950">
                          <span>{formatarData(h.data_visita)}</span>
                          {tecHist && (
                            <span className="text-[10px] font-semibold text-slate-600">
                              {tecHist.nome || tecHist.email}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 font-semibold text-red-800">{h.motivo}</p>
                        {h.observacao_tecnico && (
                          <p className="text-[11px] text-slate-600 mt-0.5">{h.observacao_tecnico}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Rodapé único sempre embaixo no card */}
        <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
          {/* Botão Ver Detalhes / Recolher embaixo à esquerda */}
          {(isEncerrada || somenteLeitura || isReagendadaHistorico || historicoOrdenado.length > 0) && (
            <button
              type="button"
              onClick={() => setExpandido(!expandido)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 active:scale-95 transition-all cursor-pointer shadow-2xs"
            >
              <Eye className="w-3.5 h-3.5 text-slate-500" />
              <span>{expandido ? "Recolher" : "Ver Detalhes"}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${expandido ? "rotate-180" : ""}`}
              />
            </button>
          )}

          {/* Botão Reagendar (para O.S. IMPRODUTIVA) */}
          {podeReagendar && (
            <button
              type="button"
              onClick={() => onEditar(os)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 active:scale-95 transition-all shadow-sm ml-auto cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              Reagendar O.S.
            </button>
          )}

          {/* Botão Editar (apenas OS pendentes do dia corrente à direita) */}
          {podeEditar && (
            <button
              type="button"
              onClick={() => onEditar(os)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-brand hover:bg-brand-light active:scale-95 transition-all shadow-sm ml-auto cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Editar O.S.
            </button>
          )}
        </div>
      </div>

      {/* Modal de Zoom de Foto */}
      {fotoModal && (
        <ModalZoomFoto
          fotoUrl={fotoModal.url}
          titulo={fotoModal.titulo}
          onClose={() => setFotoModal(null)}
        />
      )}
    </div>
  );
}

// ─── Página Principal ────────────────────────────────────────────────────────

export default function AdminAgenda() {
  const [dataAtual, setDataAtual] = useState(hojeISO());
  const [tecnicoFiltro, setTecnicoFiltro] = useState("");
  const [tecnicos, setTecnicos] = useState([]);
  const [ordens, setOrdens] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [osEditando, setOsEditando] = useState(null);

  // Busca lista de técnicos
  useEffect(() => {
    async function fetchTecnicos() {
      const { data } = await supabase
        .from("usuarios")
        .select("id, nome, email, ativo")
        .eq("role", "TECNICO")
        .order("nome");
      if (data) setTecnicos(data);
    }
    fetchTecnicos();
  }, []);

  // Busca ordens filtradas (com equipamentos e histórico de improdutivas)
  const fetchOrdens = useCallback(async () => {
    setCarregando(true);
    try {
      let query = supabase
        .from("ordens_servico")
        .select("*, equipamentos(*), historico_improdutivas(*)")
        .eq("data_agendada", dataAtual)
        .order("ordem_importacao", { ascending: true });

      if (tecnicoFiltro) {
        query = query.eq("tecnico_id", tecnicoFiltro);
      }

      let histQuery = supabase
        .from("historico_improdutivas")
        .select("*, ordens_servico(*, equipamentos(*), historico_improdutivas(*))")
        .eq("data_visita", dataAtual);

      if (tecnicoFiltro) {
        histQuery = histQuery.eq("tecnico_id", tecnicoFiltro);
      }

      const [{ data, error }, { data: histData, error: histError }] = await Promise.all([
        query,
        histQuery,
      ]);

      if (error) {
        console.error("Erro ao buscar ordens:", error);
      }

      const mapa = new Map();
      for (const os of data || []) {
        mapa.set(os.id, os);
      }

      if (!histError && histData) {
        for (const h of histData) {
          const osPai = h.ordens_servico;
          if (!osPai) continue;
          if (!mapa.has(osPai.id)) {
            mapa.set(osPai.id, {
              ...osPai,
              _reagendadaDeHistorico: h,
            });
          }
        }
      }

      const listaMesclada = Array.from(mapa.values()).sort(
        (a, b) => (a.ordem_importacao || 999999) - (b.ordem_importacao || 999999)
      );
      setOrdens(listaMesclada);
    } catch (e) {
      console.error("Erro ao buscar ordens:", e);
    } finally {
      setCarregando(false);
    }
  }, [dataAtual, tecnicoFiltro]);

  useEffect(() => {
    fetchOrdens();
  }, [fetchOrdens]);

  const isHoje = dataAtual === hojeISO();
  const isDiaPassado = dataAtual < hojeISO();

  // Contadores rápidos
  const total = ordens.length;
  const pendentes = ordens.filter(
    (o) => !o._reagendadaDeHistorico && (!o.status || o.status === "PENDENTE"),
  ).length;
  const concluidas = ordens.filter(
    (o) => !o._reagendadaDeHistorico && o.status === "CONCLUIDA",
  ).length;
  const improdutivas = ordens.filter(
    (o) => o._reagendadaDeHistorico || o.status === "IMPRODUTIVA",
  ).length;

  return (
    <div className="space-y-5">
      {/* Navegação de Data */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-5 h-5 text-brand" />
          <span className="font-bold text-slate-700 text-sm">
            Agenda do Dia
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setDataAtual((d) => addDias(d, -1))}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 transition-colors"
            title="Dia anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <input
            type="date"
            value={dataAtual}
            onChange={(e) => setDataAtual(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-bold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-brand/30 transition-colors"
          />

          <button
            type="button"
            onClick={() => setDataAtual((d) => addDias(d, 1))}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 transition-colors"
            title="Próximo dia"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {!isHoje && (
            <button
              type="button"
              onClick={() => setDataAtual(hojeISO())}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-brand border border-brand/30 bg-blue-50 hover:bg-blue-100 transition-colors"
            >
              Hoje
            </button>
          )}

          <span className="text-sm font-semibold text-slate-500">
            {formatarData(dataAtual)}
            {isHoje && (
              <span className="ml-1.5 text-xs text-emerald-600 font-bold">
                (hoje)
              </span>
            )}
          </span>
        </div>

        {/* Filtro Técnico */}
        <div className="flex items-center gap-2 sm:ml-auto">
          <Users className="w-4 h-4 text-slate-400 flex-shrink-0" />
          <select
            value={tecnicoFiltro}
            onChange={(e) => setTecnicoFiltro(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-brand/30 transition-colors"
          >
            <option value="">Todos os Técnicos</option>
            {tecnicos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome || t.email}{t.ativo === false ? ' (Inativo)' : ''}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={fetchOrdens}
            disabled={carregando}
            title="Atualizar"
            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 transition-colors disabled:opacity-50"
          >
            <RefreshCw
              className={`w-4 h-4 ${carregando ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* Métricas rápidas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            label: "Total",
            value: total,
            color: "text-slate-700",
            bg: "bg-slate-50",
          },
          {
            label: "Pendentes",
            value: pendentes,
            color: "text-amber-700",
            bg: "bg-amber-50",
          },
          {
            label: "Concluídas",
            value: concluidas,
            color: "text-emerald-700",
            bg: "bg-emerald-50",
          },
          {
            label: "Improdutivas",
            value: improdutivas,
            color: "text-red-700",
            bg: "bg-red-50",
          },
        ].map((m) => (
          <div
            key={m.label}
            className={`${m.bg} rounded-xl border border-slate-200 p-3 text-center`}
          >
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              {m.label}
            </p>
            <p className={`text-2xl font-black mt-0.5 ${m.color}`}>{m.value}</p>
          </div>
        ))}
      </div>

      {/* Lista de Ordens */}
      {carregando ? (
        <div className="flex items-center justify-center py-16 gap-3 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-brand" />
          <span className="text-sm font-semibold">Carregando agenda...</span>
        </div>
      ) : ordens.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <CalendarDays className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-600">
            Nenhuma O.S. para {formatarData(dataAtual)}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {tecnicoFiltro
              ? "Tente remover o filtro de técnico."
              : "Nenhuma ordem agendada para essa data."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {ordens.map((os) => {
            const isEncerrada =
              os.status === "CONCLUIDA" || os.status === "IMPRODUTIVA";
            const somenteLeitura = isDiaPassado || isEncerrada;
            return (
              <CardOSAdmin
                key={os.id}
                os={os}
                tecnicos={tecnicos}
                onEditar={setOsEditando}
                somenteLeitura={somenteLeitura}
              />
            );
          })}
        </div>
      )}

      {/* Modal Editar */}
      {osEditando && (
        <ModalEditarOS
          os={osEditando}
          tecnicos={tecnicos}
          onClose={() => setOsEditando(null)}
          onSaved={fetchOrdens}
        />
      )}
    </div>
  );
}
