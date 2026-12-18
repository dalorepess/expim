import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  LayoutDashboard,
  Package,
  Plus,
  RotateCcw,
  ShoppingCart,
  Truck,
  Wallet,
  ChartNoAxesCombined,
  Percent,
  ReceiptText,
  Boxes,
} from "lucide-react";
import {
  api,
  rub,
  rate,
  date,
  total,
  stock,
  fees,
  type Sale,
  type Report,
  type Page,
  type Period,
} from "./model";
import { Dates, Modal, Operation } from "./Forms";
import { Charts } from "./Charts";
import "./style.css";

const pages = [
  ["Обзор", LayoutDashboard],
  ["Продажи", ShoppingCart],
  ["Поступления", Truck],
  ["Остатки", Boxes],
] as const;
type Overlay = "add" | "dates" | "reset" | { title: string; rows: Sale[] };
const market = (m: string) => (m === "WB" ? "Wildberries" : m);

function Detail({
  rows,
  data,
  title,
}: {
  rows: Sale[];
  data: Report;
  title: string;
}) {
  const t = total(rows);
  const fee = fees.find(([, label]) => title === label);
  return (
    <>
      {fee && (
        <h3>
          {title} за период · {rub(t[fee[0]])}
        </h3>
      )}
      <div className="equation">
        {rub(t.revenue)} − {rub(t.cost)} − {rub(t.expenses)} ={" "}
        <b>{rub(t.profit)}</b>
        <small>Выручка − себестоимость − расходы = прибыль</small>
      </div>
      <p>
        Маржинальность {rate(t.profit, t.revenue)} · прибыль / выручка × 100%
      </p>
      {rows.map((s) => (
        <section className="detail" key={s.id}>
          <div className="line">
            <strong>
              №{s.id} · {data.products[s.product]} · {s.market}
            </strong>
            <small>{date(s.day)}</small>
          </div>
          <div className="line">
            Выручка · {s.qty} × {rub(s.price)}
            <b>{rub(s.revenue)}</b>
          </div>
          <div className="line">
            Себестоимость FIFO<b>{rub(s.cost)}</b>
          </div>
          {s.lots.map((l) => (
            <div className="line indent" key={l.receipt}>
              Партия №{l.receipt} от {date(l.day)}
              <span>
                {l.qty} × {rub(l.price)}
              </span>
            </div>
          ))}
          <div className="line">
            Расходы<b>{rub(s.expenses)}</b>
          </div>
          {fees.map(([key, title]) => (
            <div className="line indent" key={key}>
              {title}
              <span>{rub(s[key])}</span>
            </div>
          ))}
          <div className="line result">
            Прибыль<b>{rub(s.profit)}</b>
          </div>
        </section>
      ))}
      {!rows.length && <p>Нет операций за выбранный период</p>}
    </>
  );
}

function App() {
  const [data, setData] = useState<Report>();
  const [page, setPage] = useState<Page>("Обзор");
  const [group, setGroup] = useState<"product" | "market">("product");
  const [modal, setModal] = useState<Overlay | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [period, setPeriod] = useState<Period | null>(null);
  const serial = useRef(0);
  async function load(range: Period | null) {
    const id = ++serial.current;
    setError("");
    try {
      const response = await api(
        "report" + (range ? "?" + new URLSearchParams(range) : ""),
      );
      if (id === serial.current) {
        setData(response);
        setPeriod(range);
      }
    } catch {
      if (id === serial.current)
        setError("Не удалось обновить отчёт. Проверьте подключение к серверу.");
    }
  }
  useEffect(() => {
    load(null);
  }, []);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => setNotice(""), 4200);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  const open = (title: string, rows: Sale[]) => setModal({ title, rows });
  const close = () => setModal(null);
  const failure = error && (
    <div className="alert" role="alert">
      {error}
      <button onClick={() => load(period)}>Повторить</button>
    </div>
  );
  if (!data) return <main>{failure || "Загрузка отчёта…"}</main>;
  const { sales, lots, products } = data;
  const t = total(sales),
    balance = stock(lots);
  const metrics = [
    [
      "Прибыль",
      rub(t.profit),
      "После себестоимости и расходов",
      ChartNoAxesCombined,
    ],
    ["Выручка", rub(t.revenue), "Продано " + t.qty + " шт.", Wallet],
    [
      "Расходы",
      rub(t.expenses),
      t.revenue
        ? rate(t.expenses, t.revenue) + " от выручки"
        : "Без себестоимости",
      ReceiptText,
    ],
    ["Маржинальность", rate(t.profit, t.revenue), "Прибыль / выручка", Percent],
    [
      "В остатках",
      rub(balance.value),
      balance.qty + " шт. на " + date(data.end),
      Package,
    ],
  ] as const;
  const groups = group === "product" ? Object.keys(products) : ["Ozon", "WB"];
  function finish(day: string) {
    close();
    const outside = period && (day < period.start || day > period.end);
    load(outside ? null : period);
    setNotice(
      outside
        ? "Операция сохранена. Показан весь период"
        : "Операция сохранена",
    );
    setPage("Обзор");
  }
  async function reset() {
    try {
      await api("reset?confirm=demo", {});
      setPage("Обзор");
      load(null);
      setNotice("Исходные данные восстановлены");
    } catch {
      setError("Не удалось восстановить данные");
    }
    close();
  }
  const overview = page === "Обзор";
  const inventory = page === "Остатки";
  const entries = lots.filter((l) =>
    inventory ? l.balance > 0 : l.day >= data.start,
  );
  return (
    <>
      <header>
        <div className="shell">
          <div className="brand">
            <img src="/mark.svg" alt="" />
            EXPIM
          </div>
          <nav>
            {pages.map(([name, Icon]) => (
              <button
                key={name}
                aria-pressed={page === name}
                onClick={() => setPage(name)}
              >
                <Icon size={17} />
                {name}
              </button>
            ))}
          </nav>
          <button
            className="demo"
            title="Восстановить исходные данные"
            onClick={() => setModal("reset")}
          >
            <i />
            Демо-данные
            <RotateCcw size={15} />
          </button>
        </div>
      </header>
      <main className="shell">
        <div className="head">
          <h1>{overview ? "Финансовый обзор" : page}</h1>
          <div className="actions">
            <button className="period" onClick={() => setModal("dates")}>
              <CalendarDays size={17} />
              {date(data.start)} — {date(data.end)}
              <ChevronDown size={16} />
            </button>
            <button className="primary" onClick={() => setModal("add")}>
              <Plus size={19} />
              <span>
                Добавить<span className="wide"> операцию</span>
              </span>
            </button>
          </div>
        </div>
        {failure}
        <section className="metrics">
          {metrics.map(([label, value, hint, Icon], i) => (
            <button
              key={label}
              onClick={() =>
                i === 4 ? setPage("Остатки") : open(label, sales)
              }
            >
              <span>
                <Icon size={17} />
                {label}
                <ArrowUpRight size={15} />
              </span>
              <strong className={i === 0 && t.profit < 0 ? "negative" : ""}>
                {value}
              </strong>
              <small>{hint}</small>
            </button>
          ))}
        </section>
        {overview && (
          <>
            <Charts sales={sales} open={open} />
            <article className="table summary">
              <div className="line">
                <h2>Эффективность</h2>
                <div className="tabs">
                  <button
                    aria-pressed={group === "product"}
                    onClick={() => setGroup("product")}
                  >
                    По товарам
                  </button>
                  <button
                    aria-pressed={group === "market"}
                    onClick={() => setGroup("market")}
                  >
                    По площадкам
                  </button>
                </div>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{group === "product" ? "Товар" : "Площадка"}</th>
                      <th>Продано</th>
                      <th>Выручка</th>
                      <th>Себестоимость</th>
                      <th>Расходы</th>
                      <th>Прибыль</th>
                      <th>Маржа</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {groups.map((id, i) => {
                      const rows = sales.filter((s) => String(s[group]) === id);
                      const a = total(rows),
                        name = group === "product" ? products[id] : market(id);
                      return (
                        <tr key={id} onClick={() => open(name, rows)}>
                          <td>
                            <button className="item">
                              <span className={"chip c" + i}>
                                {group === "product"
                                  ? name.slice(-1)
                                  : id.slice(0, 2)}
                              </span>
                              {name}
                            </button>
                          </td>
                          <td>{a.qty} шт.</td>
                          <td>{rub(a.revenue)}</td>
                          <td>{rub(a.cost)}</td>
                          <td>{rub(a.expenses)}</td>
                          <td
                            className={a.profit < 0 ? "negative" : "positive"}
                          >
                            {rub(a.profit)}
                          </td>
                          <td>
                            <span
                              className={a.profit < 0 ? "badge loss" : "badge"}
                            >
                              {rate(a.profit, a.revenue)}
                            </span>
                          </td>
                          <td>
                            <ChevronRight size={16} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </article>
          </>
        )}
        {inventory && (
          <section className="balances">
            {Object.entries(products).map(([id, title]) => {
              const item = stock(lots.filter((l) => l.product === Number(id)));
              return (
                <article className="line" key={id}>
                  <b>{title}</b>
                  <span>
                    {item.qty} шт. · {rub(item.value)}
                  </span>
                </article>
              );
            })}
          </section>
        )}
        {page === "Продажи" && (
          <article className="table">
            <div className="line">
              <h2>Продажи за период</h2>
              <small>Нажмите на строку для разбора FIFO</small>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Дата</th>
                    <th>Площадка</th>
                    <th>Товар</th>
                    <th>Количество</th>
                    <th>Цена</th>
                    <th>Выручка</th>
                    <th>FIFO</th>
                    <th>Расходы</th>
                    <th>Прибыль</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {sales.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => open("Продажа №" + s.id, [s])}
                    >
                      <td>
                        <button>{date(s.day)}</button>
                      </td>
                      <td>{s.market}</td>
                      <td>
                        {products[s.product]} · {s.sku}
                      </td>
                      <td>{s.qty}</td>
                      <td>{rub(s.price)}</td>
                      <td>{rub(s.revenue)}</td>
                      <td>{rub(s.cost)}</td>
                      <td>{rub(s.expenses)}</td>
                      <td>{rub(s.profit)}</td>
                      <td>
                        <ChevronRight size={16} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!sales.length && <p className="empty">Нет продаж за период</p>}
          </article>
        )}
        {(inventory || page === "Поступления") && (
          <article className="table">
            <div className="line">
              <h2>
                {inventory
                  ? "Остатки на " + date(data.end)
                  : "Поступления за период"}
              </h2>
              <small>Общий склад Ozon и WB</small>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Партия</th>
                    <th>Дата поступления</th>
                    <th>Товар</th>
                    <th>Поступило</th>
                    <th>Цена закупки</th>
                    <th>Осталось</th>
                    <th>{inventory ? "Стоимость остатка" : "Сумма закупки"}</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((l) => (
                    <tr key={l.id}>
                      <td>№{l.id}</td>
                      <td>{date(l.day)}</td>
                      <td>{products[l.product]}</td>
                      <td>{l.qty} шт.</td>
                      <td>{rub(l.price)}</td>
                      <td>{l.balance} шт.</td>
                      <td>{rub(l.price * (inventory ? l.balance : l.qty))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!entries.length && <p className="empty">Нет партий</p>}
          </article>
        )}
        <footer>
          <span>FIFO · Все суммы в рублях</span>
          <span>Без налогов и общехозяйственных расходов</span>
        </footer>
      </main>
      {modal && (
        <Modal
          close={close}
          title={
            typeof modal === "object"
              ? modal.title
              : modal === "dates"
                ? "Отчётный период"
                : modal === "add"
                  ? "Новая операция"
                  : "Восстановить демо-данные?"
          }
        >
          {modal === "dates" ? (
            <Dates
              data={data}
              apply={(p) => {
                close();
                load(p);
              }}
            />
          ) : modal === "add" ? (
            <Operation
              data={data}
              receipt={page === "Поступления"}
              finish={finish}
            />
          ) : modal === "reset" ? (
            <>
              <p>
                Все добавленные операции будут удалены. Останутся только три
                исходных поступления и три продажи.
              </p>
              <div className="actions">
                <button onClick={close}>Отмена</button>
                <button className="primary" onClick={reset}>
                  Восстановить
                </button>
              </div>
            </>
          ) : (
            <Detail data={data} rows={modal.rows} title={modal.title} />
          )}
        </Modal>
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
