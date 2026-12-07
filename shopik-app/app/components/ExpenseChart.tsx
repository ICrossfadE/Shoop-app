"use client";
import AnimatedNumber from "./AnimatedNumber";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { formatExpenseMonth, type ExpenseMonth } from "@/lib/expenses";
import { expenseCategoryColor } from "@/lib/expense-chart";
import type { Category } from "@/lib/categories";
import CategoryVisual from "./CategoryVisual";
import type { CSSProperties } from "react";

const percent = new Intl.NumberFormat("uk-UA", { style: "percent", maximumFractionDigits: 1 });

// Summary and category chart share one server snapshot; totals stay outside the ring.
export default function ExpenseChart({
  data,
  categories,
  filtered,
  month,
}: {
  data: ExpenseMonth;
  categories: Category[];
  filtered: boolean;
  month: string;
}) {
  const byId = new Map(categories.map((category) => [category.id, category]));

  // History can include categories that are no longer in the workspace.
  function chartColor({ category_id, category_name }: ExpenseMonth["categories"][number]) {
    return byId.get(category_id)?.color ?? expenseCategoryColor(category_id, category_name);
  }

  const positive = data.categories.filter((category) => category.total > 0);
  const label = filtered ? "Відфільтрована сума" : "Загальна сума";
  return (
    <section
      className="expense-summary"
      aria-label={`Підсумок місяця ${month}`}
    >
      <div className="expense-card-heading">
        <h2>Розподіл витрат</h2>
        <span className="expense-period">{formatExpenseMonth(month)}</span>
      </div>
      {/* Full amounts live outside the ring at every width, including enlarged text. */}
      <div className="expense-chart-overview">
        <div className="expense-chart-total">
          <span className="text-sm text-muted">{label}</span>
          <strong>
            <AnimatedNumber value={data.total} />
          </strong>
        </div>
        <div className="donut">
          <div className="h-full" aria-hidden="true">
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              initialDimension={{ width: 300, height: 280 }}
            >
              <PieChart>
                <Pie
                  data={positive.length ? positive : [{ total: 1 }]}
                  dataKey="total"
                  innerRadius="72%"
                  outerRadius="95%"
                  stroke="var(--surface)"
                  strokeWidth={3}
                  isAnimationActive={false}
                >
                  {positive.length ? (
                    positive.map((category) => (
                      <Cell
                        key={`${category.category_id}:${category.category_name}`}
                        fill={chartColor(category)}
                      />
                    ))
                  ) : (
                    <Cell fill="var(--soft)" />
                  )}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      {/* Text remains accessible without hovering, including zero-value categories. */}
      <div>
        {!data.categories.length && (
          <p className="text-muted">
            Цього місяця витрат{filtered ? " із вибраними тегами" : ""} немає.
          </p>
        )}
        <ul className="space-y-4">
          {data.categories.map((category) => (
            <li
              key={`${category.category_id}:${category.category_name}`}
              className="expense-category"
              style={{ "--category-color": chartColor(category) } as CSSProperties}
            >
              <CategoryVisual category={byId.get(category.category_id) ?? { id: category.category_id }} />
              <span className="min-w-0 flex-1 break-words">
                {category.category_name}
                <small className="block text-muted">
                  <AnimatedNumber value={category.count} money={false} />{" "}
                  покупок
                </small>
              </span>
              <span className="expense-category-amount">
                <strong><AnimatedNumber value={category.total} /></strong>
                <small className="block text-muted">{percent.format(data.total ? category.total / data.total : 0)}</small>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
