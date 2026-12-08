"use client";
import type { MutationData } from "@/lib/list-model";
import { IconPencil, IconX } from "@tabler/icons-react";
import {
  useId,
  useState,
  useTransition,
  useOptimistic,
  useRef,
  type FormEvent,
} from "react";
import { saveCategory, deleteCategory } from "@/app/categories/actions";
import { listCache, discardDeniedAccess } from "@/lib/use-list";
import type { Category, CategoryAppearance } from "@/lib/categories";
import CategoryVisual, { categoryVisual } from "./CategoryVisual";
import CategoryIconPicker from "./CategoryIconPicker";
import ColorControl from "./ColorControl";

const newAppearance = { color: "#4C9C7B", icon: "basket" } satisfies CategoryAppearance;

// Inline create/edit controls preserve input on error; FK protects nonempty deletion.
export default function CategoryManager({
  workspaceId,
  userId,
  categories,
  onChange,
  createOnly = false,
}: {
  workspaceId: string;
  userId: string;
  categories: Category[];
  onChange?: (change: MutationData) => void;
  createOnly?: boolean;
}) {
  const inputId = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const [visible, updateVisible] = useOptimistic(
    categories,
    (previous: Category[], change: { id: string; category?: Category }) =>
      change.category
        ? [...previous.filter((item) => item.id !== change.id), change.category]
        : previous.filter((item) => item.id !== change.id),
  );
  const [busy, setBusy] = useState<string[]>([]);
  const formKey = useRef(crypto.randomUUID());
  const [ambiguous, setAmbiguous] = useState(false);
  const deleteKeys = useRef(new Map<string, string>());
  const [name, setName] = useState("");
  const [appearance, setAppearance] = useState<CategoryAppearance>(newAppearance);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  const formBusy = busy.includes(editing ?? "new");
  const visual = categoryVisual({ id: editing ?? "", ...appearance });

  // Reset fields whenever the form leaves edit mode.
  function resetForm() {
    setName("");
    setEditing(null);
    setAppearance(newAppearance);
  }

  // Save name, color and icon in the same retryable operation.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (formBusy) return;
    // Read the native picker's final value, even if its last event hasn't rendered yet.
    // A disabled picker on retry is omitted from FormData, so reuse the captured state.
    const nativeColor = new FormData(event.currentTarget).get("color");
    const pickedColor = typeof nativeColor === "string" ? nativeColor.toUpperCase() : null;
    const submittedAppearance = pickedColor && pickedColor !== visual.color.toUpperCase()
      ? { ...appearance, color: pickedColor }
      : appearance;
    setAppearance(submittedAppearance);
    setError("");
    setNotice("");
    const id = editing ?? formKey.current;
    setBusy((ids) => [...ids, editing ?? "new", id]);
    startTransition(async () => {
      const existing = categories.find((category) => category.id === editing);
      updateVisible({
        id,
        category: {
          ...(existing ?? {
            id,
            workspace_id: workspaceId,
            created_by: userId,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          }),
          name: name.trim(),
          ...submittedAppearance,
        },
      });
      try {
        const result = await saveCategory(
          workspaceId,
          editing,
          name,
          formKey.current,
          submittedAppearance,
        );
        if (discardDeniedAccess(result)) return;
        if (!result.ok) {
          setError(result.error);
          setAmbiguous(!!result.ambiguous);
          if (!result.ambiguous) formKey.current = crypto.randomUUID();
        } else {
          onChange?.(result.data);
          listCache.invalidate();
          formKey.current = crypto.randomUUID();
          setAmbiguous(false);
          resetForm();
          setNotice("Категорію збережено.");
        }
      } catch {
        setAmbiguous(true);
        setError("Немає відповіді. Повторіть із тими самими даними.");
      } finally {
        setBusy((ids) =>
          ids.filter((value) => value !== (editing ?? "new") && value !== id),
        );
      }
    });
  }

  // Direct deletion is safe even if a product was concurrently added.
  function remove(category: Category) {
    if (
      busy.includes(category.id) ||
      !window.confirm(`Видалити категорію «${category.name}»?`)
    )
      return;
    setError("");
    setNotice("");
    const key = deleteKeys.current.get(category.id) ?? crypto.randomUUID();
    deleteKeys.current.set(category.id, key);
    setBusy((ids) => [...ids, category.id]);
    startTransition(async () => {
      updateVisible({ id: category.id });
      try {
        const result = await deleteCategory(workspaceId, category.id, key);
        if (discardDeniedAccess(result)) return;
        if (!result.ok) {
          setError(result.error);
          if (!result.ambiguous) deleteKeys.current.delete(category.id);
        } else {
          onChange?.(result.data);
          listCache.invalidate();
          deleteKeys.current.delete(category.id);
          if (editing === category.id) resetForm();
          setNotice("Категорію видалено.");
        }
      } catch {
        setError("Немає відповіді. Повторіть видалення.");
      } finally {
        setBusy((ids) => ids.filter((id) => id !== category.id));
      }
    });
  }

  return (
    <div className="category-manager" data-locked={pending || ambiguous}>
      {/* Category creation and editing share the same appearance fields. */}
      <form onSubmit={submit} className="my-4 space-y-2">
        <fieldset disabled={formBusy || ambiguous} className="category-form-fields">
          <div className="min-w-0">
            <label htmlFor={inputId} className="block font-medium">
              {editing ? "Назва категорії" : "Назва нової категорії"}
            </label>
            <input
              id={inputId}
              ref={nameInput}
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 w-full rounded border border-line px-3 py-2"
            />
          </div>
          <div className="category-appearance-fields">
            <ColorControl color={visual.color.toUpperCase()} onChange={(color) => setAppearance((previous) => ({ ...previous, color }))} />
            <CategoryIconPicker icon={visual.icon} onChange={(icon) => setAppearance((previous) => ({ ...previous, icon }))} />
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={formBusy}
            className="rounded button-primary px-3 py-2 disabled:opacity-50 w-full"
          >
            {pending
              ? "Збереження…"
              : editing
                ? "Зберегти зміни"
                : "Створити категорію"}
          </button>
          {editing && (
            <button
              type="button"
              disabled={pending || ambiguous}
              onClick={resetForm}
              className="rounded border px-3 py-2 w-full sm:w-auto"
            >
              Скасувати
            </button>
          )}
        </div>
      </form>
      {error && (
        <p role="alert" className="my-2 text-danger">
          {error}
        </p>
      )}
      <p role="status" className="text-sm text-muted">
        {pending ? "Зберігається…" : notice}
      </p>
      {/* Workspace category actions. */}
      {!createOnly && (
        <ul className="space-y-3">
          {visible.map((category) => (
            <li
              key={category.id}
              className="managed-category flex flex-wrap items-center gap-2"
              style={{ "--category-color": categoryVisual(category).color } as React.CSSProperties}
            >
              <CategoryVisual category={category} />
              <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                {category.name}
              </span>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  aria-label={`Редагувати категорію «${category.name}»`}
                  title="Редагувати"
                  disabled={busy.includes(category.id) || ambiguous || formBusy}
                  onClick={() => {
                    formKey.current = crypto.randomUUID();
                    setEditing(category.id);
                    setName(category.name);
                    setAppearance({ color: category.color ?? null, icon: category.icon ?? null });
                    setError("");
                    setNotice("");
                    nameInput.current?.focus();
                  }}
                  className="icon-action disabled:opacity-50"
                >
                  <IconPencil size={20} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Видалити категорію «${category.name}»`}
                  title="Видалити"
                  disabled={busy.includes(category.id) || ambiguous || formBusy}
                  onClick={() => remove(category)}
                  className="icon-action category-delete-action disabled:opacity-50"
                >
                  <IconX size={20} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
