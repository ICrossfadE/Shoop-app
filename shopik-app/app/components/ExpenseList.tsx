"use client";
import { expenseTone } from "@/lib/money";
import ExpenseComparison from "./ExpenseComparison";
import { canDeleteExpense } from "@/lib/permissions";

import { mutateProduct } from "@/lib/mutate-product";
import { useSearchParams } from "next/navigation";
import { currentKyivMonth, formatExpenseMonth, isExpenseMonth } from "@/lib/expenses";
import { readTagFilter } from "@/lib/tags";
import { useList, navigateList } from "@/lib/use-list";
import type { ListData, ListFilter } from "@/lib/list-model";
import type { Tag } from "@/lib/tags";
import type { Category } from "@/lib/categories";
import ExpenseChart from "./ExpenseChart";
import { useState, useSyncExternalStore } from "react";
import type { Expense } from "@/lib/expenses";
import OrderCard from "./OrderCard";
import ExpensePriceDialog from "./ExpensePriceDialog";
import TagFilter from "./TagFilter";
import ExpenseYear from "./ExpenseYear";
import PlanActualSummary from "./PlanActualSummary";
import ScreenLink from "./ScreenLink";

// Refresh the calendar period when the tab stays open past Kyiv midnight.
function subscribeToMonth(update: () => void) {
  const timer = window.setInterval(update, 30_000);
  window.addEventListener("focus", update);
  document.addEventListener("visibilitychange", update);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", update);
    document.removeEventListener("visibilitychange", update);
  };
}

// A historical overview loads the current card without replacing its selected month.
function CurrentMonthCard({ userId, workspaceId, membershipVersion, filter }: {
  userId: string;
  workspaceId: string;
  membershipVersion?: string;
  filter: ListFilter;
}) {
  const query = useList(userId, workspaceId, filter, filter, undefined, membershipVersion);
  return <PlanActualSummary month={filter.month} data={query.data?.expenses} />;
}

// Month, rows and totals switch as one keyed snapshot, never mixing filters.
export default function ExpenseList({
  membershipVersion,
  userId,
  workspace,
  categories,
  tags,
  initialFilter,
  initial,
  loadError,
}: {
  membershipVersion?: string;
  userId: string;
  workspace: { workspace_id: string; workspace_name: string };
  categories: Category[];
  tags: Tag[];
  initialFilter: ListFilter;
  initial?: ListData;
  loadError: boolean;
}) {
  const params = useSearchParams();
  const [editing, setEditing] = useState<{
    expense: Expense;
    trigger: HTMLElement;
  } | null>(null);
  const currentMonth = useSyncExternalStore(subscribeToMonth, currentKyivMonth, currentKyivMonth);
  const requestedMonth = params.get("month");
  const month = isExpenseMonth(requestedMonth) ? requestedMonth : currentMonth;
  const view = params.get("view") === "year" ? "year" : "categories";
  const selectedTags = readTagFilter(params.getAll("tag"));
  const invalidTags =
    selectedTags === null ||
    selectedTags.some((id) => !tags.some((tag) => tag.id === id));
  const filter: ListFilter = { kind: "expenses", category: "", month, tags: selectedTags ?? [] };
  const query = useList(
    userId,
    workspace.workspace_id,
    filter,
    initialFilter,
    initial,
    membershipVersion,
  );
  const data = invalidTags ? null : query.data?.expenses;
  const error = invalidTags || (!data && (loadError || !!query.error));
  const tagParams = new URLSearchParams();
  (selectedTags ?? []).forEach((tag) => tagParams.append("tag", tag));
  const tagFilter = tagParams.toString();
  // Archive navigation preserves tags and the overview selected by the user.
  function overviewHref(nextView: typeof view, nextMonth = month) {
    const next = new URLSearchParams(params.toString());
    next.set("view", nextView);
    next.set("month", nextMonth);
    return `/expenses?${next}`;
  }
  function remove(id: string, name: string) {
    if (window.confirm("Видалити «" + name + "» разом із витратою?"))
      void mutateProduct(
        query.scope,
        workspace.workspace_id,
        id,
        "delete",
        name,
        true,
      );
  }
  const authors = new Map(
    (query.data?.authors ?? []).map((author) => [author.product_id, author]),
  );
  const currentCard = invalidTags ? null : month === currentMonth
    ? <PlanActualSummary month={currentMonth} data={data} />
    : <CurrentMonthCard userId={userId} workspaceId={workspace.workspace_id} membershipVersion={membershipVersion} filter={{ ...filter, month: currentMonth }} />;
  return (
    <div className="flex flex-1 flex-col bg-page text-foreground">
      {/* Shared authenticated navigation. */}
      <main className="app-main mobile-main expense-main space-y-4">
        <h1 className="font-semibold">Витрати</h1>
        <nav className="expense-tabs" aria-label="Огляди витрат">
          <ScreenLink href={overviewHref("year")} aria-current={view === "year" ? "page" : undefined}>За рік</ScreenLink>
          <ScreenLink href={overviewHref("categories")} aria-current={view === "categories" ? "page" : undefined}>За категоріями</ScreenLink>
        </nav>

        {query.error && (
          <p role="alert">
            {query.error}{" "}
            <button onClick={query.retry}>Спробувати знову</button>
          </p>
        )}
        {data && query.loading && <p role="status">Оновлюємо витрати…</p>}
        {query.pending.length > 0 && (
          <p role="status">Зберігається… Підсумки попередні.</p>
        )}
        {/* Changing the month retains all tag filters, including before hydration. */}
        <form
          className="expense-time-filter grid grid-cols-1 items-end gap-2"
          action="/expenses"
          onSubmit={(event) => {
            event.preventDefault();
            const value = new FormData(event.currentTarget).get("month");
            if (isExpenseMonth(value)) navigateList(overviewHref(view, value));
          }}
        >
          <input type="hidden" name="view" value={view} />
          {(selectedTags ?? []).map((id) => (
            <input key={id} type="hidden" name="tag" value={id} />
          ))}
          {selectedTags === null && (
            <input type="hidden" name="tag" value="invalid" />
          )}
          <div>
            <label htmlFor="expense-month" className="block">
              Місяць і рік
            </label>
            <input
              key={month}
              id="expense-month"
              name="month"
              type="month"
              min="1000-01"
              max="9999-12"
              defaultValue={month}
              required
              className="mt-1 rounded border border-line bg-surface px-3 py-2 w-full text-sm text-foreground placeholder:text-muted focus:border-primary focus:ring focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
          <button className="rounded button-primary px-4 py-2">Показати</button>
        </form>
        <div className="expense-layout">
          <aside>
            {" "}
            <TagFilter
              tags={tags}
              selected={selectedTags ?? []}
              action="/expenses"
              preserved={{ name: "month", value: month }}
            />
          </aside>
          <div className="shopping-content space-y-6">
            {view === "year" && !invalidTags && <ExpenseYear
              key={`${query.scope}:${month.slice(0, 4)}:${tagFilter}`}
              workspaceId={workspace.workspace_id}
              userId={userId}
              month={month}
              tagFilter={tagFilter}
              generation={query.generation}
              onMonthChange={(next) => navigateList(overviewHref("year", next))}
              afterChart={currentCard}
            />}
            {view === "categories" && <>
              {data && <ExpenseChart data={data} categories={categories} filtered={!!selectedTags?.length} month={month} />}
              {currentCard}
            </>}
            {error || !data ? (
              <section
                role="alert"
                className="rounded bg-danger-surface p-4 text-danger"
              >
                <p>
                  {invalidTags
                    ? "Один із тегів недоступний. Скиньте фільтр."
                    : query.loading
                      ? "Завантажуємо витрати…"
                      : "Не вдалося завантажити витрати."}
                </p>
                <button onClick={query.retry}>Спробувати знову</button>
              </section>
            ) : (
              <>
                {month !== currentMonth && <PlanActualSummary month={month} data={data} />}
                {/* Current product tags are shown alongside immutable completion snapshots. */}
                <section aria-labelledby="expense-history">
                  <h2
                    id="expense-history"
                    className="mb-3 text-lg font-semibold"
                  >
                    Покупки · {formatExpenseMonth(month)}
                  </h2>
                  {!data.items.length && <p className="text-muted">За цей період покупок немає.</p>}
                  <ul className="product-rows">
                    {data.items.map((expense) => (
                      <li key={expense.id}>
                        <OrderCard
                          expense
                          priceTone={expenseTone(expense)}
                          canManage={canDeleteExpense(userId, expense)}
                          pending={query.pending.some(
                            (operation) => operation.id === expense.product_id,
                          )}
                          product={{
                            id: expense.product_id,
                            workspace_id: expense.workspace_id,
                            created_by: expense.created_by ?? "",
                            category_id: expense.category_id,
                            name: expense.name,
                            description: "",
                            price: expense.amount,
                            currency: expense.currency,
                            status: "completed",
                            created_at: expense.occurred_at,
                            updated_at: expense.occurred_at,
                            tags: expense.tags ?? [],
                          }}
                          author={
                            expense.author ?? authors.get(expense.product_id)
                          }
                          onEdit={(trigger) => setEditing({ expense, trigger })}
                          onStatus={() => {}}
                          onDelete={() =>
                            remove(expense.product_id, expense.name)
                          }
                        />
                        <ExpenseComparison item={expense} compact />
                        {expense.archived && (
                          <span className="sr-only">Архівна покупка</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              </>
            )}
          </div>
        </div>
      </main>
      {editing && (
        <ExpensePriceDialog
          expense={editing.expense}
          trigger={editing.trigger}
          workspaceId={workspace.workspace_id}
          scope={query.scope}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
