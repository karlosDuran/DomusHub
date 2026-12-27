import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Cpu,
  CreditCard,
  Loader2,
  PackagePlus,
  PenLine,
  Plus,
  Receipt,
  Sparkles,
  Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, Profile } from '../../api/client';
import {
  inventoryApi,
  LOCATION_LABELS,
  Product,
  ProductCategory,
  ProductLocation,
  ProductUnit,
  UNITS
} from '../../api/inventory';
import {
  AiQueueStatus,
  EXPENSE_CATEGORIES,
  ReceiptMode,
  receiptsApi
} from '../../api/receipts';
import { CompressedImageResult } from '../../utils/compressImage';
import { CameraCaptureButton } from '../CameraCaptureButton';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';
import { Switch } from '../ui/Switch';

interface ReceiptScannerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMode?: ReceiptMode;
  profiles: Profile[];
  defaultPayerId: number | null;
  onSaved: () => void;
}

interface EditableItem {
  key: string;
  rawTicketName: string;
  normalizedName: string;
  quantity: string;
  packMultiplier: string;
  unitPrice: string;
  subtotal: string;
  addToInventory: boolean;
  productId: number | null;
  matchSource: string;
  location: ProductLocation;
  productCategory: ProductCategory;
  unit: ProductUnit;
  expiryDate: string;
}

const INPUT_CLASS =
  'w-full min-h-[44px] px-3 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14px] text-ink placeholder:text-ink-subtle focus:border-ink';

function todayMeridaIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Merida',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
  return parts;
}

export function ReceiptScannerSheet({
  open,
  onOpenChange,
  initialMode = 'INVENTORY_PURCHASE',
  profiles,
  defaultPayerId,
  onSaved
}: ReceiptScannerSheetProps) {
  const [step, setStep] = useState<'capture' | 'scanning' | 'review'>('capture');
  const [mode, setMode] = useState<ReceiptMode>(initialMode);
  const [paidByUserId, setPaidByUserId] = useState<number | null>(defaultPayerId);
  const [existingProducts, setExistingProducts] = useState<Product[]>([]);
  const [queueStatus, setQueueStatus] = useState<AiQueueStatus | null>(null);

  // Review form state
  const [storeName, setStoreName] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayMeridaIso);
  const [category, setCategory] = useState<string>('Despensa');
  const [totalAmount, setTotalAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [modelUsed, setModelUsed] = useState<string | null>(null);
  const [rawAiJson, setRawAiJson] = useState<unknown>(null);
  const [scanMeta, setScanMeta] = useState<{ latencyMs: number; tokSec: number } | null>(null);
  const [items, setItems] = useState<EditableItem[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep('capture');
    setMode(initialMode);
    setPaidByUserId(defaultPayerId);
    setStoreName('');
    setPurchaseDate(todayMeridaIso());
    setCategory(initialMode === 'DIRECT_EXPENSE' ? 'Otros' : 'Despensa');
    setTotalAmount('');
    setNotes('');
    setPhotoPath(null);
    setPhotoUrl(null);
    setModelUsed(null);
    setRawAiJson(null);
    setScanMeta(null);
    setItems([]);

    inventoryApi.list().then(setExistingProducts).catch(() => {});
  }, [open, initialMode, defaultPayerId]);

  // Poll FIFO GPU queue while scanning
  useEffect(() => {
    if (step !== 'scanning') return;
    let active = true;
    const poll = () => {
      receiptsApi
        .queueStatus()
        .then((st) => {
          if (active) setQueueStatus(st);
        })
        .catch(() => {});
    };
    poll();
    const id = setInterval(poll, 1500);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [step]);

  const handlePhotoCaptured = async (compressed: CompressedImageResult) => {
    setStep('scanning');
    try {
      const draft = await receiptsApi.scan(compressed.file, mode);
      setStoreName(draft.storeName || '');
      setPurchaseDate(draft.purchaseDate || todayMeridaIso());
      setCategory(draft.category || (mode === 'DIRECT_EXPENSE' ? 'Otros' : 'Despensa'));
      setTotalAmount(String(draft.totalAmount ?? 0));
      setPhotoPath(draft.photoPath);
      setPhotoUrl(draft.photoUrl);
      setModelUsed(draft.modelUsed);
      setRawAiJson(draft.rawAiJson);
      setScanMeta({ latencyMs: draft.latencyMs, tokSec: draft.tokensPerSecond });

      setItems(
        draft.items.map((it, idx) => ({
          key: `item-${idx}-${Date.now()}`,
          rawTicketName: it.rawTicketName,
          normalizedName: it.normalizedName,
          quantity: String(it.quantity),
          packMultiplier: String(it.packMultiplier || 1),
          unitPrice: String(it.unitPrice ?? 0),
          subtotal: String(it.subtotal ?? 0),
          addToInventory: mode === 'INVENTORY_PURCHASE' ? it.addToInventory : false,
          productId: it.matchedProductId,
          matchSource: it.matchSource,
          location: it.location || 'ALACENA',
          productCategory: it.productCategory || 'DESPENSA',
          unit: (UNITS.includes(it.unit as ProductUnit) ? it.unit : 'pzas') as ProductUnit,
          expiryDate: it.expiryDate || ''
        }))
      );
      setStep('review');
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : 'No se pudo escanear el ticket. Puedes registrarlo manualmente.'
      );
      setStep('capture');
    }
  };

  const openManualReview = () => {
    setStoreName('');
    setPurchaseDate(todayMeridaIso());
    setCategory(mode === 'DIRECT_EXPENSE' ? 'Otros' : 'Despensa');
    setTotalAmount('');
    setPhotoPath(null);
    setPhotoUrl(null);
    setModelUsed(null);
    setRawAiJson(null);
    setScanMeta(null);
    setItems(
      mode === 'INVENTORY_PURCHASE'
        ? [
            {
              key: `manual-${Date.now()}`,
              rawTicketName: '',
              normalizedName: '',
              quantity: '1',
              packMultiplier: '1',
              unitPrice: '0',
              subtotal: '0',
              addToInventory: true,
              productId: null,
              matchSource: 'NEW',
              location: 'ALACENA',
              productCategory: 'DESPENSA',
              unit: 'pzas',
              expiryDate: ''
            }
          ]
        : []
    );
    setStep('review');
  };

  const addEmptyItem = () => {
    setItems((prev) => [
      ...prev,
      {
        key: `add-${Date.now()}-${prev.length}`,
        rawTicketName: '',
        normalizedName: '',
        quantity: '1',
        packMultiplier: '1',
        unitPrice: '0',
        subtotal: '0',
        addToInventory: mode === 'INVENTORY_PURCHASE',
        productId: null,
        matchSource: 'NEW',
        location: 'ALACENA',
        productCategory: 'DESPENSA',
        unit: 'pzas',
        expiryDate: ''
      }
    ]);
  };

  const updateItem = (key: string, patch: Partial<EditableItem>) => {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  };

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((it) => it.key !== key));
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeName.trim()) {
      toast.error('Escribe el nombre de la tienda o comercio.');
      return;
    }

    const validItems = items
      .filter((it) => it.normalizedName.trim() || it.rawTicketName.trim())
      .map((it) => {
        const clean = (it.normalizedName || it.rawTicketName).trim();
        const raw = (it.rawTicketName || it.normalizedName).trim();
        const qty = Math.max(0.01, Number(it.quantity) || 1);
        const mult = Math.max(0.01, Number(it.packMultiplier) || 1);
        const unitPrice = Math.max(0, Number(it.unitPrice) || 0);
        const sub = Math.max(0, Number(it.subtotal) || unitPrice * qty);
        return {
          rawTicketName: raw,
          normalizedName: clean,
          quantity: qty,
          packMultiplier: mult,
          unitPrice,
          subtotal: sub,
          addToInventory: mode === 'INVENTORY_PURCHASE' && it.addToInventory,
          productId: it.productId,
          location: it.location,
          productCategory: it.productCategory,
          unit: it.unit,
          expiryDate: it.expiryDate || null
        };
      });

    const parsedTotal = Math.max(0, Number(totalAmount) || 0);

    setSaving(true);
    try {
      const res = await receiptsApi.confirm({
        mode,
        storeName: storeName.trim(),
        category: category.trim() || 'Otros',
        purchaseDate,
        totalAmount: parsedTotal,
        paidByUserId,
        photoPath,
        modelUsed,
        rawAiJson,
        notes: notes.trim() || null,
        items: validItems
      });

      toast.success(
        res.inventoryUpdatedCount > 0
          ? `Guardado · ${res.inventoryUpdatedCount} producto${res.inventoryUpdatedCount > 1 ? 's' : ''} sumado${res.inventoryUpdatedCount > 1 ? 's' : ''} al inventario`
          : 'Gasto registrado correctamente'
      );
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar el recibo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={(next) => {
        if (step === 'scanning' && !next) return;
        onOpenChange(next);
      }}
      dismissible={step !== 'scanning'}
      size={step === 'review' ? 'xl' : 'md'}
      title={
        step === 'capture'
          ? 'Registrar recibo o gasto'
          : step === 'scanning'
            ? 'Analizando ticket con IA local'
            : 'Revisar y confirmar'
      }
      description={
        step === 'capture'
          ? 'Elige el tipo de compra, quién pagó y fotografía el ticket o captúralo manual.'
          : step === 'scanning'
            ? 'Procesando en tu servidor doméstico con cola justa para proteger la GPU.'
            : 'Ajusta montos, paquetes (ej. 1 × 12) y decide qué renglones entran al inventario.'
      }
    >
      {/* STEP 1: Mode, Payer & Capture */}
      {step === 'capture' && (
        <div className="space-y-5">
          {/* Mode Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setMode('INVENTORY_PURCHASE');
                setCategory('Despensa');
              }}
              className={`pressable p-3.5 rounded-2xl border text-left space-y-1 cursor-pointer ${
                mode === 'INVENTORY_PURCHASE'
                  ? 'bg-accent-soft border-ink text-ink'
                  : 'bg-subtle/60 border-line text-ink-muted hover:text-ink'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-[14.5px] text-ink">
                <PackagePlus className="w-4 h-4" />
                <span>Compra con inventario</span>
              </div>
              <p className="text-[12px] text-ink-muted">
                Súper (Chedraui, Walmart, Costco): suma artículos al inventario y aprende alias.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('DIRECT_EXPENSE');
                setCategory('Otros');
              }}
              className={`pressable p-3.5 rounded-2xl border text-left space-y-1 cursor-pointer ${
                mode === 'DIRECT_EXPENSE'
                  ? 'bg-accent-soft border-ink text-ink'
                  : 'bg-subtle/60 border-line text-ink-muted hover:text-ink'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-[14.5px] text-ink">
                <CreditCard className="w-4 h-4" />
                <span>Gasto directo</span>
              </div>
              <p className="text-[12px] text-ink-muted">
                Gasolina, comida, farmacia o servicios: solo registra el gasto sin tocar inventario.
              </p>
            </button>
          </div>

          {/* Who Paid */}
          <div>
            <span className="block text-[13px] font-semibold text-ink-muted mb-2">
              ¿Quién pagó?
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {profiles.map((p) => {
                const selected = paidByUserId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPaidByUserId(p.id)}
                    className={`pressable min-h-[44px] px-2.5 py-1.5 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                      selected
                        ? 'bg-accent-soft border-ink text-ink'
                        : 'bg-subtle/60 border-line text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Avatar initials={p.avatarInitials} color={p.avatarColor} size="xs" />
                    <span className="text-[13px] font-semibold truncate">{p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Camera / Gallery Capture */}
          <div className="p-4 rounded-2xl bg-subtle/60 border border-line space-y-3">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
              <Receipt className="w-4 h-4" />
              <span>Escanear ticket con IA local</span>
            </div>
            <CameraCaptureButton onCaptured={handlePhotoCaptured} />
          </div>

          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={openManualReview}
            className="w-full"
          >
            <PenLine className="w-4 h-4" />
            <span>Registrar manualmente sin foto</span>
          </Button>
        </div>
      )}

      {/* STEP 2: GPU Queue & Processing */}
      {step === 'scanning' && (
        <div className="py-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-subtle border border-line flex items-center justify-center text-ink">
            <Loader2 className="w-7 h-7 animate-spin" />
          </div>
          <div className="space-y-1">
            <div className="text-[16px] font-semibold text-ink">
              Leyendo ticket en tu RTX 3060...
            </div>
            <p className="text-[13px] text-ink-muted">
              {queueStatus && queueStatus.queueLength > 1
                ? `Procesando otro recibo... posición en fila: #${queueStatus.queueLength}`
                : queueStatus?.activeModel
                  ? `Modelo activo: ${queueStatus.activeModel}`
                  : 'Extrayendo artículos, precios y buscando alias aprendidos'}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-subtle border border-line text-[12px] text-ink-muted">
            <Cpu className="w-3.5 h-3.5" />
            <span>Inferencia 100% local y privada</span>
          </div>
        </div>
      )}

      {/* STEP 3: Editable Preview & Confirm */}
      {step === 'review' && (
        <form onSubmit={handleConfirm} className="space-y-5">
          {/* AI Banner / Photo Thumbnail */}
          {(photoUrl || scanMeta) && (
            <div className="p-3 rounded-2xl bg-subtle/65 border border-line flex items-center gap-3.5">
              {photoUrl && (
                <img
                  src={photoUrl}
                  alt="Foto del ticket"
                  className="w-14 h-14 rounded-xl object-cover border border-line shrink-0"
                />
              )}
              <div className="flex-1 min-w-0 text-[12.5px] text-ink-muted space-y-0.5 tabular-nums">
                {modelUsed && (
                  <div className="font-semibold text-ink flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-warn" />
                    <span>Leído con {modelUsed}</span>
                  </div>
                )}
                {scanMeta && (
                  <div>
                    {(scanMeta.latencyMs / 1000).toFixed(1)} s
                    {scanMeta.tokSec > 0 ? ` · ${scanMeta.tokSec} tok/s` : ''} · {items.length}{' '}
                    artículos detectados
                  </div>
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStep('capture')}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Repetir</span>
              </Button>
            </div>
          )}

          {/* Header Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="r-store" className="block text-[12.5px] font-semibold text-ink-muted mb-1">
                Tienda / Comercio
              </label>
              <input
                id="r-store"
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Ej. Chedraui, Walmart..."
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label htmlFor="r-date" className="block text-[12.5px] font-semibold text-ink-muted mb-1">
                Fecha
              </label>
              <input
                id="r-date"
                type="date"
                required
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="r-cat" className="block text-[12.5px] font-semibold text-ink-muted mb-1">
                Categoría
              </label>
              <select
                id="r-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={INPUT_CLASS}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="r-total" className="block text-[12.5px] font-semibold text-ink-muted mb-1">
                Total (MXN)
              </label>
              <input
                id="r-total"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                required
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="0.00"
                className={`${INPUT_CLASS} tabular-nums font-semibold`}
              />
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[14px] font-bold text-ink">
                Artículos ({items.length})
              </h3>
              <Button type="button" variant="secondary" size="sm" onClick={addEmptyItem}>
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar renglón</span>
              </Button>
            </div>

            {items.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-line text-center text-[13px] text-ink-muted">
                Sin renglones detallados (se guardará el gasto total directamente).
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((it) => {
                  const totalAdded = (Number(it.quantity) || 1) * (Number(it.packMultiplier) || 1);
                  return (
                    <div
                      key={it.key}
                      className="p-3.5 rounded-2xl bg-subtle/60 border border-line space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {it.matchSource === 'ALIAS' && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-ok-soft text-ok border border-ok/25">
                              Alias aprendido
                            </span>
                          )}
                          {it.matchSource === 'SIMILARITY' && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-accent-soft text-ink border border-line-strong">
                              Empate sugerido
                            </span>
                          )}
                          {it.matchSource === 'NEW' && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-surface text-ink-muted border border-line">
                              Nuevo
                            </span>
                          )}
                          {it.rawTicketName && it.rawTicketName !== it.normalizedName && (
                            <span className="text-[11.5px] text-ink-subtle truncate">
                              Ticket: {it.rawTicketName}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2.5">
                          {mode === 'INVENTORY_PURCHASE' && (
                            <label className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-ink cursor-pointer">
                              <span>Sumar a inventario</span>
                              <Switch
                                checked={it.addToInventory}
                                onCheckedChange={(v) => updateItem(it.key, { addToInventory: v })}
                                aria-label="Sumar a inventario"
                              />
                            </label>
                          )}
                          <button
                            type="button"
                            onClick={() => removeItem(it.key)}
                            aria-label="Quitar renglón"
                            className="pressable w-8 h-8 rounded-lg flex items-center justify-center text-ink-subtle hover:bg-danger-soft hover:text-danger cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <div className="sm:col-span-5">
                          <label className="block text-[11px] font-medium text-ink-subtle mb-1">
                            Nombre limpio
                          </label>
                          <input
                            type="text"
                            value={it.normalizedName}
                            onChange={(e) => updateItem(it.key, { normalizedName: e.target.value })}
                            placeholder="Ej. Leche Lala 1L"
                            className={INPUT_CLASS}
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-ink-subtle mb-1">
                            Cantidad
                          </label>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0.01"
                            value={it.quantity}
                            onChange={(e) => updateItem(it.key, { quantity: e.target.value })}
                            className={`${INPUT_CLASS} tabular-nums`}
                          />
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-ink-subtle mb-1">
                            × Paquete
                          </label>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0.01"
                            value={it.packMultiplier}
                            onChange={(e) => updateItem(it.key, { packMultiplier: e.target.value })}
                            className={`${INPUT_CLASS} tabular-nums`}
                          />
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-medium text-ink-subtle mb-1">
                            Subtotal ($)
                          </label>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            min="0"
                            value={it.subtotal}
                            onChange={(e) => updateItem(it.key, { subtotal: e.target.value })}
                            className={`${INPUT_CLASS} tabular-nums`}
                          />
                        </div>
                      </div>

                      {mode === 'INVENTORY_PURCHASE' && it.addToInventory && (
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1 border-t border-line/70">
                          <div className="sm:col-span-5">
                            <label className="block text-[11px] font-medium text-ink-subtle mb-1">
                              Vincular a producto existente (o crear nuevo)
                            </label>
                            <select
                              value={it.productId ?? ''}
                              onChange={(e) => {
                                const pid = e.target.value ? Number(e.target.value) : null;
                                const matchProd = existingProducts.find((p) => p.id === pid);
                                updateItem(it.key, {
                                  productId: pid,
                                  unit: matchProd ? matchProd.unit : it.unit,
                                  location: matchProd ? matchProd.location : it.location,
                                  matchSource: pid ? 'ALIAS' : 'NEW'
                                });
                              }}
                              className={INPUT_CLASS}
                            >
                              <option value="">+ Crear producto nuevo en inventario</option>
                              {existingProducts.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.quantity} {p.unit})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-ink-subtle mb-1">
                              Unidad
                            </label>
                            <select
                              value={it.unit}
                              onChange={(e) =>
                                updateItem(it.key, { unit: e.target.value as ProductUnit })
                              }
                              className={INPUT_CLASS}
                            >
                              {UNITS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-medium text-ink-subtle mb-1">
                              Ubicación
                            </label>
                            <select
                              value={it.location}
                              onChange={(e) =>
                                updateItem(it.key, { location: e.target.value as ProductLocation })
                              }
                              className={INPUT_CLASS}
                            >
                              {(Object.keys(LOCATION_LABELS) as ProductLocation[]).map((loc) => (
                                <option key={loc} value={loc}>
                                  {LOCATION_LABELS[loc]}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-medium text-ink-subtle mb-1">
                              Caducidad · Suma +{totalAdded.toFixed(0)} {it.unit}
                            </label>
                            <input
                              type="date"
                              value={it.expiryDate}
                              onChange={(e) => updateItem(it.key, { expiryDate: e.target.value })}
                              className={`${INPUT_CLASS} tabular-nums`}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="r-notes" className="block text-[12.5px] font-semibold text-ink-muted mb-1">
              Notas (opcional)
            </label>
            <input
              id="r-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Despensa de la semana, promos 3x2..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2 border-t border-line">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => onOpenChange(false)}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>
            <Button type="submit" size="lg" loading={saving} className="w-full sm:w-auto sm:min-w-[200px]">
              <Check className="w-4 h-4" />
              <span>Confirmar y guardar</span>
            </Button>
          </div>
        </form>
      )}
    </ResponsiveSheet>
  );
}
