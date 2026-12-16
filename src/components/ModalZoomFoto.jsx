import { useState, useEffect } from 'react';
import { Image, ZoomIn, ZoomOut, RotateCw, X, Download } from 'lucide-react';
import { baixarFotoIndividual } from '../utils/zipUtils';

export default function ModalZoomFoto({ fotoUrl, titulo, nomeDownload, onClose }) {
  const [zoom, setZoom] = useState(1);
  const [rotacao, setRotacao] = useState(0);
  const [posicao, setPosicao] = useState({ x: 0, y: 0 });
  const [arrastando, setArrastando] = useState(false);
  const [inicioArrasto, setInicioArrasto] = useState({ x: 0, y: 0 });
  const [baixando, setBaixando] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    setZoom((z) => Math.min(5, Math.max(0.5, Number((z + delta).toFixed(2)))));
  };

  const handleMouseDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setArrastando(true);
    setInicioArrasto({
      x: e.clientX - posicao.x,
      y: e.clientY - posicao.y,
    });
  };

  const handleMouseMove = (e) => {
    if (!arrastando) return;
    setPosicao({
      x: e.clientX - inicioArrasto.x,
      y: e.clientY - inicioArrasto.y,
    });
  };

  const handleMouseUp = () => {
    setArrastando(false);
  };

  const handleReset = () => {
    setZoom(1);
    setRotacao(0);
    setPosicao({ x: 0, y: 0 });
  };

  const handleDownload = async () => {
    setBaixando(true);
    try {
      await baixarFotoIndividual(fotoUrl, nomeDownload || titulo || 'foto_equipamento');
    } finally {
      setBaixando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 backdrop-blur-sm p-4 animate-in fade-in select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {/* Barra superior de controles */}
      <div className="w-full max-w-4xl flex items-center justify-between text-white pb-3 px-2 z-10 gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <Image className="w-4 h-4 text-emerald-400 flex-shrink-0" />
          <span className="text-sm font-bold truncate">
            {titulo || 'Foto do Equipamento'}
          </span>
          <span className="text-[11px] text-slate-400 hidden sm:inline ml-2">
            (Scroll para zoom • Arraste com botão esquerdo)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={baixando}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
            title="Baixar foto"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{baixando ? 'Baixando...' : 'Baixar'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
            }
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            title="Reduzir zoom"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono font-bold w-12 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() =>
              setZoom((z) => Math.min(5, Number((z + 0.25).toFixed(2))))
            }
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            title="Aumentar zoom"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRotacao((r) => (r + 90) % 360)}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            title="Girar 90°"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          {(zoom !== 1 ||
            rotacao !== 0 ||
            posicao.x !== 0 ||
            posicao.y !== 0) && (
            <button
              type="button"
              onClick={handleReset}
              className="px-2 py-1 text-xs rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer font-semibold"
              title="Redefinir visualização"
            >
              Resetar
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/20 hover:bg-red-600 text-white transition-colors ml-1 cursor-pointer"
            title="Fechar (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Área da foto interativa */}
      <div
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        className={`relative w-full max-w-4xl h-[78vh] overflow-hidden rounded-2xl bg-black/60 flex items-center justify-center border border-white/15 shadow-2xl ${
          arrastando ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <img
          src={fotoUrl}
          alt={titulo || 'Equipamento'}
          draggable={false}
          style={{
            transform: `translate(${posicao.x}px, ${posicao.y}px) scale(${zoom}) rotate(${rotacao}deg)`,
            transition: arrastando ? 'none' : 'transform 0.1s ease-out',
          }}
          className="max-h-[75vh] max-w-[85vw] object-contain pointer-events-none"
        />
      </div>
    </div>
  );
}
