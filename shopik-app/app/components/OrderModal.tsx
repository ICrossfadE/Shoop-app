'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { listCache, discardDeniedAccess } from '@/lib/use-list';
import { lockDialogScroll } from '@/lib/dialog-scroll';
import { saveProduct } from '@/app/products/actions';
import { validateProduct, type ProductErrors } from '@/lib/products';
import type { Category } from '@/lib/categories';
import type { Tag, TaggedProduct } from '@/lib/tags';
import { createTag } from '../tags/actions';
import { formatMoney, productTotal } from '@/lib/money';
import { lastCategoryKey } from '@/lib/shopping';
import { localStore } from '@/lib/local-store';
import TagBadge from './TagBadge';

type LocalDraft = { name: string; description: string; productUrl?: string; price: string; quantity?: string; categoryId: string; tagIds: string[]; operationId: string; ambiguous: boolean };

type Props = { scope: string; temporaryId: string; userId: string; workspaceId: string; product: TaggedProduct | null; categories: Category[]; tags: Tag[]; selectedCategory: string; onClose: () => void; onSaved: () => void };

// Native dialog handles focus trapping, background inertness and keyboard navigation.
export default function OrderModal({ scope, temporaryId, userId, workspaceId, product, categories, tags, selectedCategory, onClose, onSaved }: Props) {
  const canEdit = !product || product.status === 'active';
  const dialog = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const operationId = useRef(crypto.randomUUID());
  const legacyRetry = useRef(false);
  const [ambiguous, setAmbiguous] = useState(false);
  const [name, setName] = useState(product?.name ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [productUrl, setProductUrl] = useState(product?.product_url ?? '');
  const [price, setPrice] = useState(product ? String(product.price) : '');
  const [quantity, setQuantity] = useState(product ? String(product.quantity ?? 1) : '');
  const [availableTags, setAvailableTags] = useState(tags);
  const [addingTag, setAddingTag] = useState(false);
  const [tagName, setTagName] = useState('');
  const [tagColor, setTagColor] = useState('#2563EB');
  const [tagPending, setTagPending] = useState(false);
  const [tagAmbiguous, setTagAmbiguous] = useState(false);
  const [tagError, setTagError] = useState('');
  const tagOperation = useRef(crypto.randomUUID());
  const tagBusy = useRef(false);
  const [categoryId, setCategoryId] = useState(product?.category_id ?? selectedCategory);
  const [tagIds, setTagIds] = useState<string[]>(product?.tags.map((tag) => tag.id) ?? []);
  const [fields, setFields] = useState<ProductErrors>({});
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [recovered, setRecovered] = useState<LocalDraft | null>(null);
  const [storageReady, setStorageReady] = useState(false);
  const draftKey = `draft:${scope}:${product?.id ?? 'new'}`;
  // Offer saved input explicitly; never overwrite current server fields silently.
  useEffect(() => {
    let active = true;
    void localStore.read<LocalDraft>(userId, draftKey).then((saved) => {
      if (!active || listCache.owner !== userId) return;
      if (saved && typeof saved.name === 'string' && typeof saved.price === 'string' && Array.isArray(saved.tagIds)) setRecovered(saved);
      setStorageReady(true);
    });
    return () => { active = false; };
  }, [userId, draftKey]);
  useEffect(() => {
    if (!storageReady || recovered || listCache.owner !== userId) return;
    void localStore.write(userId, draftKey, { name, description, ...(legacyRetry.current ? {} : { productUrl }), price, quantity, categoryId, tagIds, operationId: operationId.current, ambiguous } satisfies LocalDraft);
  }, [storageReady, recovered, userId, draftKey, name, description, productUrl, price, quantity, categoryId, tagIds, ambiguous]);
  // Explicit cancellation discards the local draft; closing the tab keeps it.
  function dismiss() { void localStore.remove(draftKey); onClose(); }
  function restore() {
    if (!recovered) return;
    // A retry started before this field existed must retain its original receipt hash.
    legacyRetry.current = recovered.ambiguous && recovered.productUrl === undefined;
    setName(recovered.name); setDescription(recovered.description); setPrice(recovered.price); setQuantity(recovered.quantity ?? '');
    setProductUrl(recovered.productUrl ?? '');
    setCategoryId(recovered.categoryId); setTagIds(recovered.tagIds);
    operationId.current = recovered.operationId; setAmbiguous(recovered.ambiguous); setRecovered(null);
  }


  // Moving pills between groups preserves focus for keyboard and screen-reader users.
  function toggleTag(id: string) {
    setTagIds((ids) => ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]);
    requestAnimationFrame(() => {
      Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('[data-tag-id]') ?? [])
        .find((button) => button.dataset.tagId === id)?.focus();
    });
  }

  // Open once per form instance; restore body scrolling on every unmount.
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    const unlock = lockDialogScroll();
    return () => { element?.close(); unlock(); };
  }, []);

  // Keep all user input intact if validation or the network request fails.
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !canEdit || tagBusy.current || tagAmbiguous) return;
    const input = { name, description, ...(legacyRetry.current ? {} : { product_url: productUrl }), price, quantity, category_id: categoryId, tag_ids: tagIds };
    const validation = validateProduct(input);
    setError('');
    if (!validation.ok) { setFields(validation.fields); return; }
    setFields({});
    const now = new Date().toISOString();
    const optimistic: TaggedProduct = { ...(product ?? { id: temporaryId, workspace_id: workspaceId, created_by: userId, currency: 'UAH' as const, status: 'active' as const, created_at: now, updated_at: now }), ...validation.value, tags: availableTags.filter((tag) => tagIds.includes(tag.id)) };
    if (!listCache.begin(operationId.current, { scope, id: product?.id ?? temporaryId, product: optimistic })) return;
    submitting.current = true;
    setPending(true);
    // Persist the retry identity before sending: a lost response must reuse the same payload.
    await localStore.write(userId, draftKey, { name, description, ...(legacyRetry.current ? {} : { productUrl }), price, quantity, categoryId, tagIds, operationId: operationId.current, ambiguous: true } satisfies LocalDraft);
    let saved = false;
    try {
      const result = await saveProduct(workspaceId, product?.id ?? null, input, operationId.current);
      if (listCache.owner !== userId || !listCache.overlays.has(operationId.current)) return;
      if (discardDeniedAccess(result)) return;
      listCache.finish(operationId.current, result.ok ? result.data : undefined);
      if (!result.ok) { setError(result.error); setFields(result.fields ?? {}); setAmbiguous(!!result.ambiguous); if (!result.ambiguous) { operationId.current = crypto.randomUUID(); legacyRetry.current = false; } }
      else { saved = true; if (!product) await localStore.write(userId, lastCategoryKey(userId, workspaceId), categoryId); }
    } catch {
      listCache.finish(operationId.current); setAmbiguous(true);
      setError('Результат невідомий. Повторіть збереження з тими самими даними.');
    } finally {
      submitting.current = false;
      setPending(false);
    }
    if (saved) { await localStore.remove(draftKey); onSaved(); }
  }

  // Persist tags independently and retain retry identity without clearing product input.
  async function saveInlineTag() {
    if (tagBusy.current) return;
    tagBusy.current = true; setTagPending(true); setTagError('');
    try {
      const result = await createTag(workspaceId, tagName, tagColor, tagOperation.current);
      if (listCache.owner !== userId || !listCache.drafts.has(temporaryId)) return;
      if (discardDeniedAccess(result)) return;
      if (!result.ok) { setTagError(result.error); setTagAmbiguous(!!result.ambiguous); if (!result.ambiguous) tagOperation.current = crypto.randomUUID(); }
      else if (result.data.tag) {
        const tag = result.data.tag;
        setAvailableTags(previous => [...previous.filter(item => item.id !== tag.id), tag]);
        setTagIds(previous => [...new Set([...previous, tag.id])]);
        window.dispatchEvent(new CustomEvent('shopik-catalog-changed', { detail: { scope, change: result.data } }));
        tagOperation.current = crypto.randomUUID(); setTagAmbiguous(false); setAddingTag(false); setTagName('');
      }
    } catch { setTagAmbiguous(true); setTagError('Немає відповіді. Повторіть із тими самими даними.'); }
    finally { tagBusy.current = false; setTagPending(false); }
  }
  const preview = validateProduct({ name: name || 'Товар', description, price, quantity, category_id: categoryId });
  return (
    <dialog ref={dialog} aria-labelledby="product-dialog-title"
      onCancel={(event) => { event.preventDefault(); if (!pending && !ambiguous && !tagPending && !tagAmbiguous) dismiss(); }}
      className="product-dialog fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto bg-surface p-5 text-foreground">
      {/* Product form shared by create and edit; labels have matching field IDs. */}
      <h2 id="product-dialog-title" className="text-xl font-semibold">{product ? 'Редагувати продукт' : 'Новий продукт'}</h2>
      {!canEdit && <p role="alert" className="text-danger">Завершену покупку можна змінити у витратах.</p>}
      {/* Recovery is a local draft, not a queued or confirmed server change. */}
      {recovered && <aside className="my-3 space-y-2" role="status"><p>На цьому пристрої є чернетка цього продукту.</p><button type="button" onClick={restore}>Відновити чернетку</button><button type="button" onClick={() => { void localStore.remove(draftKey); setRecovered(null); }}>Відкинути чернетку</button></aside>}
      <form onSubmit={submit} noValidate className="mt-5 space-y-4" aria-busy={pending}>
        <fieldset disabled={pending || tagPending || tagAmbiguous || ambiguous || !!recovered || !storageReady || !canEdit} className="space-y-4 disabled:opacity-60">
          {/* Mandatory category is also checked by the Workspace-scoped foreign key. */}
          <div>
            <label htmlFor="product-category" className="block font-medium">Категорія</label>
            <select id="product-category" required value={categoryId} onChange={(event) => setCategoryId(event.target.value)} aria-invalid={!!fields.category_id} aria-describedby={fields.category_id ? 'category-error' : undefined} className="mt-1 w-full rounded border border-line px-3 py-2">
              <option value="">Виберіть категорію</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
            {fields.category_id && <p id="category-error" className="mt-1 text-sm text-danger">{fields.category_id}</p>}
          </div>
          <div>
            <label htmlFor="product-name" className="block font-medium">Назва</label>
            <input autoFocus id="product-name" name="name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} aria-invalid={!!fields.name} aria-describedby={fields.name ? 'name-error' : undefined} className="mt-1 w-full rounded border border-line px-3 py-2" />
            {fields.name && <p id="name-error" className="mt-1 text-sm text-danger">{fields.name}</p>}
          </div>
          <div>
            <label htmlFor="product-description" className="block font-medium">Опис (необов’язково)</label>
            <textarea id="product-description" name="description" rows={2} maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} aria-invalid={!!fields.description} aria-describedby={fields.description ? 'description-error' : undefined} className="mt-1 w-full rounded border border-line px-3 py-2" />
            {fields.description && <p id="description-error" className="mt-1 text-sm text-danger">{fields.description}</p>}
          </div>
          {/* Optional web link is retained in drafts and shared by create/edit. */}
          <div>
            <label htmlFor="product-url" className="block font-medium">Посилання на товар (необов’язково)</label>
            <input id="product-url" name="product_url" type="url" inputMode="url" maxLength={2048} autoCapitalize="none" spellCheck={false} placeholder="https://example.com/product" value={productUrl} onChange={(event) => setProductUrl(event.target.value)} aria-invalid={!!fields.product_url} aria-describedby={fields.product_url ? 'product-url-error' : undefined} className="mt-1 w-full rounded border border-line px-3 py-2" />
            {fields.product_url && <p id="product-url-error" className="mt-1 text-sm text-danger">{fields.product_url}</p>}
          </div>
          <div>
            <label htmlFor="product-price" className="block font-medium">Ціна за штуку, грн</label>
            <input id="product-price" name="price" type="text" inputMode="decimal" placeholder="0" required value={price} onChange={(event) => setPrice(event.target.value)} aria-invalid={!!fields.price} aria-describedby={fields.price ? 'price-error' : undefined} className="mt-1 w-full rounded border border-line px-3 py-2" />
            {fields.price && <p id="price-error" className="mt-1 text-sm text-danger">{fields.price}</p>}
          </div>
          {/* Integer quantity determines the planned total in every representation. */}
          <div><label htmlFor="product-quantity" className="block font-medium">Кількість, шт.</label>
            <input id="product-quantity" inputMode="numeric" placeholder="1" value={quantity} onChange={event => setQuantity(event.target.value)} aria-invalid={!!fields.quantity} aria-describedby={fields.quantity ? 'quantity-error' : undefined} className="mt-1 w-full rounded border px-3 py-2" />
            {fields.quantity && <p id="quantity-error" className="text-danger">{fields.quantity}</p>}
            <p className="mt-2" aria-live="polite">Сума: {preview.ok ? formatMoney(productTotal(preview.value)) : '—'}</p>
          </div>
          {/* Filter-style pills move between selected and available groups. */}
          <fieldset className="tag-picker"><legend className="mb-2 font-medium">Теги</legend>
            <div className="selected-tags flex flex-wrap gap-2" aria-label="Вибрані теги">{availableTags.filter((tag) => tagIds.includes(tag.id)).map((tag) => <button type="button" key={tag.id} data-tag-id={tag.id} aria-pressed="true" aria-label={`Прибрати тег ${tag.name}`} onClick={() => toggleTag(tag.id)}><TagBadge tag={tag} selected /></button>)}{!tagIds.length && <span className="text-sm text-muted">Виберіть теги нижче</span>}</div>
            <div className="mt-2 flex flex-wrap gap-2" aria-label="Доступні теги">{availableTags.filter((tag) => !tagIds.includes(tag.id)).map((tag) => <button type="button" key={tag.id} data-tag-id={tag.id} aria-pressed="false" aria-label={`Додати тег ${tag.name}`} onClick={() => toggleTag(tag.id)}><TagBadge tag={tag} /></button>)}</div>
            {!availableTags.length && <p className="text-sm text-muted">Додайте перший тег нижче.</p>}
            <button type="button" onClick={() => setAddingTag(true)} className="text-link">+ Додати тег</button>
            {fields.tag_ids && <p role="alert" className="text-sm text-danger">{fields.tag_ids}</p>}
          </fieldset>
        </fieldset>
        {/* Inline controls are siblings of the product fieldset; retries remain available. */}
        {addingTag && <section className="inline-tag space-y-2" aria-label="Новий тег">
          <fieldset disabled={tagPending || tagAmbiguous || pending}>
            <label htmlFor="inline-tag-name">Назва тегу</label><input id="inline-tag-name" maxLength={120} value={tagName} onChange={event => setTagName(event.target.value)} className="w-full border p-2" />
            <label htmlFor="inline-tag-color">Колір тегу</label><input id="inline-tag-color" type="color" value={tagColor} onChange={event => setTagColor(event.target.value.toUpperCase())} />
            <TagBadge tag={{ name: tagName.trim() || 'Назва тегу', color: tagColor }} />
          </fieldset>
          {tagError && <p role="alert" className="text-danger">{tagError}</p>}
          <button type="button" disabled={tagPending || pending} onClick={() => void saveInlineTag()} className="button-primary px-3 py-2">{tagPending ? 'Збереження…' : tagAmbiguous ? 'Повторити створення тегу' : 'Створити тег'}</button>
          <button type="button" disabled={tagPending || tagAmbiguous} onClick={() => setAddingTag(false)} className="px-3 py-2">Скасувати тег</button>
        </section>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {/* Disable dismissal while a request is in flight to avoid ambiguous saves. */}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" disabled={pending || tagPending || tagAmbiguous || ambiguous || !!recovered || !storageReady || !canEdit} onClick={dismiss} className="rounded border border-line px-4 py-2 disabled:opacity-50">Скасувати</button>
          <button type="submit" disabled={pending || tagPending || tagAmbiguous || !!recovered || !storageReady || !canEdit} className="rounded button-primary px-4 py-2 disabled:opacity-50">{pending ? 'Збереження…' : 'Зберегти'}</button>
        </div>
        {ambiguous && <p role="status">Поля збережено для безпечного повтору. Натисніть «Зберегти», щоб перевірити результат.</p>}
      </form>
    </dialog>
  );
}
