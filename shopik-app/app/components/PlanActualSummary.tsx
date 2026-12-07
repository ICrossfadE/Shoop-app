import { IconChevronRight } from "@tabler/icons-react";
import { formatExpenseMonth, type ExpenseMonth } from "@/lib/expenses";
import { compareExpenses } from "@/lib/money";
import AnimatedNumber from "./AnimatedNumber";
import ExpenseComparison from "./ExpenseComparison";
import ScreenLink from "./ScreenLink";

// The overview and detail page present exactly the same comparable amounts.
export default function PlanActualSummary({ month, data, href, detail = false }: {
  month: string;
  data?: ExpenseMonth | null;
  href?: string;
  detail?: boolean;
}) {
  const comparison = data && compareExpenses(data.items);
  const heading = (
    <div className="expense-card-heading">
      <h2>{detail ? "Підсумок місяця" : "План і факт"}</h2>
      <span className="expense-period">{formatExpenseMonth(month)}</span>
      {href && <IconChevronRight size={19} aria-hidden="true" />}
    </div>
  );
  const content = <>
    {heading}
    {comparison && data ? <>
      <p className="text-sm text-muted">Порівняно {comparison.compared} із {comparison.total} покупок</p>
      <ExpenseComparison item={{ amount: comparison.actual, planned_amount: comparison.plan }} />
      {detail && <p className="year-selected"><span>Усі витрати за місяць</span><strong><AnimatedNumber value={data.total} /></strong></p>}
    </> : <p className="text-sm text-muted">Відкрити статистику поточного місяця</p>}
  </>;
  return href
    ? <ScreenLink href={href} className="savings-summary plan-actual-link" aria-label={`План і факт · ${formatExpenseMonth(month)}`}>{content}</ScreenLink>
    : <section className="savings-summary">{content}</section>;
}
