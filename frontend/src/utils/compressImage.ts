export interface CompressedImageResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
}

/**
 * Compresses an image in the mobile browser via <canvas> before uploading over 4G.
 * Targets ~200-250 KB with max dimension 1280px.
 */
export async function compressImage(
  sourceFile: File,
  maxDimension = 1280,
  targetMaxBytes = 250 * 1024
): Promise<CompressedImageResult> {
  const bitmap = await loadImageElement(sourceFile);
  const { width, height } = fitDimensions(bitmap.naturalWidth, bitmap.naturalHeight, maxDimension);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el compresor de imágenes en el navegador.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);

  let quality = 0.82;
  let blob = await canvasToJpegBlob(canvas, quality);

  while (blob.size > targetMaxBytes && quality > 0.45) {
    quality = Math.max(0.45, quality - 0.1);
    blob = await canvasToJpegBlob(canvas, quality);
  }

  const baseName = sourceFile.name.replace(/\.[^.]+$/, '') || 'foto';
  const compressedFile = new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });

  return {
    file: compressedFile,
    originalBytes: sourceFile.size,
    compressedBytes: compressedFile.size,
    width,
    height
  };
}

function fitDimensions(w: number, h: number, maxDim: number) {
  if (Math.max(w, h) <= maxDim) {
    return { width: w, height: h };
  }
  const ratio = maxDim / Math.max(w, h);
  return {
    width: Math.max(1, Math.round(w * ratio)),
    height: Math.max(1, Math.round(h * ratio))
  };
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('No se pudo comprimir la imagen.'))),
      'image/jpeg',
      quality
    );
  });
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('El archivo seleccionado no es una imagen válida.'));
    };
    img.src = url;
  });
}
