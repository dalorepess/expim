export type Lot = {
  id: number;
  day: string;
  product: number;
  price: number;
  qty: number;
  balance: number;
};
export type Sale = {
  id: number;
  day: string;
  market: string;
  sku: string;
  product: number;
  price: number;
  qty: number;
  revenue: number;
  cost: number;
  profit: number;
  expenses: number;
  commission: number;
  shipping: number;
  ads: number;
  lots: { receipt: number; day: string; qty: number; price: number }[];
};
export type Report = {
  start: string;
  end: string;
  first: string;
  last: string;
  products: Record<string, string>;
  sales: Sale[];
  lots: Lot[];
};
export type Period = { start: string; end: string };
export type Page = "Обзор" | "Продажи" | "Поступления" | "Остатки";
export const fees = [
  ["commission", "Комиссия", "#4465ed"],
  ["shipping", "Логистика", "#13b59e"],
  ["ads", "Реклама", "#f5ae45"],
] as const;
const number = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
export const rub = (v: number) => number.format(v / 100) + " ₽";
export const rate = (a: number, b: number) =>
  b ? number.format((a * 100) / b) + "%" : "—";
export const date = (d: string) => d.split("-").reverse().join(".");
export const short = (d: string) =>
  new Date(d + "T12:00").toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
  });
export const total = (rows: Sale[]) =>
  rows.reduce(
    (a, s) => ({
      revenue: a.revenue + s.revenue,
      profit: a.profit + s.profit,
      cost: a.cost + s.cost,
      expenses: a.expenses + s.expenses,
      qty: a.qty + s.qty,
      commission: a.commission + s.commission,
      shipping: a.shipping + s.shipping,
      ads: a.ads + s.ads,
    }),
    {
      revenue: 0,
      profit: 0,
      cost: 0,
      expenses: 0,
      qty: 0,
      commission: 0,
      shipping: 0,
      ads: 0,
    },
  );
export function stock(lots: Lot[]) {
  return lots.reduce(
    (acc, l) => ({
      qty: acc.qty + l.balance,
      value: acc.value + l.price * l.balance,
    }),
    { qty: 0, value: 0 },
  );
}
export async function api(path: string, body?: object) {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!res.ok) {
    const err = await res.json();
    throw Error(
      typeof err.detail === "string" ? err.detail : "Проверьте значения полей",
    );
  }
  return res.json();
}
