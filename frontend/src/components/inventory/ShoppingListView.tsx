import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CloudOff,
  Plus,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '../../api/client';
import {
  CATEGORY_LABELS,
  ProductCategory,
  ProductUnit,
  shoppingApi,
  ShoppingItem,
  UNITS
} from '../../api/inventory';
import {
  enqueueShoppingOp,
  listQueuedOps,
  loadShoppingSnapshot,
  saveShoppingSnapshot,
  syncQueuedShoppingOps
} from '../../utils/offlineShoppingDb';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';
import { Switch } from '../ui/Switch';

interface ShoppingListViewProps {
  onInventoryUpdated: () => void;
}

const CATEGORY_ORDER: ProductCategory[] = [
  'DESPENSA',
  'LIMPIEZA',
  'HIGIENE',
  'CASA',
  'OTROS'
];

function formatQty(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

export function ShoppingListView({ onInventoryUpdated }: ShoppingListViewProps) {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [queuedCount, setQueuedCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  // Quick Add form
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState<ProductUnit>('pzas');
  const [category, setCategory] = useState<ProductCategory>('DESPENSA');
  const [adding, setAdding] = useState(false);

  // Checkout sheet
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [addToInventory, setAddToInventory] = useState(true);
  const [checkingOut, setCheckingOut] = useState(false);

  const syncAndFetch = useCallback(async (showSyncToast = false) => {
    setSyncing(true);
    try {
      const { synced, remaining } = await syncQueuedShoppingOps();
      setQueuedCount(remaining);
      if (synced > 0 && showSyncToast) {
        toast.success(`${synced} cambio${synced > 1 ? 's' : ''} offline sincronizado${synced > 1 ? 's' : ''}`);
      }

      const fresh = await shoppingApi.list();
      setItems(fresh);
      setIsOffline(false);
      await saveShoppingSnapshot(fresh);
    } catch (err) {
      if (err instanceof ApiError && err.isServerUnavailable) {
        setIsOffline(true);
      }
      const snap = await loadShoppingSnapshot();
      setItems(snap.items);
      const pending = await listQueuedOps();
      setQueuedCount(pending.length);
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    // Hydrate instantly from IndexedDB first for zero-wait offline UX
    loadShoppingSnapshot().then((snap) => {
      if (snap.items.length > 0) {
        setItems(snap.items);
        setLoading(false);
      }
    });
    listQueuedOps().then((ops) => setQueuedCount(ops.length));
    syncAndFetch(false);

    const onOnline = () => {
      setIsOffline(false);
      syncAndFetch(true);
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [syncAndFetch]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    const qty = Math.max(0.01, Number(quantity) || 1);

    setAdding(true);
    try {
      if (!isOffline) {
        const created = await shoppingApi.create({
          name: cleanName,
          quantity: qty,
          unit,
          category,
          source: 'MANUAL'
        });
        const nextList = [
          created,
          ...items.filter((i) => i.id !== created.id)
        ];
        setItems(nextList);
        await saveShoppingSnapshot(nextList);
        onInventoryUpdated();
      } else {
        throw new ApiError(0, 'SERVER_UNAVAILABLE', 'Sin conexión', undefined, true);
      }
      setName('');
      setQuantity('1');
    } catch (err) {
      if (err instanceof ApiError && err.isServerUnavailable) {
        setIsOffline(true);
        const tempId = -Date.now();
        const localItem: ShoppingItem = {
          id: tempId,
          productId: null,
          name: cleanName,
          quantity: qty,
          unit,
          category,
          source: 'MANUAL',
          checked: false,
          addedBy: null,
          checkedBy: null,
          checkedAt: null,
          createdAt: new Date().toISOString(),
          pendingOffline: true
        };
        const nextList = [localItem, ...items];
        setItems(nextList);
        await saveShoppingSnapshot(nextList);
        await enqueueShoppingOp({
          type: 'CREATE',
          tempId,
          payload: { name: cleanName, quantity: qty, unit, category },
          createdAt: Date.now()
        });
        setQueuedCount((c) => c + 1);
        setName('');
        setQuantity('1');
        toast.info('Guardado offline · se sincronizará al volver la señal');
      } else {
        toast.error(err instanceof ApiError ? err.message : 'No se pudo agregar.');
      }
    } finally {
      setAdding(false);
    }
  };

  const handleToggle = async (item: ShoppingItem) => {
    const nextChecked = !item.checked;
    const optimistic = items.map((it) =>
      it.id === item.id ? { ...it, checked: nextChecked } : it
    );
    setItems(optimistic);
    await saveShoppingSnapshot(optimistic);

    try {
      if (isOffline || item.id < 0) {
        throw new ApiError(0, 'SERVER_UNAVAILABLE', 'Offline', undefined, true);
      }
      const updated = await shoppingApi.toggle(item.id, nextChecked);
      const syncedList = optimistic.map((it) => (it.id === item.id ? updated : it));
      setItems(syncedList);
      await saveShoppingSnapshot(syncedList);
      onInventoryUpdated();
    } catch (err) {
      if (err instanceof ApiError && err.isServerUnavailable) {
        setIsOffline(true);
        await enqueueShoppingOp({
          type: 'TOGGLE',
          itemId: item.id,
          checked: nextChecked,
          createdAt: Date.now()
        });
        setQueuedCount((c) => c + 1);
      } else {
        // Roll back on real server validation error
        setItems(items);
        await saveShoppingSnapshot(items);
        toast.error(err instanceof ApiError ? err.message : 'No se pudo actualizar.');
      }
    }
  };

  const handleDelete = async (item: ShoppingItem) => {
    const remaining = items.filter((it) => it.id !== item.id);
    setItems(remaining);
    await saveShoppingSnapshot(remaining);

    try {
      if (isOffline || item.id < 0) {
        throw new ApiError(0, 'SERVER_UNAVAILABLE', 'Offline', undefined, true);
      }
      await shoppingApi.delete(item.id);
      onInventoryUpdated();
    } catch (err) {
      if (err instanceof ApiError && err.isServerUnavailable) {
        setIsOffline(true);
        await enqueueShoppingOp({
          type: 'DELETE',
          itemId: item.id,
          createdAt: Date.now()
        });
        setQueuedCount((c) => c + 1);
      } else {
        setItems(items);
        await saveShoppingSnapshot(items);
        toast.error(err instanceof ApiError ? err.message : 'No se pudo quitar el artículo.');
      }
    }
  };

  const handleCheckout = async () => {
    setCheckingOut(true);
    try {
      const res = await shoppingApi.checkoutChecked(addToInventory);
      toast.success(
        res.inventoryUpdatedCount > 0
          ? `${res.checkedOutCount} comprados · ${res.inventoryUpdatedCount} sumados al inventario`
          : `${res.checkedOutCount} artículo${res.checkedOutCount > 1 ? 's' : ''} limpiado${res.checkedOutCount > 1 ? 's' : ''}`
      );
      setCheckoutOpen(false);
      await syncAndFetch(false);
      onInventoryUpdated();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo finalizar la compra.');
    } finally {
      setCheckingOut(false);
    }
  };

  const uncheckedItems = useMemo(() => items.filter((i) => !i.checked), [items]);
  const checkedItems = useMemo(() => items.filter((i) => i.checked), [items]);
  const linkedCheckedCount = useMemo(
    () => checkedItems.filter((i) => i.productId != null).length,
    [checkedItems]
  );

  const groupedUnchecked = useMemo(() => {
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      label: CATEGORY_LABELS[cat],
      items: uncheckedItems.filter((i) => i.category === cat)
    })).filter((g) => g.items.length > 0);
  }, [uncheckedItems]);

  return (
    <div className="space-y-5">
      {/* Offline / Sync Status Banner */}
      {(isOffline || queuedCount > 0) && (
        <div className="surface-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-warn/35">
          <div className="flex items-center gap-2.5 text-[13px] font-medium text-warn">
            <CloudOff className="w-4 h-4 shrink-0" />
            <span>
              {isOffline
                ? 'Modo sin conexión activo · puedes tachar y agregar artículos en el pasillo del súper'
                : `${queuedCount} cambio${queuedCount > 1 ? 's' : ''} pendiente${queuedCount > 1 ? 's' : ''} de sincronizar`}
            </span>
          </div>

          {!isOffline && queuedCount > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={syncing}
              onClick={() => syncAndFetch(true)}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sincronizar</span>
            </Button>
          )}
        </div>
      )}

      {/* Quick Inline Add Bar */}
      <form
        onSubmit={handleAdd}
        className="surface-card rounded-2xl p-3.5 sm:p-4 grid grid-cols-12 gap-2.5 items-center"
      >
        <input
          type="text"
          required
          maxLength={180}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Agregar a la lista (ej. Tomate, Leche, Papel)..."
          className="col-span-12 md:col-span-5 min-h-[44px] px-3.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14px] text-ink placeholder:text-ink-subtle focus:border-ink"
        />

        <input
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0.01"
          aria-label="Cantidad"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          className="col-span-4 sm:col-span-3 md:col-span-2 min-h-[44px] px-3 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14px] text-ink tabular-nums focus:border-ink"
        />

        <select
          aria-label="Unidad"
          value={unit}
          onChange={(e) => setUnit(e.target.value as ProductUnit)}
          className="col-span-4 sm:col-span-3 md:col-span-2 min-h-[44px] px-2.5 rounded-xl border border-line-strong bg-subtle text-[14px] text-ink focus:border-ink"
        >
          {UNITS.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>

        <select
          aria-label="Categoría"
          value={category}
          onChange={(e) => setCategory(e.target.value as ProductCategory)}
          className="col-span-4 sm:col-span-3 md:col-span-2 min-h-[44px] px-2.5 rounded-xl border border-line-strong bg-subtle text-[14px] text-ink focus:border-ink"
        >
          {CATEGORY_ORDER.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>

        <Button
          type="submit"
          size="md"
          loading={adding}
          className="col-span-12 sm:col-span-3 md:col-span-1 w-full"
          aria-label="Agregar a lista de compras"
        >
          <Plus className="w-4 h-4" strokeWidth={2.4} />
          <span className="md:hidden">Agregar</span>
        </Button>
      </form>

      {/* Checkout Action Bar when checked items exist */}
      {checkedItems.length > 0 && (
        <div className="surface-card rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-[14px] font-semibold text-ink tabular-nums">
            {checkedItems.length} artículo{checkedItems.length > 1 ? 's' : ''} en el carrito
          </div>
          <Button
            type="button"
            size="md"
            disabled={isOffline}
            onClick={() => setCheckoutOpen(true)}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>
              {isOffline ? 'Conéctate para finalizar' : `Finalizar compra (${checkedItems.length})`}
            </span>
          </Button>
        </div>
      )}

      {/* Shopping Items Grouped by Category */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-16 rounded-2xl bg-subtle/60 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="surface-card rounded-2xl p-8 text-center space-y-2">
          <ShoppingBag className="w-7 h-7 mx-auto text-ink-subtle" />
          <div className="text-[15.5px] font-semibold text-ink">Lista de compras vacía</div>
          <p className="text-[13.5px] text-ink-muted max-w-md mx-auto">
            Los productos que bajen de su stock mínimo aparecerán aquí automáticamente, o agrega artículos arriba.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedUnchecked.map((group) => (
            <section key={group.category} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-[13px] font-semibold text-ink-muted">{group.label}</h3>
                <span className="text-[12px] text-ink-subtle tabular-nums">
                  {group.items.length}
                </span>
              </div>

              <div className="surface-card rounded-2xl divide-y divide-line overflow-hidden">
                {group.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 px-3.5 sm:px-4 py-2.5 min-h-[56px]"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggle(item)}
                      aria-label={`Marcar ${item.name} como comprado`}
                      className="pressable flex-1 flex items-center gap-3.5 text-left min-h-[44px] cursor-pointer"
                    >
                      <span className="w-6 h-6 rounded-lg border-2 border-line-strong flex items-center justify-center shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[15px] font-semibold text-ink leading-snug truncate">
                          {item.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-muted mt-0.5 tabular-nums">
                          <span>
                            {formatQty(item.quantity)} {item.unit}
                          </span>
                          {item.source === 'AUTO_LOW_STOCK' && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-subtle border border-line text-[10.5px] font-semibold text-ink-muted">
                              <Sparkles className="w-2.5 h-2.5 text-warn" />
                              Stock bajo
                            </span>
                          )}
                          {item.pendingOffline && (
                            <span className="text-[10.5px] font-semibold text-warn">
                              Pendiente sync
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      aria-label={`Quitar ${item.name}`}
                      className="pressable w-10 h-10 rounded-xl flex items-center justify-center text-ink-subtle hover:bg-danger-soft hover:text-danger shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ))}

          {/* Checked items section */}
          {checkedItems.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[13px] font-semibold text-ink-subtle px-1 tabular-nums">
                En el carrito ({checkedItems.length})
              </h3>
              <div className="surface-card rounded-2xl divide-y divide-line overflow-hidden opacity-75">
                {checkedItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 px-3.5 sm:px-4 py-2.5 min-h-[54px]"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggle(item)}
                      aria-label={`Desmarcar ${item.name}`}
                      className="pressable flex-1 flex items-center gap-3.5 text-left min-h-[44px] cursor-pointer"
                    >
                      <span className="w-6 h-6 rounded-lg bg-ok text-black flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4" strokeWidth={2.8} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[14.5px] font-medium text-ink-muted line-through truncate">
                          {item.name}
                        </div>
                        <div className="text-[12px] text-ink-subtle tabular-nums">
                          {formatQty(item.quantity)} {item.unit}
                          {item.checkedBy ? ` · ${item.checkedBy.name}` : ''}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      aria-label={`Eliminar ${item.name}`}
                      className="pressable w-10 h-10 rounded-xl flex items-center justify-center text-ink-subtle hover:bg-danger-soft hover:text-danger shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Checkout Confirmation Sheet */}
      <ResponsiveSheet
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        size="md"
        title="Finalizar compra"
        description={`Se limpiarán ${checkedItems.length} artículos marcados de la lista.`}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-subtle border border-line">
            <div>
              <div className="text-[14px] font-semibold text-ink">
                Sumar al inventario automáticamente
              </div>
              <div className="text-[12px] text-ink-muted">
                {linkedCheckedCount > 0
                  ? `${linkedCheckedCount} artículo${linkedCheckedCount > 1 ? 's están vinculados' : ' está vinculado'} a tu inventario`
                  : 'Ningún artículo marcado está vinculado a un producto del inventario'}
              </div>
            </div>
            <Switch
              checked={addToInventory}
              onCheckedChange={setAddToInventory}
              aria-label="Sumar al inventario"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setCheckoutOpen(false)}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="lg"
              loading={checkingOut}
              onClick={handleCheckout}
              className="w-full sm:w-auto"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Confirmar y limpiar</span>
            </Button>
          </div>
        </div>
      </ResponsiveSheet>
    </div>
  );
}
