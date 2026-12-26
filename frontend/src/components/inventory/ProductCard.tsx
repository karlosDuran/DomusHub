import { AlertTriangle, Barcode, Calendar, Minus, Plus } from 'lucide-react';
import {
  CATEGORY_LABELS,
  LOCATION_LABELS,
  Product
} from '../../api/inventory';

interface ProductCardProps {
  product: Product;
  busy?: boolean;
  onQuickAdjust: (product: Product, delta: number) => void;
  onOpenDetail: (product: Product) => void;
}

function formatQty(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

function expiryBadge(p: Product): { label: string; className: string } | null {
  if (p.expiryStatus === 'NONE' || p.daysUntilExpiry == null) return null;
  if (p.expiryStatus === 'EXPIRED') {
    const abs = Math.abs(p.daysUntilExpiry);
    return {
      label: abs === 1 ? 'Venció ayer' : `Vencido (${abs}d)`,
      className: 'bg-danger-soft text-danger border-danger/25'
    };
  }
  if (p.expiryStatus === 'EXPIRING_SOON') {
    const label =
      p.daysUntilExpiry === 0
        ? 'Caduca hoy'
        : p.daysUntilExpiry === 1
          ? 'Caduca mañana'
          : `Caduca en ${p.daysUntilExpiry}d`;
    return {
      label,
      className: 'bg-warn-soft text-warn border-warn/25'
    };
  }
  return null;
}

export function ProductCard({
  product,
  busy = false,
  onQuickAdjust,
  onOpenDetail
}: ProductCardProps) {
  const exp = expiryBadge(product);

  return (
    <article className="surface-card-interactive rounded-2xl p-4 flex flex-col justify-between gap-3.5 relative overflow-hidden">
      {/* Subtle left indicator for expired / expiring / low stock */}
      {(product.expiryStatus === 'EXPIRED' ||
        product.expiryStatus === 'EXPIRING_SOON' ||
        product.lowStock) && (
        <span
          aria-hidden="true"
          className={`absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full ${
            product.expiryStatus === 'EXPIRED'
              ? 'bg-sig-scarlet'
              : product.expiryStatus === 'EXPIRING_SOON'
                ? 'bg-sig-amber'
                : 'bg-sig-cobalt'
          }`}
        />
      )}

      <button
        type="button"
        onClick={() => onOpenDetail(product)}
        className="text-left space-y-2 pl-1.5 cursor-pointer focus:outline-none"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-ink leading-snug tracking-[-0.01em] truncate">
              {product.name}
            </h3>
            <div className="text-[12px] text-ink-muted mt-0.5 flex items-center gap-1.5">
              <span>{LOCATION_LABELS[product.location]}</span>
              <span className="text-ink-subtle">·</span>
              <span>{CATEGORY_LABELS[product.category]}</span>
            </div>
          </div>

          {product.barcode && (
            <span
              title={`Código: ${product.barcode}`}
              className="w-7 h-7 rounded-lg bg-subtle border border-line flex items-center justify-center text-ink-subtle shrink-0"
            >
              <Barcode className="w-3.5 h-3.5" />
            </span>
          )}
        </div>

        {/* Status pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {exp && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border tabular-nums ${exp.className}`}
            >
              <Calendar className="w-3 h-3" />
              {exp.label}
            </span>
          )}

          {product.lowStock && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-accent-soft text-ink border border-line-strong tabular-nums">
              <AlertTriangle className="w-3 h-3 text-warn" />
              Stock bajo (mín. {formatQty(product.minStock)})
            </span>
          )}
        </div>
      </button>

      {/* Quantity stepper footer */}
      <div className="pl-1.5 pt-2.5 border-t border-line flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          className="text-left cursor-pointer"
        >
          <span className="text-[22px] font-bold tracking-[-0.02em] text-ink tabular-nums">
            {formatQty(product.quantity)}
          </span>
          <span className="text-[13px] font-medium text-ink-muted ml-1.5">{product.unit}</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={busy || product.quantity <= 0}
            onClick={() => onQuickAdjust(product, -1)}
            aria-label={`Descontar 1 de ${product.name}`}
            className="pressable w-11 h-11 rounded-xl bg-subtle border border-line hover:border-line-strong text-ink flex items-center justify-center disabled:opacity-35 cursor-pointer"
          >
            <Minus className="w-4 h-4" strokeWidth={2.2} />
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onQuickAdjust(product, 1)}
            aria-label={`Sumar 1 a ${product.name}`}
            className="pressable w-11 h-11 rounded-xl bg-accent text-accent-fg hover:bg-accent-hover flex items-center justify-center disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={2.2} />
          </button>
        </div>
      </div>
    </article>
  );
}
