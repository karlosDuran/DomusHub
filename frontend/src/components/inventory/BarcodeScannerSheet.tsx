import React, { useEffect, useId, useRef, useState } from 'react';
import type { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  Flashlight,
  FlashlightOff,
  Minus,
  Plus,
  PlusCircle,
  ScanBarcode,
  Search
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../api/client';
import {
  inventoryApi,
  LOCATION_LABELS,
  Product
} from '../../api/inventory';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';

interface BarcodeScannerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateWithBarcode: (code: string) => void;
  onProductAdjusted: () => void;
}

function formatQty(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

export function BarcodeScannerSheet({
  open,
  onOpenChange,
  onCreateWithBarcode,
  onProductAdjusted
}: BarcodeScannerSheetProps) {
  const reactId = useId().replace(/:/g, '');
  const readerId = `casahub-barcode-${reactId}`;

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastCodeRef = useRef<string>('');

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [manualCode, setManualCode] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [scannedCode, setScannedCode] = useState<string | null>(null);
  const [foundProduct, setFoundProduct] = useState<Product | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [expiryInput, setExpiryInput] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  const stopCamera = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    setCameraActive(false);
    setTorchOn(false);
    setTorchSupported(false);
    if (inst) {
      try {
        if (inst.isScanning) {
          await inst.stop();
        }
        inst.clear();
      } catch {
        // Ignore teardown errors when unmounting
      }
    }
  };

  const lookupCode = async (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) return;
    setLookingUp(true);
    setScannedCode(clean);
    setFoundProduct(null);
    setNotFoundCode(null);

    try {
      const product = await inventoryApi.findByBarcode(clean);
      setFoundProduct(product);
      setExpiryInput(product.expiryDate || '');
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFoundCode(clean);
      } else {
        toast.error(err instanceof ApiError ? err.message : 'Error consultando el código.');
      }
    } finally {
      setLookingUp(false);
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    await stopCamera();
    lastCodeRef.current = '';

    try {
      const { Html5Qrcode: Html5QrcodeCtor } = await import('html5-qrcode');
      const html5QrCode = new Html5QrcodeCtor(readerId);
      scannerRef.current = html5QrCode;

      await html5QrCode.start(
        { facingMode: 'environment' },
        {
          fps: 12,
          qrbox: { width: 250, height: 140 },
          aspectRatio: 1.5
        },
        async (decodedText) => {
          const clean = decodedText.trim();
          if (!clean || clean === lastCodeRef.current) return;
          lastCodeRef.current = clean;
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            navigator.vibrate(70);
          }
          await stopCamera();
          await lookupCode(clean);
        },
        () => {
          // Per-frame miss is expected
        }
      );

      setCameraActive(true);

      // Probe torch capability safely
      try {
        const caps = html5QrCode.getRunningTrackCameraCapabilities();
        const torch = caps.torchFeature();
        setTorchSupported(torch.isSupported());
      } catch {
        setTorchSupported(false);
      }
    } catch {
      setCameraError(
        'No se pudo abrir la cámara trasera (verifica permisos o HTTPS). También puedes escribir el código abajo.'
      );
      setCameraActive(false);
    }
  };

  useEffect(() => {
    if (open) {
      setScannedCode(null);
      setFoundProduct(null);
      setNotFoundCode(null);
      setManualCode('');
      setCameraError(null);
      // Wait a tick for portal DOM element to mount
      const t = setTimeout(() => {
        startCamera();
      }, 180);
      return () => {
        clearTimeout(t);
        stopCamera();
      };
    } else {
      stopCamera();
    }
  }, [open]);

  const toggleTorch = async () => {
    const inst = scannerRef.current;
    if (!inst || !torchSupported) return;
    try {
      const torch = inst.getRunningTrackCameraCapabilities().torchFeature();
      const next = !torchOn;
      await torch.apply(next);
      setTorchOn(next);
    } catch {
      toast.error('No se pudo controlar la linterna en este dispositivo.');
    }
  };

  const handleQuickAdjust = async (delta: number, label: string) => {
    if (!foundProduct) return;
    setAdjusting(true);
    try {
      const res = await inventoryApi.adjust(foundProduct.id, {
        delta,
        source: 'BARCODE',
        note: label,
        expiryDate: expiryInput || null
      });
      setFoundProduct(res.product);
      toast.success(
        res.addedToShoppingList
          ? `${res.product.name}: ${formatQty(res.product.quantity)} ${res.product.unit} · Enviado a Compras`
          : `${res.product.name}: ${formatQty(res.product.quantity)} ${res.product.unit}`
      );
      onProductAdjusted();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo actualizar.');
    } finally {
      setAdjusting(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    await stopCamera();
    await lookupCode(manualCode);
  };

  const handleScanAnother = () => {
    setScannedCode(null);
    setFoundProduct(null);
    setNotFoundCode(null);
    setManualCode('');
    startCamera();
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title="Escáner de código de barras"
      description="Apunta al código del producto o escríbelo manualmente."
    >
      <div className="space-y-4">
        {/* Live Camera Viewport (hidden once a result is displayed) */}
        {!foundProduct && !notFoundCode && (
          <div className="space-y-3">
            <div className="relative rounded-2xl overflow-hidden bg-canvas border border-line min-h-[210px] flex items-center justify-center">
              <div id={readerId} className="w-full" />

              {!cameraActive && !cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-ink-muted text-[13px] pointer-events-none">
                  <ScanBarcode className="w-7 h-7 animate-pulse" />
                  <span>Iniciando cámara...</span>
                </div>
              )}

              {cameraActive && torchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  aria-label={torchOn ? 'Apagar linterna' : 'Encender linterna'}
                  className="pressable absolute top-3 right-3 z-10 w-10 h-10 rounded-xl bg-black/65 text-white border border-white/20 flex items-center justify-center cursor-pointer"
                >
                  {torchOn ? <FlashlightOff className="w-4 h-4" /> : <Flashlight className="w-4 h-4" />}
                </button>
              )}
            </div>

            {cameraError && (
              <div className="p-3 rounded-xl bg-subtle border border-line text-[12.5px] text-ink-muted leading-relaxed">
                {cameraError}
              </div>
            )}

            {/* Manual barcode fallback */}
            <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Escribir código manualmente..."
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14px] text-ink placeholder:text-ink-subtle tabular-nums focus:border-ink"
              />
              <Button type="submit" variant="secondary" size="md" loading={lookingUp}>
                <Search className="w-4 h-4" />
                <span>Buscar</span>
              </Button>
            </form>
          </div>
        )}

        {/* Found Product Quick Action Card */}
        {foundProduct && (
          <div className="p-4 rounded-2xl bg-subtle/75 border border-line space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-ink-subtle tabular-nums">
                  Código {scannedCode}
                </div>
                <h3 className="text-[17px] font-bold text-ink leading-snug mt-0.5">
                  {foundProduct.name}
                </h3>
                <div className="text-[12.5px] text-ink-muted mt-0.5">
                  {LOCATION_LABELS[foundProduct.location]} · En casa:{' '}
                  <strong className="text-ink tabular-nums">
                    {formatQty(foundProduct.quantity)} {foundProduct.unit}
                  </strong>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={adjusting || foundProduct.quantity <= 0}
                onClick={() => handleQuickAdjust(-1, 'Escaneo -1 (Usé)')}
              >
                <Minus className="w-4 h-4" />
                <span>-1 (Usé)</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={adjusting}
                onClick={() => handleQuickAdjust(1, 'Escaneo +1 (Compré)')}
              >
                <Plus className="w-4 h-4" />
                <span>+1 (Compré)</span>
              </Button>
            </div>

            <div>
              <label
                htmlFor="scan-expiry"
                className="block text-[12px] font-semibold text-ink-muted mb-1"
              >
                Actualizar caducidad al ajustar (opcional)
              </label>
              <input
                id="scan-expiry"
                type="date"
                value={expiryInput}
                onChange={(e) => setExpiryInput(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-line-strong bg-surface text-[14px] text-ink tabular-nums focus:border-ink"
              />
            </div>

            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={handleScanAnother}
              className="w-full"
            >
              <Camera className="w-4 h-4" />
              <span>Escanear otro producto</span>
            </Button>
          </div>
        )}

        {/* Not Found -> Prefilled Creation */}
        {notFoundCode && (
          <div className="p-5 rounded-2xl bg-subtle/75 border border-line text-center space-y-3.5">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-surface border border-line flex items-center justify-center text-ink">
              <ScanBarcode className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[16px] font-bold text-ink">Producto no registrado</div>
              <p className="text-[13px] text-ink-muted mt-1 tabular-nums">
                El código <strong className="text-ink">{notFoundCode}</strong> aún no está en tu inventario.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={handleScanAnother}
                className="flex-1"
              >
                Escanear otro
              </Button>
              <Button
                type="button"
                size="md"
                onClick={() => {
                  const code = notFoundCode;
                  onOpenChange(false);
                  onCreateWithBarcode(code);
                }}
                className="flex-1"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Dar de alta</span>
              </Button>
            </div>
          </div>
        )}
      </div>
    </ResponsiveSheet>
  );
}
