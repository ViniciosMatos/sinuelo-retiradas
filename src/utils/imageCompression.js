/**
 * Utilitário de compressão de fotos no cliente otimizado para baixa RAM (ex: Redmi 12C):
 * - Usa createImageBitmap com resizeWidth para decodificação subamostrada sem alocar 12MP-50MP na RAM.
 * - Redimensiona para largura/altura máxima de 800px mantendo proporção.
 * - Formato WebP (com fallback JPEG) e limite <= 250KB para economizar dados móveis (3G/4G) e RAM.
 */
const MAX_DIMENSAO = 800;
const LIMITE_BYTES = 250 * 1024;

function canvasParaBlobComLimite(canvas) {
  return new Promise((resolve, reject) => {
    const liberarCanvas = () => {
      canvas.width = 0;
      canvas.height = 0;
    };

    const exportarBlob = (qualidade, formato = 'image/webp') => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            if (formato === 'image/webp') {
              exportarBlob(qualidade, 'image/jpeg');
            } else {
              liberarCanvas();
              reject(new Error('Não foi possível gerar o Blob da imagem comprimida.'));
            }
            return;
          }

          if (blob.size > LIMITE_BYTES && qualidade > 0.3) {
            exportarBlob(Math.max(0.3, Number((qualidade - 0.15).toFixed(2))), formato);
          } else {
            liberarCanvas();
            resolve(blob);
          }
        },
        formato,
        qualidade
      );
    };

    exportarBlob(0.7, 'image/webp');
  });
}

function calcularDimensoes(width, height, maxDimensao = MAX_DIMENSAO) {
  if (width <= maxDimensao && height <= maxDimensao) {
    return { width, height };
  }
  if (width > height) {
    return {
      width: maxDimensao,
      height: Math.round((height * maxDimensao) / width),
    };
  }
  return {
    width: Math.round((width * maxDimensao) / height),
    height: maxDimensao,
  };
}

async function comprimirViaBitmap(file) {
  if (typeof createImageBitmap !== 'function') {
    throw new Error('createImageBitmap indisponível');
  }

  const bitmap = await createImageBitmap(file, {
    resizeWidth: MAX_DIMENSAO,
    resizeQuality: 'medium',
  });

  try {
    const { width, height } = calcularDimensoes(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.width = 0;
      canvas.height = 0;
      throw new Error('Falha ao obter contexto gráfico 2D do Canvas.');
    }

    ctx.drawImage(bitmap, 0, 0, width, height);
    return await canvasParaBlobComLimite(canvas);
  } finally {
    bitmap.close();
  }
}

function comprimirViaImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = async () => {
      try {
        const { width, height } = calcularDimensoes(img.width, img.height);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          canvas.width = 0;
          canvas.height = 0;
          return reject(new Error('Falha ao obter contexto gráfico 2D do Canvas.'));
        }

        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(objectUrl);

        const blob = await canvasParaBlobComLimite(canvas);
        resolve(blob);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Falha ao interpretar o arquivo de imagem.'));
    };
    img.src = objectUrl;
  });
}

export async function comprimirFotoMAC(file) {
  if (!file) {
    throw new Error('Nenhum arquivo fornecido para compressão.');
  }

  try {
    return await comprimirViaBitmap(file);
  } catch {
    return await comprimirViaImage(file);
  }
}
