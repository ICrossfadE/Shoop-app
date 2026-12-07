// These stable keys are also enforced by the categories table.
export const categoryIconKeys = [
  "basket", "sparkles", "heart", "package", "tag", "wallet",
  "apple", "carrot", "meat", "fish", "egg", "bread", "milk", "cup",
  "bottle", "cookie", "home", "shirt", "pill", "paw", "tools",
  "device-mobile", "gift", "plant", "book", "car",
] as const;

export type CategoryIcon = (typeof categoryIconKeys)[number];
export type CategoryAppearance = { color: string | null; icon: CategoryIcon | null };

// Older cached categories and operation receipts may omit these fields.
export type Category = {
  id: string; workspace_id: string; name: string; created_by: string;
  created_at: string; updated_at: string;
} & Partial<CategoryAppearance>;

// Allow only six-digit hex colors and the same icon keys offered by the picker.
export function categoryAppearance(value: unknown): CategoryAppearance | null {
  if (!value || typeof value !== "object" || !("color" in value) || !("icon" in value)) return null;
  const { color, icon } = value;
  if (color !== null && (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color))) return null;
  const iconKey = icon === null ? null : categoryIconKeys.find((key) => key === icon);
  if (iconKey === undefined) return null;
  return { color: color?.toUpperCase() ?? null, icon: iconKey };
}

// Trim and bound names before they reach database constraints.
export function categoryName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name && [...name].length <= 120 ? name : null;
}
