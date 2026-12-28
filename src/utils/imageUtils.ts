export interface CompressImageOptions {
  maxDimensions?: number[];
  maxLength?: number;
  preserveAlpha?: boolean;
}

const DEFAULT_MAX_LEN = 60000;

export function compressImageToDataUrl(
  file: File,
  options: CompressImageOptions = {}
): Promise<string> {
  const maxDimensions = options.maxDimensions || [320, 240, 180];
  const maxLength = options.maxLength || DEFAULT_MAX_LEN;
  const preserveAlpha = Boolean(options.preserveAlpha);

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo seleccionado no es una imagen válida.'));
      img.onload = () => {
        for (const maxDim of maxDimensions) {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          if (preserveAlpha) {
            ctx.clearRect(0, 0, w, h);
            const webpUrl = canvas.toDataURL('image/webp', 0.82);
            if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= maxLength) {
              ctx.drawImage(img, 0, 0, w, h);
              const renderedWebp = canvas.toDataURL('image/webp', 0.82);
              if (renderedWebp.length <= maxLength) {
                resolve(renderedWebp);
                return;
              }
            }
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const pngUrl = canvas.toDataURL('image/png');
            if (pngUrl.length <= maxLength) {
              resolve(pngUrl);
              return;
            }
          }

          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          for (const q of [0.76, 0.62, 0.5]) {
            const url = canvas.toDataURL('image/jpeg', q);
            if (url.length <= maxLength) {
              resolve(url);
              return;
            }
          }
        }
        reject(new Error('La imagen es demasiado pesada. Intenta con una imagen más ligera.'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
