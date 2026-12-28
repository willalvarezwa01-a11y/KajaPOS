import React, { useMemo, useRef, useState } from 'react';
import { ImagePlus, Layers, Minus, Pencil, Plus, Search, Share2, Star, Tag, Trash2, Truck, X } from 'lucide-react';
import type { CurrencyCode, Product, ProductKitItem, ProductTaxMode } from '../types/pos';
import {
  formatCurrency,
  formatKitSummary,
  formatProductTaxBadge,
  getEffectiveProductCost,
  getEffectiveProductStock,
  getEffectiveUnitPrice,
  getKitIndividualPriceSum,
  getOfferDiscountPercent,
  getProductImages,
  isProductOfferActive,
  MAX_PRODUCT_IMAGES,
  roundMoney,
} from '../utils/posMath';
import { compressImageToDataUrl } from '../utils/imageUtils';

interface InventoryViewProps {
  currency: CurrencyCode;
  products: Product[];
  defaultTaxRate?: number;
  canEdit: boolean;
  onSaveProduct: (product: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => void;
  onToggleOffer?: (productId: string) => void;
  onAdjustStock: (productId: string, delta: number) => void;
  onDeleteProduct: (productId: string) => void;
  onOpenShareCatalog?: () => void;
}

const emptyForm: {
  name: string;
  sku: string;
  category: string;
  description: string;
  cost: string;
  price: string;
  stock: string;
  minStock: string;
  images: string[];
  taxMode: ProductTaxMode;
  taxRate: string;
  offerEnabled: boolean;
  offerPrice: string;
  offerLabel: string;
  isKit: boolean;
  kitItems: ProductKitItem[];
  isBackorder: boolean;
  leadTime: string;
} = {
  name: '',
  sku: '',
  category: 'General',
  description: '',
  cost: '0',
  price: '0',
  stock: '0',
  minStock: '5',
  images: [],
  taxMode: 'excluded',
  taxRate: '',
  offerEnabled: false,
  offerPrice: '',
  offerLabel: '',
  isKit: false,
  kitItems: [],
  isBackorder: false,
  leadTime: '',
};

export const InventoryView: React.FC<InventoryViewProps> = ({
  currency,
  products,
  defaultTaxRate = 16,
  canEdit,
  onSaveProduct,
  onToggleOffer,
  onAdjustStock,
  onDeleteProduct,
  onOpenShareCatalog,
}) => {
  const [search, setSearch] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [urlDraft, setUrlDraft] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [imageLoading, setImageLoading] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [pickerProductId, setPickerProductId] = useState('');
  const [pickerQty, setPickerQty] = useState('1');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const componentCandidates = useMemo(
    () => products.filter((p) => !p.isKit && p.id !== editingId && p.active),
    [products, editingId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const effStock = getEffectiveProductStock(p, products);
      const matchLow = !onlyLowStock || (!p.isBackorder && effStock <= p.minStock);
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return matchLow && matchQ;
    });
  }, [products, search, onlyLowStock]);

  const inventoryValue = useMemo(
    () => products.reduce((sum, p) => (p.isKit || p.isBackorder ? sum : sum + p.cost * p.stock), 0),
    [products]
  );
  const lowCount = useMemo(
    () => products.filter((p) => !p.isBackorder && getEffectiveProductStock(p, products) <= p.minStock).length,
    [products]
  );

  const openCreate = (asKit = false) => {
    setEditingId(null);
    setForm({
      ...emptyForm,
      category: asKit ? 'Kits' : 'General',
      minStock: asKit ? '1' : '5',
      isKit: asKit,
      kitItems: [],
      images: [],
    });
    setUrlDraft('');
    setPickerProductId('');
    setPickerQty('1');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      sku: p.sku,
      category: p.category,
      description: p.description || '',
      cost: String(p.cost),
      price: String(p.price),
      stock: String(p.stock),
      minStock: String(p.minStock),
      images: getProductImages(p),
      taxMode: p.taxMode || 'excluded',
      taxRate: p.taxRate !== undefined ? String(p.taxRate) : '',
      offerEnabled: Boolean(p.offerEnabled),
      offerPrice: p.offerPrice !== undefined && p.offerPrice > 0 ? String(p.offerPrice) : '',
      offerLabel: p.offerLabel || '',
      isKit: Boolean(p.isKit),
      kitItems: p.kitItems ? p.kitItems.map((i) => ({ ...i })) : [],
      isBackorder: Boolean(p.isBackorder),
      leadTime: p.leadTime || '',
    });
    setUrlDraft('');
    setPickerProductId('');
    setPickerQty('1');
    setFormError(null);
    setModalOpen(true);
  };

  const addComponentToKit = () => {
    if (!pickerProductId) return;
    const prod = componentCandidates.find((p) => p.id === pickerProductId);
    if (!prod) return;
    const qty = Math.max(1, Math.floor(Number(pickerQty) || 1));
    setForm((prev) => {
      const existing = prev.kitItems.find((i) => i.productId === prod.id);
      if (existing) {
        return {
          ...prev,
          kitItems: prev.kitItems.map((i) =>
            i.productId === prod.id ? { ...i, quantity: i.quantity + qty, name: prod.name } : i
          ),
        };
      }
      if (prev.kitItems.length >= 30) return prev;
      return {
        ...prev,
        kitItems: [...prev.kitItems, { productId: prod.id, name: prod.name, quantity: qty }],
      };
    });
    setPickerProductId('');
    setPickerQty('1');
    setFormError(null);
  };

  const updateKitItemQty = (productId: string, delta: number) => {
    setForm((prev) => ({
      ...prev,
      kitItems: prev.kitItems
        .map((i) =>
          i.productId === productId ? { ...i, quantity: i.quantity + delta } : i
        )
        .filter((i) => i.quantity > 0),
    }));
  };

  const kitDraftCost = useMemo(
    () =>
      form.isKit
        ? getEffectiveProductCost(
            {
              id: '',
              name: '',
              sku: '',
              category: '',
              cost: 0,
              price: 0,
              stock: 0,
              minStock: 0,
              active: true,
              createdAt: '',
              updatedAt: '',
              isKit: true,
              kitItems: form.kitItems,
            },
            products
          )
        : 0,
    [form.isKit, form.kitItems, products]
  );

  const kitDraftIndividualSum = useMemo(
    () => (form.isKit ? getKitIndividualPriceSum(form.kitItems, products) : 0),
    [form.isKit, form.kitItems, products]
  );

  const kitDraftAvailableStock = useMemo(
    () =>
      form.isKit && form.kitItems.length > 0
        ? getEffectiveProductStock(
            {
              id: '',
              name: '',
              sku: '',
              category: '',
              cost: 0,
              price: 0,
              stock: 0,
              minStock: 0,
              active: true,
              createdAt: '',
              updatedAt: '',
              isKit: true,
              kitItems: form.kitItems,
            },
            products
          )
        : 0,
    [form.isKit, form.kitItems, products]
  );

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = MAX_PRODUCT_IMAGES - form.images.length;
    if (remaining <= 0) {
      setFormError(`Máximo ${MAX_PRODUCT_IMAGES} fotos por producto.`);
      return;
    }

    const toProcess = files.slice(0, remaining);
    if (toProcess.some((f) => !f.type.startsWith('image/'))) {
      setFormError('Selecciona solo archivos de imagen (JPG, PNG o WebP).');
      return;
    }

    setFormError(null);
    setImageLoading(true);
    try {
      const compressed: string[] = [];
      for (const file of toProcess) {
        const dataUrl = await compressImageToDataUrl(file);
        compressed.push(dataUrl);
      }
      setForm((prev) => ({
        ...prev,
        images: [...prev.images, ...compressed].slice(0, MAX_PRODUCT_IMAGES),
      }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo procesar la imagen.');
    } finally {
      setImageLoading(false);
    }
  };

  const handleAddImageUrl = () => {
    const clean = urlDraft.trim();
    if (!clean) return;
    if (form.images.length >= MAX_PRODUCT_IMAGES) {
      setFormError(`Máximo ${MAX_PRODUCT_IMAGES} fotos por producto.`);
      return;
    }
    if (clean.length > 80000) {
      setFormError('La URL de imagen es demasiado larga.');
      return;
    }
    setForm((prev) => ({
      ...prev,
      images: prev.images.includes(clean)
        ? prev.images
        : [...prev.images, clean].slice(0, MAX_PRODUCT_IMAGES),
    }));
    setUrlDraft('');
    setFormError(null);
  };

  const handleSetMainImage = (idx: number) => {
    if (idx <= 0 || idx >= form.images.length) return;
    setForm((prev) => {
      const copy = [...prev.images];
      const [chosen] = copy.splice(idx, 1);
      copy.unshift(chosen);
      return { ...prev, images: copy };
    });
  };

  const handleRemoveImage = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== idx),
    }));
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
    const cleanImages = form.images
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.length <= 80000)
      .slice(0, MAX_PRODUCT_IMAGES);
    if (cleanImages.length !== form.images.length) {
      setFormError('Una o más imágenes superan el tamaño permitido.');
      return;
    }
    const rawTaxRate = form.taxRate.trim();
    let parsedTaxRate: number | undefined;
    if (form.taxMode !== 'exempt' && rawTaxRate !== '') {
      const n = Number(rawTaxRate);
      if (!Number.isFinite(n) || n < 0 || n > 50) {
        setFormError('La tasa de IVA debe estar entre 0% y 50%.');
        return;
      }
      parsedTaxRate = roundMoney(n);
    }
    let parsedOfferPrice: number | undefined;
    if (form.offerPrice.trim() !== '') {
      const oVal = Number(form.offerPrice);
      if (!Number.isFinite(oVal) || oVal <= 0) {
        setFormError('El precio de oferta debe ser mayor a cero.');
        return;
      }
      if (oVal >= price) {
        setFormError('El precio de oferta debe ser menor al precio normal de venta.');
        return;
      }
      parsedOfferPrice = roundMoney(oVal);
    } else if (form.offerEnabled) {
      setFormError('Ingresa un precio de oferta o desactiva la oferta.');
      return;
    }
    if (form.isKit && form.kitItems.length === 0) {
      setFormError('Agrega al menos un producto al kit de venta.');
      return;
    }
    const finalCost = form.isKit
      ? kitDraftCost
      : Math.max(0, Number.isFinite(cost) ? cost : 0);
    const finalStock = form.isKit
      ? kitDraftAvailableStock
      : Math.max(0, Math.floor(Number.isFinite(stock) ? stock : 0));

    onSaveProduct(
      {
        name: form.name.trim(),
        sku:
          form.sku.trim().toUpperCase() ||
          `${form.isKit ? 'KIT' : 'SKU'}-${Math.floor(Math.random() * 900 + 100)}`,
        category: form.category.trim() || (form.isKit ? 'Kits' : 'General'),
        description: form.description.trim().slice(0, 600) || undefined,
        cost: finalCost,
        price,
        stock: finalStock,
        minStock: Math.max(0, Math.floor(Number.isFinite(minStock) ? minStock : 0)),
        imageUrl: cleanImages[0] || undefined,
        images: cleanImages.length > 0 ? cleanImages : undefined,
        taxMode: form.taxMode,
        taxRate: parsedTaxRate,
        offerEnabled: form.offerEnabled && parsedOfferPrice !== undefined ? true : false,
        offerPrice: parsedOfferPrice,
        offerLabel: form.offerLabel.trim() ? form.offerLabel.trim().slice(0, 40) : undefined,
        isKit: form.isKit ? true : undefined,
        kitItems: form.isKit ? form.kitItems : undefined,
        isBackorder: form.isBackorder ? true : undefined,
        leadTime: form.isBackorder && form.leadTime.trim() ? form.leadTime.trim().slice(0, 60) : undefined,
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
              className="w-full rounded-lg border border-[#D0D5DD] bg-white pl-9 pr-3.5 py-2 text-sm text-[#111827] focus:border-[var(--brand-primary)] focus:outline-none"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#344054] cursor-pointer">
            <input
              type="checkbox"
              checked={onlyLowStock}
              onChange={(e) => setOnlyLowStock(e.target.checked)}
              style={{ accentColor: 'var(--brand-primary)' }}
              className="h-4 w-4 rounded border-[#D0D5DD]"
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
              <Share2 className="h-4 w-4 text-[var(--brand-primary)]" />
              Compartir catálogo
            </button>
          )}
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => openCreate(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--brand-soft-border)] bg-[var(--brand-soft)] px-3.5 py-2 text-sm font-semibold text-[var(--brand-primary)] hover:opacity-90 whitespace-nowrap shrink-0"
              >
                <Layers className="h-4 w-4" />
                Nuevo kit
              </button>
              <button
                type="button"
                onClick={() => openCreate(false)}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                Nuevo producto
              </button>
            </>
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
                  const effStock = getEffectiveProductStock(p, products);
                  const effCost = getEffectiveProductCost(p, products);
                  const low = !p.isBackorder && effStock <= p.minStock;
                  const gallery = getProductImages(p);
                  const cover = gallery[0];
                  const showImg = Boolean(cover && !brokenImages[p.id]);
                  const kitSummary = formatKitSummary(p);
                  return (
                    <tr key={p.id} className="hover:bg-[#F9FAFB] transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="relative h-10 w-10 rounded-lg border border-[#E4E7EC] bg-[#F2F4F7] overflow-hidden shrink-0 flex items-center justify-center">
                            {showImg ? (
                              <img
                                src={cover}
                                alt={p.name}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setBrokenImages((prev) => ({ ...prev, [p.id]: true }))
                                }
                                className="h-full w-full object-cover"
                              />
                            ) : p.isKit ? (
                              <Layers className="h-4 w-4 text-[var(--brand-primary)]" />
                            ) : p.isBackorder ? (
                              <Truck className="h-4 w-4 text-[#7C3AED]" />
                            ) : (
                              <span className="font-mono text-[10px] font-semibold text-[#667085]">
                                {p.sku.slice(0, 4)}
                              </span>
                            )}
                            {gallery.length > 1 && (
                              <span className="absolute bottom-0 right-0 rounded-tl bg-black/75 px-1 text-[9px] font-mono font-bold text-white leading-tight">
                                {gallery.length}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-[#111827] truncate">
                              {p.name}
                              {p.isKit && (
                                <span className="ml-2 text-[10px] font-mono font-bold text-[var(--brand-primary)]">
                                  KIT · {p.kitItems?.length || 0} prod.
                                </span>
                              )}
                              {p.isBackorder && (
                                <span className="ml-2 inline-flex items-center gap-1 rounded border border-[#DDD6FE] bg-[#EDE9FE] px-1.5 py-0.5 text-[10px] font-semibold text-[#5B21B6]">
                                  Por pedido
                                </span>
                              )}
                            </p>
                            <p className="text-xs font-mono text-[#667085]">
                              {p.sku}
                              {p.isBackorder && p.leadTime ? (
                                <span className="ml-1.5 font-sans text-[#6D28D9]">· {p.leadTime}</span>
                              ) : null}
                            </p>
                            {kitSummary && (
                              <p className="text-[11px] text-[#475467] truncate max-w-[260px]">
                                {kitSummary}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#475467]">{p.category}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#475467]">
                        {formatCurrency(effCost, currency)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isProductOfferActive(p) ? (
                          <div>
                            <p className="font-mono text-[11px] line-through tabular-nums text-[#98A2B3]">
                              {formatCurrency(p.price, currency)}
                            </p>
                            <p className="font-mono text-sm font-bold tabular-nums text-[#EA580C]">
                              {formatCurrency(getEffectiveUnitPrice(p), currency)}
                            </p>
                            <span className="inline-flex items-center gap-0.5 rounded bg-[#FFF7ED] border border-[#FED7AA] px-1.5 py-0.5 text-[9px] font-bold text-[#C2410C]">
                              <Tag className="h-2.5 w-2.5" />
                              {p.offerLabel || `-${getOfferDiscountPercent(p)}%`}
                            </span>
                          </div>
                        ) : (
                          <>
                            <p className="font-mono text-sm font-semibold tabular-nums text-[#111827]">
                              {formatCurrency(p.price, currency)}
                            </p>
                            <p
                              className={`text-[10px] font-medium ${
                                p.taxMode === 'exempt'
                                  ? 'text-[#667085]'
                                  : p.taxMode === 'included'
                                  ? 'text-[#0F766E]'
                                  : 'text-[#475467]'
                              }`}
                            >
                              {formatProductTaxBadge(p, defaultTaxRate)}
                            </p>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {p.isBackorder ? (
                          <div className="flex flex-col items-center justify-center text-center">
                            <span className="text-xs font-semibold text-[#5B21B6]">Bajo pedido</span>
                            <span className="text-[10px] text-[#667085]">
                              {effStock > 0 ? `${effStock} en tienda` : 'Sin límite'}
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center gap-2">
                            {canEdit && !p.isKit && (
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
                                effStock === 0
                                  ? 'text-[#B91C1C]'
                                  : low
                                  ? 'text-[#B45309]'
                                  : 'text-[#111827]'
                              }`}
                            >
                              {effStock} {p.isKit ? 'kits' : low ? 'bajo' : ''}
                            </span>
                            {canEdit && !p.isKit && (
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
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canEdit ? (
                          <div className="inline-flex items-center gap-1">
                            {onToggleOffer && p.offerPrice !== undefined && p.offerPrice > 0 && p.offerPrice < p.price && (
                              <button
                                type="button"
                                onClick={() => onToggleOffer(p.id)}
                                title={p.offerEnabled ? 'Desactivar oferta' : 'Activar oferta'}
                                aria-label={
                                  p.offerEnabled
                                    ? `Desactivar oferta de ${p.name}`
                                    : `Activar oferta de ${p.name}`
                                }
                                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors ${
                                  p.offerEnabled
                                    ? 'border-[#FDBA74] bg-[#FFF7ED] text-[#C2410C] hover:bg-[#FFEDD5]'
                                    : 'border-[#D0D5DD] bg-white text-[#667085] hover:bg-[#F2F4F7]'
                                }`}
                              >
                                <Tag className="h-3 w-3" />
                                {p.offerEnabled ? 'ON' : 'OFF'}
                              </button>
                            )}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="prod-modal-title"
            className="my-auto w-full max-w-lg rounded-xl border border-[#E4E7EC] bg-white"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
              <h2 id="prod-modal-title" className="text-lg font-bold text-[#111827] font-display">
                {editingId
                  ? form.isKit
                    ? 'Editar kit de venta'
                    : 'Editar producto'
                  : form.isKit
                  ? 'Nuevo kit de venta'
                  : 'Nuevo producto'}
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
            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              {/* Individual vs Kit toggle */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#ECEFF3] p-1" role="radiogroup">
                <button
                  type="button"
                  role="radio"
                  aria-checked={!form.isKit}
                  onClick={() => setForm((prev) => ({ ...prev, isKit: false }))}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                    !form.isKit ? 'bg-white text-[#111827]' : 'text-[#475467] hover:text-[#111827]'
                  }`}
                >
                  Producto individual
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={form.isKit}
                  onClick={() => setForm((prev) => ({ ...prev, isKit: true, category: prev.category === 'General' ? 'Kits' : prev.category }))}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                    form.isKit ? 'bg-white text-[var(--brand-primary)]' : 'text-[#475467] hover:text-[#111827]'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  Kit / Paquete
                </button>
              </div>

              {/* Multi-image gallery uploader (up to 5 photos) */}
              <div className="space-y-2.5 rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[#344054]">
                    Fotos del {form.isKit ? 'kit' : 'producto'} ({form.images.length}/{MAX_PRODUCT_IMAGES})
                  </label>
                  <span className="text-[11px] text-[#667085]">
                    La primera foto será la portada
                  </span>
                </div>

                {form.images.length > 0 && (
                  <div className="grid grid-cols-5 gap-2">
                    {form.images.map((src, idx) => (
                      <div
                        key={`${idx}-${src.slice(0, 20)}`}
                        className={`group relative aspect-square rounded-lg border bg-white overflow-hidden ${
                          idx === 0 ? 'border-[var(--brand-primary)] ring-1 ring-[var(--brand-primary)]' : 'border-[#D0D5DD]'
                        }`}
                      >
                        <img
                          src={src}
                          alt={`Foto ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        {idx === 0 ? (
                          <span className="absolute top-1 left-1 rounded bg-[var(--brand-primary)] px-1 py-0.5 text-[9px] font-bold text-[var(--brand-primary-text)]">
                            Principal
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSetMainImage(idx)}
                            title="Hacer foto principal"
                            aria-label={`Hacer foto ${idx + 1} principal`}
                            className="absolute bottom-1 left-1 rounded bg-black/75 p-1 text-white hover:bg-black"
                          >
                            <Star className="h-2.5 w-2.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveImage(idx)}
                          aria-label={`Eliminar foto ${idx + 1}`}
                          className="absolute top-1 right-1 rounded bg-black/75 p-1 text-white hover:bg-[#B91C1C]"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImageFileChange}
                  className="hidden"
                />

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    disabled={imageLoading || form.images.length >= MAX_PRODUCT_IMAGES}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F2F4F7] disabled:opacity-50 shrink-0"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                    {imageLoading ? 'Optimizando...' : 'Subir fotos'}
                  </button>
                  <div className="flex flex-1 gap-1.5 min-w-0">
                    <input
                      type="url"
                      aria-label="Enlace de imagen (URL)"
                      value={urlDraft}
                      onChange={(e) => setUrlDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddImageUrl();
                        }
                      }}
                      placeholder="O pega URL (https://...) y pulsa +"
                      className="flex-1 min-w-0 rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#111827] placeholder:text-[#98A2B3] focus:border-[var(--brand-primary)] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!urlDraft.trim() || form.images.length >= MAX_PRODUCT_IMAGES}
                      onClick={handleAddImageUrl}
                      aria-label="Agregar foto por URL"
                      className="rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#111827] hover:bg-[#F2F4F7] disabled:opacity-40 shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="prod-name" className="block text-xs font-medium text-[#344054]">
                  {form.isKit ? 'Nombre del kit' : 'Nombre del producto'}
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder={form.isKit ? 'Ej. Kit Punto de Venta Completo' : ''}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm text-[#111827]"
                />
              </div>

              <div>
                <label htmlFor="prod-desc" className="block text-xs font-medium text-[#344054]">
                  Descripción (sale en la tienda y en el ticket)
                </label>
                <textarea
                  id="prod-desc"
                  rows={2}
                  maxLength={600}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Material, garantía, medidas o lo que incluye. Se mostrará en tu catálogo y en el ticket de venta..."
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-xs text-[#111827] placeholder:text-[#98A2B3] focus:border-[var(--brand-primary)] focus:outline-none"
                />
              </div>

              {form.isKit && (
                <div className="space-y-2.5 rounded-xl border border-[var(--brand-soft-border)] bg-[var(--brand-soft)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--brand-primary)]">
                      Productos incluidos en el kit
                    </span>
                    <span className="text-[11px] font-mono text-[var(--brand-primary)]">
                      {kitDraftAvailableStock} armables
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <select
                      aria-label="Seleccionar producto para el kit"
                      value={pickerProductId}
                      onChange={(e) => setPickerProductId(e.target.value)}
                      className="flex-1 min-w-0 rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs text-[#111827]"
                    >
                      <option value="">Elegir producto...</option>
                      {componentCandidates.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatCurrency(p.price, currency)} · {p.stock} disp.)
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      aria-label="Cantidad en el kit"
                      min={1}
                      max={99}
                      value={pickerQty}
                      onChange={(e) => setPickerQty(e.target.value)}
                      className="w-16 rounded-lg border border-[#D0D5DD] bg-white px-2 py-1.5 text-center font-mono text-xs text-[#111827]"
                    />
                    <button
                      type="button"
                      disabled={!pickerProductId}
                      onClick={addComponentToKit}
                      className="rounded-lg bg-[var(--brand-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-40 shrink-0"
                    >
                      Agregar
                    </button>
                  </div>

                  {form.kitItems.length === 0 ? (
                    <p className="text-[11px] text-[#475467]">
                      Selecciona 2 o más productos (ej. impresora, cajón, lector) para armar este kit.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#CCFBF1] rounded-lg border border-[#CCFBF1] bg-white text-xs">
                      {form.kitItems.map((it) => {
                        const child = products.find((p) => p.id === it.productId);
                        return (
                          <li key={it.productId} className="flex items-center justify-between gap-2 px-3 py-2">
                            <div className="min-w-0">
                              <p className="font-medium text-[#111827] truncate">{it.name}</p>
                              <p className="text-[10px] font-mono text-[#667085]">
                                {child
                                  ? `Stock: ${child.stock} · Costo c/u: ${formatCurrency(child.cost, currency)}`
                                  : 'Producto no encontrado'}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateKitItemQty(it.productId, -1)}
                                className="rounded border border-[#D0D5DD] p-1 text-[#475467]"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-6 text-center font-mono font-semibold">{it.quantity}</span>
                              <button
                                type="button"
                                onClick={() => updateKitItemQty(it.productId, 1)}
                                className="rounded border border-[#D0D5DD] p-1 text-[#475467]"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  {form.kitItems.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#344054]">
                      <span>
                        Costo total:{' '}
                        <strong className="font-mono">{formatCurrency(kitDraftCost, currency)}</strong>
                      </span>
                      <span>
                        Por separado:{' '}
                        <strong className="font-mono">{formatCurrency(kitDraftIndividualSum, currency)}</strong>
                      </span>
                    </div>
                  )}
                </div>
              )}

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
                    placeholder={form.isKit ? 'KIT-POS-01' : 'CAF-301'}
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
                    {form.isKit ? `Costo automático (${currency})` : `Costo (${currency})`}
                  </label>
                  <input
                    id="prod-cost"
                    type="number"
                    min={0}
                    step="0.01"
                    disabled={form.isKit}
                    value={form.isKit ? String(kitDraftCost) : form.cost}
                    onChange={(e) => setForm({ ...form, cost: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm text-[#111827] disabled:bg-[#F2F4F7] disabled:text-[#475467]"
                  />
                </div>
                <div>
                  <label htmlFor="prod-price" className="block text-xs font-medium text-[#344054]">
                    {form.isKit ? `Precio del kit (${currency})` : `Precio venta (${currency})`}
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

              {/* Offer / Promo toggle & price */}
              <div className="space-y-2.5 rounded-xl border border-[#FED7AA] bg-[#FFF7ED] p-3.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.offerEnabled}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, offerEnabled: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-[#FDBA74] accent-[#EA580C]"
                  />
                  <div className="min-w-0">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-[#C2410C]">
                      <Tag className="h-3.5 w-3.5" />
                      Activar oferta / precio con descuento
                    </span>
                    <span className="block text-[11px] text-[#9A3412]/80">
                      Tus clientes pagarán el precio de oferta directamente en la tienda y en caja. Puedes activarla o desactivarla cuando quieras.
                    </span>
                  </div>
                </label>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label htmlFor="prod-offer-price" className="block text-xs font-medium text-[#9A3412]">
                      Precio de oferta ({currency})
                    </label>
                    <input
                      id="prod-offer-price"
                      type="number"
                      min={0.01}
                      step="0.01"
                      value={form.offerPrice}
                      onChange={(e) => setForm({ ...form, offerPrice: e.target.value })}
                      placeholder="Menor al precio normal"
                      className="mt-1 w-full rounded-lg border border-[#FDBA74] bg-white px-3 py-1.5 font-mono text-xs text-[#111827] focus:border-[#EA580C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="prod-offer-label" className="block text-xs font-medium text-[#9A3412]">
                      Etiqueta (opcional)
                    </label>
                    <input
                      id="prod-offer-label"
                      type="text"
                      maxLength={40}
                      value={form.offerLabel}
                      onChange={(e) => setForm({ ...form, offerLabel: e.target.value })}
                      placeholder="Ej. Oferta, Promo..."
                      className="mt-1 w-full rounded-lg border border-[#FDBA74] bg-white px-3 py-1.5 text-xs text-[#111827] focus:border-[#EA580C] focus:outline-none"
                    />
                  </div>
                </div>

                {(() => {
                  const reg = Number(form.price);
                  const off = Number(form.offerPrice);
                  if (!Number.isFinite(reg) || reg <= 0 || !Number.isFinite(off) || off <= 0) return null;
                  if (off >= reg) {
                    return (
                      <p className="text-[11px] font-medium text-[#B91C1C]">
                        El precio de oferta debe ser menor a {formatCurrency(reg, currency)}.
                      </p>
                    );
                  }
                  const pct = Math.max(1, Math.min(99, Math.round(((reg - off) / reg) * 100)));
                  return (
                    <p className="text-[11px] font-medium text-[#9A3412]">
                      {form.offerEnabled ? 'Activa:' : 'Guardada (desactivada):'}{' '}
                      <span className="line-through opacity-70">{formatCurrency(reg, currency)}</span>{' '}
                      → <strong className="font-mono">{formatCurrency(off, currency)}</strong> (-{pct}%)
                    </p>
                  );
                })()}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-stock" className="block text-xs font-medium text-[#344054]">
                    {form.isKit ? 'Kits disponibles (automático)' : 'Existencia actual'}
                  </label>
                  <input
                    id="prod-stock"
                    type="number"
                    min={0}
                    disabled={form.isKit}
                    value={form.isKit ? String(kitDraftAvailableStock) : form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm text-[#111827] disabled:bg-[#F2F4F7] disabled:text-[#475467]"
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
              <div className="space-y-2.5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/70 p-3.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isBackorder}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, isBackorder: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-[#C4B5FD] accent-[#6D28D9]"
                  />
                  <div className="min-w-0">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-[#5B21B6]">
                      <Truck className="h-3.5 w-3.5" />
                      Se maneja por pedido / envío
                    </span>
                    <span className="block text-[11px] text-[#6D28D9]/80">
                      Permite venderlo aunque no haya existencia física y activa el seguimiento de envío al cobrar.
                    </span>
                  </div>
                </label>
                {form.isBackorder && (
                  <div>
                    <label htmlFor="prod-leadtime" className="block text-xs font-medium text-[#5B21B6]">
                      Tiempo estimado de entrega (opcional)
                    </label>
                    <input
                      id="prod-leadtime"
                      type="text"
                      maxLength={60}
                      value={form.leadTime}
                      onChange={(e) => setForm((prev) => ({ ...prev, leadTime: e.target.value }))}
                      placeholder="Ej. 3 a 5 días hábiles"
                      className="mt-1 w-full rounded-lg border border-[#C4B5FD] bg-white px-3 py-1.5 text-xs text-[#111827] placeholder:text-[#98A2B3] focus:border-[#6D28D9] focus:outline-none"
                    />
                  </div>
                )}
              </div>
              <div className="space-y-2.5 rounded-xl border border-[#E4E7EC] bg-[#F9FAFB] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#344054]">Configuración de IVA</span>
                  <span className="text-[11px] font-mono text-[#667085]">
                    Defecto: {defaultTaxRate}%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Tipo de IVA del producto">
                  {(
                    [
                      { id: 'excluded', label: 'Más IVA', hint: 'Se suma al cobrar' },
                      { id: 'included', label: 'IVA incluido', hint: 'Ya va en el precio' },
                      { id: 'exempt', label: 'Sin IVA', hint: 'Exento' },
                    ] as const
                  ).map((opt) => {
                    const selected = form.taxMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setForm((prev) => ({ ...prev, taxMode: opt.id }))}
                        className={`rounded-lg border px-2 py-2 text-center transition-colors ${
                          selected
                            ? 'border-[var(--brand-primary)] bg-white text-[var(--brand-primary)]'
                            : 'border-[#E4E7EC] bg-transparent text-[#475467] hover:bg-white'
                        }`}
                      >
                        <span className="block text-xs font-semibold leading-tight">{opt.label}</span>
                        <span className="mt-0.5 block text-[10px] text-[#667085] leading-tight">
                          {opt.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {form.taxMode !== 'exempt' && (
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <label htmlFor="prod-tax-rate" className="text-xs text-[#475467]">
                      Tasa personalizada (%)
                    </label>
                    <input
                      id="prod-tax-rate"
                      type="number"
                      min={0}
                      max={50}
                      step="0.5"
                      value={form.taxRate}
                      onChange={(e) => setForm((prev) => ({ ...prev, taxRate: e.target.value }))}
                      placeholder={`Usar ${defaultTaxRate}%`}
                      className="w-28 rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-right font-mono text-xs tabular-nums text-[#111827] placeholder:text-[#98A2B3] focus:border-[var(--brand-primary)] focus:outline-none"
                    />
                  </div>
                )}
                {(() => {
                  const pVal = Number(form.price);
                  if (!Number.isFinite(pVal) || pVal <= 0) return null;
                  const rVal =
                    form.taxMode === 'exempt'
                      ? 0
                      : form.taxRate.trim() !== '' && Number.isFinite(Number(form.taxRate))
                      ? Math.max(0, Math.min(50, Number(form.taxRate)))
                      : defaultTaxRate;
                  const rate = rVal / 100;
                  if (form.taxMode === 'exempt' || rate <= 0) {
                    return (
                      <p className="text-[11px] text-[#667085]">
                        Cobro final: <strong className="font-mono text-[#111827]">{formatCurrency(pVal, currency)}</strong> (sin IVA)
                      </p>
                    );
                  }
                  if (form.taxMode === 'included') {
                    const base = roundMoney(pVal / (1 + rate));
                    const embedded = roundMoney(pVal - base);
                    return (
                      <p className="text-[11px] text-[var(--brand-primary)]">
                        Cobro final: <strong className="font-mono">{formatCurrency(pVal, currency)}</strong> (base {formatCurrency(base, currency)} + IVA incl. {formatCurrency(embedded, currency)})
                      </p>
                    );
                  }
                  const added = roundMoney(pVal * rate);
                  const total = roundMoney(pVal + added);
                  return (
                    <p className="text-[11px] text-[#475467]">
                      Cobro final: <strong className="font-mono text-[#111827]">{formatCurrency(total, currency)}</strong> (base {formatCurrency(pVal, currency)} + IVA {formatCurrency(added, currency)})
                    </p>
                  );
                })()}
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
                  disabled={imageLoading}
                  className="rounded-lg bg-[var(--brand-primary)] px-5 py-2 text-sm font-semibold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50"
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
