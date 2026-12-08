"use client";
import { IconCheck, IconX } from "@tabler/icons-react";
import { useEffect, useId, useRef, useState } from "react";
import { categoryIconKeys, type CategoryIcon } from "@/lib/categories";
import { lockDialogScroll } from "@/lib/dialog-scroll";
import { categoryIcons } from "./CategoryVisual";

// A native modal keeps both the category form and any parent dialog inert.
export default function CategoryIconPicker({
  icon,
  onChange,
}: {
  icon: CategoryIcon;
  onChange: (icon: CategoryIcon) => void;
}) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const { icon: SelectedIcon, label } = categoryIcons[icon];

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    const opener = trigger.current;
    element.showModal();
    const unlock = lockDialogScroll();
    return () => {
      element.close();
      unlock();
      opener?.focus();
    };
  }, [open]);

  return (
    <div>
      <span className="block font-medium">Іконка</span>
      <button
        ref={trigger}
        type="button"
        className="button-secondary category-icon-trigger"
        aria-haspopup="dialog"
        aria-label={`Вибрати іконку: ${label}`}
        onClick={() => setOpen(true)}
      >
        <SelectedIcon size={21} aria-hidden="true" />
        <span className="category-icon-name">{label}</span>
      </button>
      {open && (
        <dialog
          ref={dialog}
          className="product-dialog create-dialog category-icon-dialog"
          aria-labelledby={titleId}
          onCancel={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
          }}
        >
          <div className="list-heading">
            <h2 id={titleId}>Виберіть іконку категорії</h2>
            <button type="button" className="icon-action" aria-label="Закрити вибір іконки" onClick={() => setOpen(false)}>
              <IconX size={20} aria-hidden="true" />
            </button>
          </div>
          {/* Every option shows its label and the current choice has a checkmark. */}
          <ul className="category-icon-options">
            {categoryIconKeys.map((key) => {
              const { icon: Icon, label: option } = categoryIcons[key];
              return (
                <li key={key}>
                  <button type="button" aria-pressed={key === icon} onClick={() => {
                    onChange(key);
                    setOpen(false);
                  }}>
                    <Icon size={24} aria-hidden="true" />
                    <span>{option}</span>
                    {key === icon && <IconCheck className="category-icon-check" size={16} aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </dialog>
      )}
    </div>
  );
}
