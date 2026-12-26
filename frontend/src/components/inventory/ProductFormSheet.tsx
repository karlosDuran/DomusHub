import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ApiError } from '../../api/client';
import {
  CATEGORY_LABELS,
  inventoryApi,
  LOCATION_LABELS,
  Product,
  ProductCategory,
  ProductLocation,
  ProductUnit,
  UNITS
} from '../../api/inventory';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';

interface ProductFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingProduct?: Product | null;
  initialBarcode?: string | null;
  onSaved: (product: Product) => void;
}

const INPUT_CLASS =
  'w-full min-h-[46px] px-3.5 rounded-xl border border-line-strong bg-subtle text-[16px] sm:text-[14.5px] text-ink placeholder:text-ink-subtle focus:border-ink';

export function ProductFormSheet({
  open,
  onOpenChange,
  editingProduct,
  initialBarcode,
  onSaved
}: ProductFormSheetProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory>('DESPENSA');
  const [location, setLocation] = useState<ProductLocation>('ALACENA');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState<ProductUnit>('pzas');
  const [minStock, setMinStock] = useState('1');
  const [barcode, setBarcode] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [packMultiplier, setPackMultiplier] = useState('1');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingProduct) {
      setName(editingProduct.name);
      setCategory(editingProduct.category);
      setLocation(editingProduct.location);
      setQuantity(String(editingProduct.quantity));
      setUnit(editingProduct.unit);
      setMinStock(String(editingProduct.minStock));
      setBarcode(editingProduct.barcode || '');
      setExpiryDate(editingProduct.expiryDate || '');
      setPackMultiplier(String(editingProduct.defaultPackMultiplier || 1));
      setNotes(editingProduct.notes || '');
    } else {
      setName('');
      setCategory('DESPENSA');
      setLocation('ALACENA');
      setQuantity('1');
      setUnit('pzas');
      setMinStock('1');
      setBarcode(initialBarcode || '');
      setExpiryDate('');
      setPackMultiplier('1');
      setNotes('');
    }
  }, [open, editingProduct, initialBarcode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        category,
        location,
        quantity: Math.max(0, Number(quantity) || 0),
        unit,
        minStock: Math.max(0, Number(minStock) || 0),
        barcode: barcode.trim() || null,
        expiryDate: expiryDate || null,
        defaultPackMultiplier: Math.max(0.01, Number(packMultiplier) || 1),
        notes: notes.trim() || null
      };

      const saved = editingProduct
        ? await inventoryApi.update(editingProduct.id, payload)
        : await inventoryApi.create(payload);

      toast.success(editingProduct ? 'Producto actualizado' : `"${saved.name}" agregado al inventario`);
      onOpenChange(false);
      onSaved(saved);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar el producto.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={editingProduct ? 'Editar producto' : 'Nuevo producto'}
      description="Controla existencias, mínimo para lista de compras y fecha de caducidad."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="p-name" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
            Nombre del producto
          </label>
          <input
            id="p-name"
            type="text"
            required
            maxLength={180}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Leche Lala 1L, Jabón Roma, Huevos..."
            className={INPUT_CLASS}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="p-cat" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Categoría
            </label>
            <select
              id="p-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as ProductCategory)}
              className={INPUT_CLASS}
            >
              {(Object.keys(CATEGORY_LABELS) as ProductCategory[]).map((k) => (
                <option key={k} value={k}>
                  {CATEGORY_LABELS[k]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="p-loc" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Ubicación
            </label>
            <select
              id="p-loc"
              value={location}
              onChange={(e) => setLocation(e.target.value as ProductLocation)}
              className={INPUT_CLASS}
            >
              {(Object.keys(LOCATION_LABELS) as ProductLocation[]).map((k) => (
                <option key={k} value={k}>
                  {LOCATION_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label htmlFor="p-qty" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Cantidad
            </label>
            <input
              id="p-qty"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="p-unit" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Unidad
            </label>
            <select
              id="p-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value as ProductUnit)}
              className={INPUT_CLASS}
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="p-min" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Stock mín.
            </label>
            <input
              id="p-min"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              required
              value={minStock}
              onChange={(e) => setMinStock(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="p-expiry" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Caducidad (opcional)
            </label>
            <input
              id="p-expiry"
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="p-barcode" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Código de barras (opcional)
            </label>
            <input
              id="p-barcode"
              type="text"
              inputMode="numeric"
              maxLength={80}
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Ej. 7501055300075"
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="p-pack" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Piezas por paquete (default)
            </label>
            <input
              id="p-pack"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              value={packMultiplier}
              onChange={(e) => setPackMultiplier(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="p-notes" className="block text-[13px] font-semibold text-ink-muted mb-1.5">
              Notas (opcional)
            </label>
            <input
              id="p-notes"
              type="text"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Marca preferida, tienda..."
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => onOpenChange(false)}
            className="w-full sm:w-auto"
          >
            Cancelar
          </Button>
          <Button type="submit" size="lg" loading={saving} className="w-full sm:w-auto sm:min-w-[170px]">
            {editingProduct ? 'Guardar cambios' : 'Agregar producto'}
          </Button>
        </div>
      </form>
    </ResponsiveSheet>
  );
}
