import { useEffect, useState } from 'react';
import {
  Barcode,
  Calendar,
  Clock,
  Edit3,
  History,
  Minus,
  Package,
  Plus,
  ShoppingCart,
  Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../api/client';
import {
  CATEGORY_LABELS,
  inventoryApi,
  InventoryLog,
  InventoryLogSource,
  LOCATION_LABELS,
  Product,
  shoppingApi
} from '../../api/inventory';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';
import { SegmentedTabs } from '../ui/SegmentedTabs';

interface ProductDetailSheetProps {
  product: Product | null;
  onClose: () => void;
  onEdit: (product: Product) => void;
  onMutated: (updated?: Product) => void;
}

const SOURCE_LABELS: Record<InventoryLogSource, string> = {
  RECEIPT: 'Recibo IA',
  BARCODE: 'Código de barras',
  MANUAL: 'Ajuste manual',
  SHOPPING: 'Lista de compras',
  AGENT: 'Agente IA'
};

function formatQty(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Merida'
  }).format(new Date(iso));
}

export function ProductDetailSheet({
  product,
  onClose,
  onEdit,
  onMutated
}: ProductDetailSheetProps) {
  const [liveProduct, setLiveProduct] = useState<Product | null>(product);
  const [tab, setTab] = useState<'summary' | 'logs'>('summary');
  const [logs, setLogs] = useState<InventoryLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLiveProduct(product);
    if (product) {
      setTab('summary');
      setNote('');
      setLoadingLogs(true);
      inventoryApi
        .logs(product.id)
        .then(setLogs)
        .catch(() => setLogs([]))
        .finally(() => setLoadingLogs(false));
    }
  }, [product?.id]);

  const handleAdjust = async (delta: number) => {
    if (!liveProduct) return;
    setBusy(true);
    try {
      const res = await inventoryApi.adjust(liveProduct.id, {
        delta,
        source: 'MANUAL',
        note: note.trim() || undefined
      });
      setLiveProduct(res.product);
      setLogs((prev) => [res.log, ...prev]);
      setNote('');
      toast.success(
        res.addedToShoppingList
          ? `Stock: ${formatQty(res.product.quantity)} ${res.product.unit} · Agregado a Lista de Compras`
          : `Stock actualizado: ${formatQty(res.product.quantity)} ${res.product.unit}`
      );
      onMutated(res.product);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo ajustar el stock.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddToShopping = async () => {
    if (!liveProduct) return;
    setBusy(true);
    try {
      await shoppingApi.create({
        productId: liveProduct.id,
        name: liveProduct.name,
        quantity: 1,
        unit: liveProduct.unit,
        category: liveProduct.category,
        source: 'MANUAL'
      });
      toast.success(`"${liveProduct.name}" agregado a Lista de Compras`);
      onMutated();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo agregar a la lista.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!liveProduct) return;
    setBusy(true);
    try {
      await inventoryApi.delete(liveProduct.id);
      toast.success(`"${liveProduct.name}" eliminado del inventario`);
      onClose();
      onMutated();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo eliminar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ResponsiveSheet
      open={Boolean(liveProduct)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="lg"
      title={liveProduct?.name ?? 'Producto'}
      description={
        liveProduct
          ? `${LOCATION_LABELS[liveProduct.location]} · ${CATEGORY_LABELS[liveProduct.category]}`
          : undefined
      }
    >
      {liveProduct && (
        <div className="space-y-5">
          <SegmentedTabs
            value={tab}
            onValueChange={setTab}
            layoutId="product-detail-tabs"
            options={[
              {
                value: 'summary',
                label: 'Existencias',
                icon: <Package className="w-4 h-4" />
              },
              {
                value: 'logs',
                label: 'Historial',
                count: logs.length,
                icon: <History className="w-4 h-4" />
              }
            ]}
          />

          {tab === 'summary' ? (
            <div className="space-y-5">
              {/* Stock Spotlight & Quick Steppers */}
              <div className="p-4 sm:p-5 rounded-2xl bg-subtle/70 border border-line space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[12px] font-medium text-ink-muted">En existencia</div>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-[34px] font-bold tracking-[-0.03em] text-ink tabular-nums">
                        {formatQty(liveProduct.quantity)}
                      </span>
                      <span className="text-[15px] font-medium text-ink-muted">
                        {liveProduct.unit}
                      </span>
                    </div>
                  </div>

                  <div className="text-right text-[12.5px] text-ink-muted space-y-1 tabular-nums">
                    <div>Mínimo: {formatQty(liveProduct.minStock)} {liveProduct.unit}</div>
                    {liveProduct.expiryDate && (
                      <div className="inline-flex items-center gap-1 text-ink">
                        <Calendar className="w-3.5 h-3.5 text-ink-subtle" />
                        Caduca: {liveProduct.expiryDate}
                      </div>
                    )}
                    {liveProduct.barcode && (
                      <div className="inline-flex items-center gap-1 text-ink-subtle">
                        <Barcode className="w-3.5 h-3.5" />
                        {liveProduct.barcode}
                      </div>
                    )}
                  </div>
                </div>

                <input
                  type="text"
                  maxLength={280}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Nota opcional para el movimiento (ej. Cena, compra semanal)"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-line-strong bg-surface text-[16px] sm:text-[13.5px] text-ink placeholder:text-ink-subtle focus:border-ink"
                />

                <div className="grid grid-cols-4 gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={busy || liveProduct.quantity <= 0}
                    onClick={() => handleAdjust(-2)}
                  >
                    -2
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={busy || liveProduct.quantity <= 0}
                    onClick={() => handleAdjust(-1)}
                  >
                    <Minus className="w-4 h-4" />1
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    disabled={busy}
                    onClick={() => handleAdjust(1)}
                  >
                    <Plus className="w-4 h-4" />1
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    disabled={busy}
                    onClick={() => handleAdjust(2)}
                  >
                    +2
                  </Button>
                </div>
              </div>

              {liveProduct.notes && (
                <div className="p-3.5 rounded-xl bg-subtle/50 border border-line text-[13.5px] text-ink-muted">
                  {liveProduct.notes}
                </div>
              )}

              {/* Action Row */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={busy}
                  onClick={handleAddToShopping}
                  className="flex-1 min-w-[180px]"
                >
                  <ShoppingCart className="w-4 h-4" />
                  <span>Enviar a Lista de Compras</span>
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  disabled={busy}
                  onClick={() => {
                    const target = liveProduct;
                    onClose();
                    onEdit(target);
                  }}
                  aria-label="Editar producto"
                >
                  <Edit3 className="w-4 h-4" />
                </Button>

                <Button
                  type="button"
                  variant="danger"
                  size="icon"
                  disabled={busy}
                  onClick={handleDelete}
                  aria-label="Eliminar producto"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {loadingLogs ? (
                <div className="h-24 rounded-xl bg-subtle animate-pulse" />
              ) : logs.length === 0 ? (
                <p className="text-[13.5px] text-ink-muted text-center py-6">
                  Sin movimientos registrados todavía.
                </p>
              ) : (
                logs.map((entry) => {
                  const positive = entry.delta >= 0;
                  return (
                    <div
                      key={entry.id}
                      className="p-3.5 rounded-xl bg-subtle/60 border border-line flex items-start gap-3"
                    >
                      {entry.actor ? (
                        <Avatar
                          initials={entry.actor.avatarInitials}
                          color={entry.actor.avatarColor}
                          size="xs"
                          className="mt-0.5 shrink-0"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-surface border border-line flex items-center justify-center shrink-0 mt-0.5">
                          <Clock className="w-3.5 h-3.5 text-ink-muted" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold text-ink">
                            {SOURCE_LABELS[entry.source] ?? entry.source}
                          </span>
                          <span
                            className={`text-[13px] font-bold tabular-nums ${
                              positive ? 'text-ok' : 'text-danger'
                            }`}
                          >
                            {positive ? `+${formatQty(entry.delta)}` : formatQty(entry.delta)}{' '}
                            {liveProduct.unit}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[12px] text-ink-muted mt-0.5">
                          <span className="truncate">
                            {entry.actor ? `${entry.actor.name} · ` : ''}
                            {entry.note || `Quedaron ${formatQty(entry.quantityAfter)} ${liveProduct.unit}`}
                          </span>
                          <span className="text-[11px] text-ink-subtle tabular-nums shrink-0">
                            {formatDateTime(entry.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}
    </ResponsiveSheet>
  );
}
