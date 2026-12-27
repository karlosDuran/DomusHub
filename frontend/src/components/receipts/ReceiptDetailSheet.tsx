import { useState } from 'react';
import { Calendar, PackageCheck, Store, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../api/client';
import { ReceiptRecord, receiptsApi } from '../../api/receipts';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';

interface ReceiptDetailSheetProps {
  receipt: ReceiptRecord | null;
  onClose: () => void;
  onDeleted: () => void;
}

function formatMxn(v: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(v || 0);
}

export function ReceiptDetailSheet({ receipt, onClose, onDeleted }: ReceiptDetailSheetProps) {
  const [deleting, setDeleting] = useState(false);
  const [lightbox, setLightbox] = useState(false);

  const handleDelete = async () => {
    if (!receipt) return;
    setDeleting(true);
    try {
      await receiptsApi.delete(receipt.id);
      toast.success('Recibo eliminado');
      onClose();
      onDeleted();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo eliminar.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ResponsiveSheet
      open={Boolean(receipt)}
      onOpenChange={(open) => {
        if (!open) {
          setLightbox(false);
          onClose();
        }
      }}
      size="lg"
      title={receipt?.storeName ?? 'Detalle del recibo'}
      description={
        receipt
          ? `${receipt.category} · ${receipt.purchaseDate} · ${
              receipt.mode === 'INVENTORY_PURCHASE' ? 'Compra con inventario' : 'Gasto directo'
            }`
          : undefined
      }
    >
      {receipt && (
        <div className="space-y-5">
          {/* Top summary */}
          <div className="p-4 rounded-2xl bg-subtle/70 border border-line flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[12px] text-ink-muted">Monto total</div>
              <div className="text-[30px] font-bold tracking-[-0.03em] text-ink tabular-nums">
                {formatMxn(receipt.totalAmount)}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-muted">
                <span className="inline-flex items-center gap-1">
                  <Store className="w-3.5 h-3.5" />
                  {receipt.storeName}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="w-3.5 h-3.5" />
                  {receipt.purchaseDate}
                </span>
                {receipt.modelUsed && (
                  <>
                    <span>·</span>
                    <span>IA: {receipt.modelUsed}</span>
                  </>
                )}
              </div>
            </div>

            {receipt.paidBy && (
              <div className="flex items-center gap-2.5">
                <Avatar
                  initials={receipt.paidBy.avatarInitials}
                  color={receipt.paidBy.avatarColor}
                  size="md"
                  showDot
                />
                <div>
                  <div className="text-[11px] text-ink-subtle">Pagó</div>
                  <div className="text-[14px] font-semibold text-ink">{receipt.paidBy.name}</div>
                </div>
              </div>
            )}
          </div>

          {/* Receipt Photo */}
          {receipt.photoUrl && (
            <button
              type="button"
              onClick={() => setLightbox(true)}
              className="pressable w-full rounded-2xl overflow-hidden border border-line bg-subtle max-h-60 cursor-zoom-in"
            >
              <img
                src={receipt.photoUrl}
                alt="Foto original del recibo"
                className="w-full max-h-60 object-contain"
              />
            </button>
          )}

          {/* Line Items */}
          {receipt.items.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-[13px] font-semibold text-ink-muted">
                Artículos ({receipt.items.length})
              </h3>
              <div className="rounded-2xl border border-line divide-y divide-line overflow-hidden bg-surface">
                {receipt.items.map((it) => (
                  <div
                    key={it.id}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-ink truncate">
                        {it.normalizedName}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-muted tabular-nums mt-0.5">
                        <span>
                          {it.quantity}
                          {it.packMultiplier > 1 ? ` × ${it.packMultiplier}` : ''}
                        </span>
                        {it.addedToInventory && (
                          <span className="inline-flex items-center gap-1 text-ok font-medium">
                            <PackageCheck className="w-3.5 h-3.5" />
                            En inventario
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-[14px] font-semibold text-ink tabular-nums shrink-0">
                      {formatMxn(it.subtotal)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {receipt.notes && (
            <p className="text-[13.5px] text-ink-muted p-3.5 rounded-xl bg-subtle/50 border border-line">
              {receipt.notes}
            </p>
          )}

          <div className="flex justify-end pt-2 border-t border-line">
            <Button
              type="button"
              variant="danger"
              size="md"
              loading={deleting}
              onClick={handleDelete}
            >
              <Trash2 className="w-4 h-4" />
              <span>Eliminar recibo</span>
            </Button>
          </div>

          {lightbox && receipt.photoUrl && (
            <div
              role="dialog"
              aria-label="Foto ampliada del recibo"
              onClick={() => setLightbox(false)}
              className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 cursor-zoom-out"
            >
              <img
                src={receipt.photoUrl}
                alt="Recibo ampliado"
                className="max-w-full max-h-[88dvh] rounded-2xl object-contain border border-white/15"
              />
            </div>
          )}
        </div>
      )}
    </ResponsiveSheet>
  );
}
