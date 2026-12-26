import React, { useRef, useState } from 'react';
import { Camera, Image as ImageIcon } from 'lucide-react';
import { CompressedImageResult, compressImage } from '../utils/compressImage';
import { Button } from './ui/Button';

interface CameraCaptureButtonProps {
  onCaptured: (result: CompressedImageResult) => Promise<void> | void;
  disabled?: boolean;
  labelCamera?: string;
  labelGallery?: string;
}

export function CameraCaptureButton({
  onCaptured,
  disabled = false,
  labelCamera = 'Tomar foto',
  labelGallery = 'Galería'
}: CameraCaptureButtonProps) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const compressed = await compressImage(file);
      await onCaptured(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la imagen.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFile}
        className="hidden"
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />

      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="primary"
          size="lg"
          loading={busy}
          disabled={disabled}
          onClick={() => cameraRef.current?.click()}
        >
          {!busy && <Camera className="w-[18px] h-[18px]" />}
          <span>{labelCamera}</span>
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="lg"
          disabled={disabled || busy}
          onClick={() => galleryRef.current?.click()}
        >
          <ImageIcon className="w-[18px] h-[18px]" />
          <span>{labelGallery}</span>
        </Button>
      </div>

      {error && <p className="text-[13px] font-medium text-danger">{error}</p>}
    </div>
  );
}
