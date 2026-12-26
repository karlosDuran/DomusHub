import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  Package,
  Plus,
  ScanBarcode,
  Search,
  ShoppingCart
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../api/client';
import {
  inventoryApi,
  InventorySummary,
  LOCATION_LABELS,
  Product,
  ProductLocation
} from '../api/inventory';
import { BarcodeScannerSheet } from '../components/inventory/BarcodeScannerSheet';
import { ProductCard } from '../components/inventory/ProductCard';
import { ProductDetailSheet } from '../components/inventory/ProductDetailSheet';
import { ProductFormSheet } from '../components/inventory/ProductFormSheet';
import { Button } from '../components/ui/Button';
import { SegmentedTabs } from '../components/ui/SegmentedTabs';

type InventoryTab = 'stock' | 'shopping';

const LOCATIONS: Array<{ value: ProductLocation | ''; label: string }> = [
  { value: '', label: 'Todos' },
  { value: 'REFRI', label: LOCATION_LABELS.REFRI },
  { value: 'ALACENA', label: LOCATION_LABELS.ALACENA },
  { value: 'BODEGA', label: LOCATION_LABELS.BODEGA },
  { value: 'COCINA', label: LOCATION_LABELS.COCINA },
  { value: 'BANO', label: LOCATION_LABELS.BANO },
  { value: 'OTRA', label: LOCATION_LABELS.OTRA }
];

export function InventoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTab] = useState<InventoryTab>(() =>
    searchParams.get('tab') === 'shopping' ? 'shopping' : 'stock'
  );
  const [products, setProducts] = useState<Product[]>([]);
  const [summary, setSummary] = useState<InventorySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [location, setLocation] = useState<ProductLocation | ''>('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [expiringOnly, setExpiringOnly] = useState(false);

  // Modals / Sheets
  const [scannerOpen, setScannerOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prefillBarcode, setPrefillBarcode] = useState<string | null>(null);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);

  // Handle deep links ?scan=1 or ?tab=shopping
  useEffect(() => {
    const scanParam = searchParams.get('scan');
    const tabParam = searchParams.get('tab');
    let mutated = false;
    if (scanParam === '1') {
      setTab('stock');
      setScannerOpen(true);
      searchParams.delete('scan');
      mutated = true;
    }
    if (tabParam === 'shopping') {
      setTab('shopping');
      searchParams.delete('tab');
      mutated = true;
    }
    if (mutated) {
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadInventory = useCallback(async () => {
    try {
      const [list, sum] = await Promise.all([
        inventoryApi.list({
          search,
          location,
          lowStockOnly,
          expiringWithinDays: expiringOnly ? 7 : undefined
        }),
        inventoryApi.summary()
      ]);
      setProducts(list);
      setSummary(sum);
    } catch (err) {
      // If user is offline and on shopping tab, ShoppingListView handles IndexedDB cleanly
      if (tab === 'stock') {
        toast.error(err instanceof ApiError ? err.message : 'No se pudo cargar el inventario.');
      }
    } finally {
      setLoading(false);
    }
  }, [search, location, lowStockOnly, expiringOnly, tab]);

  useEffect(() => {
    const id = setTimeout(() => {
      loadInventory();
    }, search ? 200 : 0);
    return () => clearTimeout(id);
  }, [loadInventory, search]);

  const handleQuickAdjust = async (product: Product, delta: number) => {
    setBusyId(product.id);
    try {
      const res = await inventoryApi.adjust(product.id, { delta, source: 'MANUAL' });
      toast.success(
        res.addedToShoppingList
          ? `${res.product.name}: stock bajo · agregado a Lista de Compras`
          : `${res.product.name}: ${res.product.quantity} ${res.product.unit}`
      );
      await loadInventory();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo ajustar.');
    } finally {
      setBusyId(null);
    }
  };

  const expiringTotal = (summary?.expiredCount ?? 0) + (summary?.expiringWithin7DaysCount ?? 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[32px] font-bold tracking-[-0.03em] text-ink leading-tight">
            Inventario y Compras
          </h1>
          <p className="text-[14px] text-ink-muted mt-0.5 tabular-nums">
            {summary
              ? `${summary.totalProducts} productos · ${summary.shoppingPendingCount} en lista de compras`
              : 'Control de despensa, código de barras y lista offline'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => setScannerOpen(true)}
          >
            <ScanBarcode className="w-4 h-4" />
            <span>Código de barras</span>
          </Button>

          {tab === 'stock' && (
            <Button
              type="button"
              size="md"
              onClick={() => {
                setEditingProduct(null);
                setPrefillBarcode(null);
                setFormOpen(true);
              }}
            >
              <Plus className="w-4 h-4" strokeWidth={2.4} />
              <span>Nuevo</span>
            </Button>
          )}
        </div>
      </div>

      {/* Main Sub-Tabs: Inventario vs Lista de Compras */}
      <SegmentedTabs
        value={tab}
        onValueChange={setTab}
        layoutId="inventory-main-tabs"
        className="sm:max-w-md"
        options={[
          {
            value: 'stock',
            label: 'Inventario',
            count: summary?.totalProducts,
            icon: <Package className="w-4 h-4" />
          },
          {
            value: 'shopping',
            label: 'Lista de Compras',
            count: summary?.shoppingPendingCount,
            icon: <ShoppingCart className="w-4 h-4" />
          }
        ]}
      />

      {tab === 'stock' ? (
        <div className="space-y-4">
          {/* Search + Quick Alert Toggles */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar producto o código de barras..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-line-strong bg-surface text-[16px] sm:text-[14px] text-ink placeholder:text-ink-subtle focus:border-ink"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setExpiringOnly((v) => !v)}
                className={`pressable min-h-[44px] px-3.5 rounded-xl border text-[13px] font-semibold inline-flex items-center gap-2 shrink-0 cursor-pointer tabular-nums ${
                  expiringOnly
                    ? 'bg-warn-soft border-warn text-warn'
                    : 'bg-surface border-line text-ink-muted hover:text-ink hover:border-line-strong'
                }`}
              >
                <Calendar className="w-4 h-4" />
                <span>Por caducar ({expiringTotal})</span>
              </button>

              <button
                type="button"
                onClick={() => setLowStockOnly((v) => !v)}
                className={`pressable min-h-[44px] px-3.5 rounded-xl border text-[13px] font-semibold inline-flex items-center gap-2 shrink-0 cursor-pointer tabular-nums ${
                  lowStockOnly
                    ? 'bg-accent text-accent-fg border-accent'
                    : 'bg-surface border-line text-ink-muted hover:text-ink hover:border-line-strong'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
                <span>Stock bajo ({summary?.lowStockCount ?? 0})</span>
              </button>
            </div>
          </div>

          {/* Location Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {LOCATIONS.map(({ value, label }) => {
              const active = location === value;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setLocation(value)}
                  className={`pressable min-h-[38px] px-3.5 rounded-full text-[13px] font-semibold border shrink-0 cursor-pointer ${
                    active
                      ? 'bg-accent text-accent-fg border-accent'
                      : 'bg-surface border-line text-ink-muted hover:text-ink hover:border-line-strong'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Product Grid */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-36 rounded-2xl bg-subtle/60 animate-pulse" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center space-y-3">
              <Package className="w-7 h-7 mx-auto text-ink-subtle" />
              <div className="text-[15.5px] font-semibold text-ink">
                {search || location || lowStockOnly || expiringOnly
                  ? 'No hay productos con esos filtros'
                  : 'Tu inventario está vacío'}
              </div>
              <p className="text-[13.5px] text-ink-muted max-w-md mx-auto">
                Escanea el código de barras de un producto o agrégalo manualmente para llevar el control de refri, alacena y bodega.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <Button type="button" variant="secondary" onClick={() => setScannerOpen(true)}>
                  <ScanBarcode className="w-4 h-4" />
                  <span>Escanear código</span>
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setPrefillBarcode(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus className="w-4 h-4" />
                  <span>Agregar producto</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {products.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  busy={busyId === p.id}
                  onQuickAdjust={handleQuickAdjust}
                  onOpenDetail={setDetailProduct}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="surface-card rounded-2xl p-6 text-center text-[14px] text-ink-muted">
          Cargando Lista de Compras offline...
        </div>
      )}

      {/* Sheets */}
      <BarcodeScannerSheet
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onCreateWithBarcode={(code) => {
          setEditingProduct(null);
          setPrefillBarcode(code);
          setFormOpen(true);
        }}
        onProductAdjusted={loadInventory}
      />

      <ProductFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        editingProduct={editingProduct}
        initialBarcode={prefillBarcode}
        onSaved={() => loadInventory()}
      />

      <ProductDetailSheet
        product={detailProduct}
        onClose={() => setDetailProduct(null)}
        onEdit={(p) => {
          setEditingProduct(p);
          setPrefillBarcode(null);
          setFormOpen(true);
        }}
        onMutated={() => loadInventory()}
      />
    </div>
  );
}
