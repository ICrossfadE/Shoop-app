import { formatExpenseMonth, type ExpenseMonth } from "@/lib/expenses";
import { compareExpenses } from "@/lib/money";
import ExpenseComparison from "./ExpenseComparison";

// Present comparable monthly amounts within the expense overview.
export default function PlanActualSummary({ month, data }: {
  month: string;
  data?: ExpenseMonth | null;
}) {
  const comparison = data && compareExpenses(data.items);
  const heading = (
    <div className="expense-card-heading">
      <h2>План і факт</h2>
      <span className="expense-period">{formatExpenseMonth(month)}</span>
    </div>
  );
  const content = <>
    {heading}
    {comparison && data ? <>
      <p className="text-sm text-muted">Порівняно {comparison.compared} із {comparison.total} покупок</p>
      <ExpenseComparison item={{ amount: comparison.actual, planned_amount: comparison.plan }} />
    </> : <p className="text-sm text-muted">Завантажуємо статистику поточного місяця…</p>}
  </>;
  return <section className="savings-summary">{content}</section>;
}
