"use client";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { formatExpenseMonth, type ExpenseYearMonth } from "@/lib/expenses";
import { formatMoney } from "@/lib/money";
import { listCache } from "@/lib/use-list";
import AnimatedNumber from "./AnimatedNumber";

const months = ["Січ", "Лют", "Бер", "Кві", "Тра", "Чер", "Лип", "Сер", "Вер", "Жов", "Лис", "Гру"];

// Real buttons make the chart usable without a pointer; the list uses the same data.
export default function ExpenseYear({ workspaceId, userId, tagFilter, month, generation, onMonthChange, afterChart }: {
  workspaceId: string;
  userId: string;
  tagFilter: string;
  month: string;
  generation: number;
  onMonthChange: (month: string) => void;
  afterChart: ReactNode;
}) {
  const year = month.slice(0, 4);
  const router = useRouter();
  const [result, setResult] = useState<{ generation: number; rows?: ExpenseYearMonth[] }>({ generation: -1 });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    const params = new URLSearchParams(tagFilter);
    params.set("workspace", workspaceId);
    params.set("year", year);
    async function load() {
      try {
        const response = await fetch(`/api/expense-year?${params}`, { signal: request.signal, cache: "no-store" });
        if (request.signal.aborted || listCache.owner !== userId) return;
        if (response.status === 401 || response.status === 403) {
          setResult({ generation });
          await listCache.clear();
          router.replace("/login");
          return;
        }
        if (!response.ok) throw new Error("Annual totals unavailable");
        const rows: ExpenseYearMonth[] = await response.json();
        if (!request.signal.aborted && listCache.owner === userId) setResult({ generation, rows });
      } catch {
        if (!request.signal.aborted) setResult({ generation });
      }
    }
    void load();
    return () => request.abort();
  }, [workspaceId, userId, year, tagFilter, generation, attempt, router]);

  const rows = result.rows;
  const selected = rows?.find((row) => row.month === month);
  const maximum = Math.max(1, ...(rows ?? []).map((row) => row.total));
  return (<>
    <section className="redesign-panel year-panel" aria-label="Витрати за місяцями">
      <div className="expense-card-heading"><h2>Витрати за місяцями</h2><span className="expense-period">{year}</span></div>
      {result.generation !== generation && <p role="status" className="text-sm text-muted">Завантажуємо річні витрати…</p>}
      {!rows && result.generation === generation && <p role="alert">Не вдалося завантажити річні витрати. <button type="button" className="underline" onClick={() => { setResult({ generation: -1 }); setAttempt(attempt + 1); }}>Спробувати знову</button></p>}
      {rows && <>
        <div className="year-chart" role="group" aria-label="Помісячна діаграма">
          {rows.map((row, index) => <button key={row.month} type="button" aria-pressed={row.month === month} aria-label={`${formatExpenseMonth(row.month)} · ${formatMoney(row.total)}`} onClick={() => onMonthChange(row.month)}>
            <span className="year-chart-column" aria-hidden="true"><span style={{ "--bar-height": `${row.total / maximum * 100}%` } as CSSProperties} /></span>
            <span aria-hidden="true">{months[index]}</span>
          </button>)}
        </div>
        {selected && <p className="year-selected"><span>{formatExpenseMonth(month)}</span><strong><AnimatedNumber value={selected.total} /></strong></p>}
      </>}
    </section>
    {afterChart}
    {rows && <section className="redesign-panel year-totals" aria-labelledby="year-totals-title">
      <h2 id="year-totals-title">Помісячні суми</h2>
      <ul>{[...rows].reverse().map((row) => <li key={row.month}><button type="button" aria-pressed={row.month === month} onClick={() => onMonthChange(row.month)}><span>{formatExpenseMonth(row.month)}</span><strong>{formatMoney(row.total)}</strong></button></li>)}</ul>
    </section>}
  </>);
}
