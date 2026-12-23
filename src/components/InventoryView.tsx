import React, { useMemo, useState } from 'react';
import { Minus, Pencil, Plus, Search, Share2, Trash2, X } from 'lucide-react';
import type { CurrencyCode, Product } from '../types/pos';
import { formatCurrency } from '../utils/posMath';

interface InventoryViewProps {
  currency: CurrencyCode;
  products: Product[];
  canEdit: boolean;
  onSaveProduct: (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => void;
  onAdjustStock: (productId: string, delta: number) => void;
  onDeleteProduct: (productId: string) => void;
  onOpenShareCatalog?: () => void;
}

const emptyForm = {
  name: '',
  sku: '',
  category: 'General',
  cost: '0',
  price: '0',
  stock: '0',
  minStock: '5',
};

export const InventoryView: React.FC<InventoryViewProps> = ({
  currency,
  products,
  canEdit,
  onSaveProduct,
  onAdjustStock,
  onDeleteProduct,
  onOpenShareCatalog,
}) => {
  const [search, setSearch] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchLow = !onlyLowStock || p.stock <= p.minStock;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchLow && matchQ;
    });
  }, [products, search, onlyLowStock]);

  const inventoryValue = useMemo(
    () => products.reduce((sum, p) => sum + p.cost * p.stock, 0),
    [products]
  );
  const lowCount = useMemo(
    () => products.filter((p) => p.stock <= p.minStock).length,
    [products]
  );

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      sku: p.sku,
      category: p.category,
      cost: String(p.cost),
      price: String(p.price),
      stock: String(p.stock),
      minStock: String(p.minStock),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (form.name.trim().length < 2) {
      setFormError('El nombre del producto debe tener al menos 2 caracteres.');
      return;
    }
    const price = Number(form.price);
    const cost = Number(form.cost);
    const stock = Number(form.stock);
    const minStock = Number(form.minStock);
    if (!Number.isFinite(price) || price <= 0) {
      setFormError('El precio de venta debe ser mayor a cero.');
      return;
    }
    const existing = editingId ? products.find((p) => p.id === editingId) : undefined;
    onSaveProduct(
      {
        name: form.name.trim(),
        sku: form.sku.trim().toUpperCase() || `SKU-${Math.floor(Math.random() * 900 + 100)}`,
        category: form.category.trim() || 'General',
        cost: Math.max(0, Number.isFinite(cost) ? cost : 0),
        price,
        stock: Math.max(0, Math.floor(Number.isFinite(stock) ? stock : 0)),
        minStock: Math.max(0, Math.floor(Number.isFinite(minStock) ? minStock : 0)),
        imageUrl: existing?.imageUrl,
        active: true,
      },
      editingId ?? undefined
    );
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Productos registrados</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#111827]">
            {products.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Valor en inventario (costo)</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#111827]">
            {formatCurrency(inventoryValue, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Por reabastecer</p>
          <p className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${lowCount > 0 ? 'text-[#B45309]' : 'text-[#15803D]'}`}>
            {lowCount} {lowCount === 1 ? 'artículo' : 'artículos'}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#98A2B3]" />
            <label htmlFor="inv-search" className="sr-only">Buscar en inventario</label>
            <input
              id="inv-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto, SKU o categoría..."
              className="w-full rounded-lg border border-[#D0D5DD] bg-white pl-9 pr-3.5 py-2 text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#344054] cursor-pointer">
            <input
              type="checkbox"
              checked={onlyLowStock}
              onChange={(e) => setOnlyLowStock(e.target.checked)}
              className="h-4 w-4 rounded border-[#D0D5DD] accent-[#0F766E]"
            />
            Solo stock bajo
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenShareCatalog && (
            <button
              type="button"
              onClick={onOpenShareCatalog}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3.5 py-2 text-sm font-semibold text-[#344054] hover:bg-[#F9FAFB] whitespace-nowrap shrink-0"
            >
              <Share2 className="h-4 w-4 text-[#0F766E]" />
              Compartir catálogo
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D645E] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Nuevo producto
            </button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F9FAFB] text-xs font-medium text-[#667085]">
                <th className="px-4 py-3">Producto</th>
                <th className="px-4 py-3">Categoría</th>
                <th className="px-4 py-3 text-right">Costo</th>
                <th className="px-4 py-3 text-right">Precio</th>
                <th className="px-4 py-3 text-center">Existencia</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#667085]">
                    No hay productos que coincidan con tu búsqueda.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const low = p.stock <= p.minStock;
                  return (
                    <tr key={p.id} className="hover:bg-[#F9FAFB] transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#111827]">{p.name}</p>
                        <p className="text-xs font-mono text-[#667085]">{p.sku}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#475467]">{p.category}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#475467]">
                        {formatCurrency(p.cost, currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-semibold tabular-nums text-[#111827]">
                        {formatCurrency(p.price, currency)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-2">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onAdjustStock(p.id, -1)}
                              aria-label={`Restar stock a ${p.name}`}
                              className="rounded border border-[#D0D5DD] p-1 text-[#475467] hover:bg-[#F2F4F7]"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                          )}
                          <span
                            className={`min-w-[54px] text-center font-mono text-xs font-semibold tabular-nums ${
                              p.stock === 0
                                ? 'text-[#B91C1C]'
                                : low
                                ? 'text-[#B45309]'
                                : 'text-[#111827]'
                            }`}
                          >
                            {p.stock} {low ? 'bajo' : ''}
                          </span>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onAdjustStock(p.id, 1)}
                              aria-label={`Sumar stock a ${p.name}`}
                              className="rounded border border-[#D0D5DD] p-1 text-[#475467] hover:bg-[#F2F4F7]"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canEdit ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              aria-label={`Editar ${p.name}`}
                              className="rounded-lg p-1.5 text-[#475467] hover:bg-[#F2F4F7] hover:text-[#111827]"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteProduct(p.id)}
                              aria-label={`Eliminar ${p.name}`}
                              className="rounded-lg p-1.5 text-[#475467] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#98A2B3]">Solo lectura</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="prod-modal-title"
            className="w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
              <h2 id="prod-modal-title" className="text-lg font-bold text-[#111827] font-display">
                {editingId ? 'Editar producto' : 'Nuevo producto'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar formulario de producto"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label htmlFor="prod-name" className="block text-xs font-medium text-[#344054]">
                  Nombre del producto
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-sku" className="block text-xs font-medium text-[#344054]">
                    SKU / Código
                  </label>
                  <input
                    id="prod-sku"
                    type="text"
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="CAF-301"
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm text-[#111827]"
                  />
                </div>
                <div>
                  <label htmlFor="prod-cat" className="block text-xs font-medium text-[#344054]">
                    Categoría
                  </label>
                  <input
                    id="prod-cat"
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-cost" className="block text-xs font-medium text-[#344054]">
                    Costo ({currency})
                  </label>
                  <input
                    id="prod-cost"
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.cost}
                    onChange={(e) => setForm({ ...form, cost: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm text-[#111827]"
                  />
                </div>
                <div>
                  <label htmlFor="prod-price" className="block text-xs font-medium text-[#344054]">
                    Precio venta ({currency})
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm text-[#111827]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-stock" className="block text-xs font-medium text-[#344054]">
                    Existencia actual
                  </label>
                  <input
                    id="prod-stock"
                    type="number"
                    min={0}
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm text-[#111827]"
                  />
                </div>
                <div>
                  <label htmlFor="prod-min" className="block text-xs font-medium text-[#344054]">
                    Alerta stock mínimo
                  </label>
                  <input
                    id="prod-min"
                    type="number"
                    min={0}
                    value={form.minStock}
                    onChange={(e) => setForm({ ...form, minStock: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm text-[#111827]"
                  />
                </div>
              </div>
              {formError && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {formError}
                </p>
              )}
              <div className="flex justify-end gap-3 border-t border-[#E4E7EC] pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#D0D5DD] px-4 py-2 text-sm font-semibold text-[#344054]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0D645E]"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
