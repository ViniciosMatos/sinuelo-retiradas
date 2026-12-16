import JSZip from 'jszip';

/**
 * Sanitiza strings para uso seguro como nome de pasta ou arquivo no Windows/macOS/Linux.
 */
export function sanitizarNomeArquivo(texto, fallback = 'sem_identificacao', maxLen = 70) {
  if (!texto || typeof texto !== 'string') return fallback;

  const semControle = Array.from(texto)
    .map((ch) => (ch.charCodeAt(0) < 32 ? '_' : ch))
    .join('');

  const limpo = semControle
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove acentos para evitar problemas em extratores legados
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+|[._]+$/g, '')
    .slice(0, maxLen);

  return limpo || fallback;
}

/**
 * Infere a extensão do arquivo a partir do Content-Type ou da URL.
 */
function inferirExtensao(url, contentType = '') {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('png')) return 'png';
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';

  try {
    const pathname = new URL(url).pathname;
    const match = pathname.match(/\.([a-zA-Z0-9]{3,4})$/);
    if (match) {
      const ext = match[1].toLowerCase();
      if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
        return ext === 'jpeg' ? 'jpg' : ext;
      }
    }
  } catch {
    // ignora URL inválida
  }
  return 'jpg';
}

/**
 * Dispara o download de um Blob no navegador.
 */
function triggerDownloadBlob(blob, nomeArquivo) {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
}

/**
 * Baixa uma única foto com nome descritivo (contorna bloqueio cross-origin do atributo download).
 */
export async function baixarFotoIndividual(url, nomeBase = 'foto') {
  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const blob = await resp.blob();
    const ext = inferirExtensao(url, blob.type);
    const nomeFinal = `${sanitizarNomeArquivo(nomeBase, 'foto', 100)}.${ext}`;
    triggerDownloadBlob(blob, nomeFinal);
  } catch (err) {
    console.warn('Falha no fetch direto da foto, abrindo em nova aba:', err);
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

/**
 * Empacota múltiplas fotos em um arquivo .zip preservando a estrutura de pastas (mesAno/data/os_nomeCliente).
 * @param {Object} params
 * @param {Array<{ caminhoPasta: string, nomeArquivoBase: string, url: string }>} params.itens
 * @param {string} params.nomeZip
 * @param {function} [params.onProgress]
 * @param {AbortSignal} [params.signal]
 */
export async function gerarEBaixarZipFotos({ itens, nomeZip, onProgress, signal }) {
  if (!itens || itens.length === 0) {
    throw new Error('Nenhuma foto selecionada para download.');
  }

  const zip = new JSZip();
  const total = itens.length;
  let concluidos = 0;
  let sucessos = 0;
  const erros = [];
  const nomesUsados = new Set();

  const CONCORRENCIA = 4;
  let indice = 0;

  async function worker() {
    while (indice < total) {
      if (signal?.aborted) {
        throw new DOMException('Download cancelado pelo usuário.', 'AbortError');
      }

      const currentIdx = indice++;
      const item = itens[currentIdx];

      try {
        const resp = await fetch(item.url, { signal });
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        const blob = await resp.blob();
        const ext = inferirExtensao(item.url, blob.type);

        // Garante nome único dentro da mesma pasta
        const pastaLimpa = item.caminhoPasta.replace(/^\/+|\/+$/g, '');
        const baseLimpa = sanitizarNomeArquivo(item.nomeArquivoBase, `foto_${currentIdx + 1}`, 80);
        let caminhoFinal = `${pastaLimpa}/${baseLimpa}.${ext}`;
        let sufixo = 2;
        while (nomesUsados.has(caminhoFinal.toLowerCase())) {
          caminhoFinal = `${pastaLimpa}/${baseLimpa}_${sufixo}.${ext}`;
          sufixo++;
        }
        nomesUsados.add(caminhoFinal.toLowerCase());

        zip.file(caminhoFinal, blob);
        sucessos++;
      } catch (err) {
        if (err?.name === 'AbortError') throw err;
        erros.push(`${item.caminhoPasta}/${item.nomeArquivoBase}: ${err?.message || 'Erro de rede'} (${item.url})`);
      } finally {
        concluidos++;
        onProgress?.({
          atual: concluidos,
          total,
          sucessos,
          erros: erros.length,
          fase: 'baixando',
        });
      }
    }
  }

  const workers = Array.from({ length: Math.min(CONCORRENCIA, total) }, () => worker());
  await Promise.all(workers);

  if (signal?.aborted) {
    throw new DOMException('Download cancelado pelo usuário.', 'AbortError');
  }

  if (erros.length > 0) {
    zip.file(
      'erros_download.txt',
      `Algumas fotos não puderam ser baixadas (${erros.length} de ${total}):\n\n${erros.join('\n')}\n`
    );
  }

  onProgress?.({
    atual: total,
    total,
    sucessos,
    erros: erros.length,
    fase: 'compactando',
  });

  // STORE evita recompressão inútil de JPEGs e reduz uso de CPU/RAM no navegador
  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'STORE',
  });

  const nomeArquivoZip = `${sanitizarNomeArquivo(nomeZip, 'fotos_sinuelo', 80)}.zip`;
  triggerDownloadBlob(zipBlob, nomeArquivoZip);

  return { total, sucessos, erros: erros.length };
}
