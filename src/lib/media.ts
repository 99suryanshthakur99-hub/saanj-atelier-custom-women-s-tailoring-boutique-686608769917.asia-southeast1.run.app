export function isSafeImageSrc(src?: string | null): boolean {
  if (!src || typeof src !== 'string') return false;
  if (src.startsWith('/src/assets/images/')) return true;
  if (src.startsWith('https://')) return true;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src)) return true;
  return false;
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 640,
  quality = 0.72
): Promise<{ fileName: string; mimeType: 'image/jpeg'; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image processor unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let currentQuality = quality;
        let dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
        while (dataUrl.length > 110000 && currentQuality > 0.35) {
          currentQuality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
        }

        const safeName = (file.name || 'design-reference.jpg')
          .replace(/[^a-zA-Z0-9._\- ]/g, '')
          .slice(0, 100) || 'design-reference.jpg';

        resolve({
          fileName: safeName,
          mimeType: 'image/jpeg',
          dataUrl,
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function convertMeasurementValue(
  value: number,
  from: 'in' | 'cm',
  to: 'in' | 'cm'
): number {
  if (from === to) return value;
  const converted = from === 'in' ? value * 2.54 : value / 2.54;
  return Number(converted.toFixed(1));
}
