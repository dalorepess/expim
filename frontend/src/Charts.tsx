import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { fees, rub, rate, short, total, type Sale } from "./model";

export function Charts({
  sales,
  open,
}: {
  sales: Sale[];
  open: (name: string, rows: Sale[]) => void;
}) {
  const sums = total(sales);
  const days = [...new Set(sales.map((s) => s.day))].map((day) => ({
    day,
    ...total(sales.filter((s) => s.day === day)),
  }));
  const slices = fees.map(([key, name, color]) => ({
    name,
    value: sums[key],
    color,
  }));
  return (
    <section className="charts">
      <article>
        <div className="line">
          <h2>Динамика продаж</h2>
          <div className="legend">
            <span>
              <i />
              Выручка
            </span>
            <span>
              <i />
              Прибыль
            </span>
          </div>
        </div>
        {days.length ? (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart
              data={days}
              margin={{ top: 15, left: 0, right: 4, bottom: 0 }}
              barGap={5}
              barCategoryGap="23%"
            >
              <CartesianGrid
                vertical={false}
                strokeDasharray="4 4"
                stroke="var(--line)"
              />
              <XAxis
                dataKey="day"
                tickFormatter={short}
                tickMargin={10}
                axisLine={false}
                tickLine={false}
                minTickGap={18}
              />
              <YAxis
                width={63}
                tickFormatter={rub}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "#f4f6fb" }}
                formatter={(v) => rub(Number(v))}
                labelFormatter={(s) => short(String(s))}
              />
              {(["revenue", "profit"] as const).map((field, i) => (
                <Bar
                  key={field}
                  dataKey={field}
                  name={i ? "Прибыль" : "Выручка"}
                  fill={i ? "#12b39c" : "#4969ee"}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive={false}
                  onClick={(_, idx) =>
                    open(
                      short(days[idx].day),
                      sales.filter((s) => s.day === days[idx].day),
                    )
                  }
                  cursor="pointer"
                >
                  {days.map((row) => (
                    <Cell
                      key={row.day}
                      fill={
                        row[field] < 0 ? "#df5366" : i ? "#12b39c" : "#4969ee"
                      }
                    />
                  ))}
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="empty">За период нет продаж</p>
        )}
      </article>
      <article>
        <div className="line">
          <h2>Структура расходов</h2>
          <small>Без закупок</small>
        </div>
        <div className="breakdown">
          <div className="donut">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={
                    sums.expenses ? slices : [{ value: 1, color: "#edf0f7" }]
                  }
                  dataKey="value"
                  startAngle={90}
                  endAngle={-270}
                  innerRadius="74%"
                  outerRadius="98%"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {(sums.expenses ? slices : [{ color: "#edf0f7" }]).map(
                    (s) => (
                      <Cell key={s.color} fill={s.color} />
                    ),
                  )}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div>
              <small>Всего</small>
              <strong>{rub(sums.expenses)}</strong>
            </div>
          </div>
          <div className="feeList">
            {slices.map((s, i) => (
              <button
                key={s.name}
                onClick={() =>
                  open(
                    s.name,
                    sales.filter((row) => row[fees[i][0]] > 0),
                  )
                }
              >
                <span>
                  <i style={{ background: s.color }} />
                  {s.name}
                </span>
                <b>{rub(s.value)}</b>
                <small>{rate(s.value, sums.expenses)}</small>
              </button>
            ))}
          </div>
        </div>
      </article>
    </section>
  );
}
