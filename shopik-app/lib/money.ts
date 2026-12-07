const number = new Intl.NumberFormat("uk-UA", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// Validate decimal text as integer kopecks, accepting the local comma separator.
export function parsePrice(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(",", ".");
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  return (Number(whole) * 100 + Number(fraction.padEnd(2, "0"))) / 100;
}

// Node and browsers ship different CLDR currency labels (₴ / грн). Keep the
// currency symbol explicit so server HTML and hydrated React text agree.
export function formatMoney(amount: number) {
  return `${number.format(amount).replace(/\s/g, "\u00a0")}\u00a0₴`;
}

// Multiply integer kopecks; old snapshots without quantity represent one unit.
export function productTotal(product: {
  price: number;
  quantity?: number;
}): number {
  return (Math.round(product.price * 100) * (product.quantity ?? 1)) / 100;
}

// The plan and fact always describe the same set of purchases.
export function compareExpenses(
  items: { amount: number; planned_amount?: number | null }[],
) {
  let plan = 0;
  let actual = 0;
  let compared = 0;
  for (const item of items) {
    if (item.planned_amount == null) continue;
    plan += Math.round(item.planned_amount * 100);
    actual += Math.round(item.amount * 100);
    compared++;
  }
  return { plan: compared ? plan / 100 : null, actual: actual / 100, amount: (plan - actual) / 100, compared, total: items.length };
}

// Preserve the public savings result for existing callers.
export function savings(items: Parameters<typeof compareExpenses>[0]) {
  const { amount, compared, total } = compareExpenses(items);
  return { amount, compared, total };
}

// Compare the current full amount with the immutable plan, always in kopecks.
export function expenseTone(item: {
  amount: number;
  planned_amount?: number | null;
}): "saving" | "overrun" | "neutral" {
  const difference = savings([item]).amount;
  return difference > 0 ? "saving" : difference < 0 ? "overrun" : "neutral";
}
