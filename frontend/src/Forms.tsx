import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import { X } from "lucide-react";
import { api, fees, type Report, type Period } from "./model";

export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="inner">
        <div className="line">
          <h2>{title}</h2>
          <button aria-label="Закрыть" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Dates({
  data,
  apply,
}: {
  data: Report;
  apply: (period: Period | null) => void;
}) {
  const [start, setStart] = useState(data.start);
  const [end, setEnd] = useState(data.end);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        apply({ start, end });
      }}
    >
      <div className="pair">
        <label>
          С
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            required
          />
        </label>
        <label>
          По включительно
          <input
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            required
          />
        </label>
      </div>
      <p>
        Продажи и расходы — за период. Остатки — на конец последнего дня с
        учётом всей истории.
      </p>
      {start > end && <p role="alert">Начало периода позже окончания</p>}
      <div className="actions">
        <button type="button" onClick={() => apply(null)}>
          Весь период
        </button>
        <button className="primary" disabled={start > end}>
          Применить
        </button>
      </div>
    </form>
  );
}

function money(name: string, title: string, optional = false) {
  return (
    <label key={name}>
      {title}, ₽
      <input
        name={name}
        type="number"
        inputMode="decimal"
        min="0"
        max="1000000"
        step="0.01"
        placeholder="0,00"
        required={!optional}
      />
    </label>
  );
}

export function Operation({
  data,
  receipt,
  finish,
}: {
  data: Report;
  receipt: boolean;
  finish: (day: string) => void;
}) {
  const [sale, setSale] = useState(!receipt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const cents = (k: string) => Math.round(Number(f.get(k)) * 100);
    const day = String(f.get("day"));
    setBusy(true);
    try {
      await api("operations", {
        kind: sale ? "sale" : "receipt",
        product: Number(f.get("product")),
        day,
        qty: Number(f.get("qty")),
        price: cents("price"),
        ...(sale
          ? {
              market: f.get("market"),
              commission: cents("commission"),
              shipping: cents("shipping"),
              ads: cents("ads"),
            }
          : {}),
      });
      finish(day);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <div className="tabs">
        {["Продажа", "Поступление"].map((name, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={i === 0 ? sale : !sale}
            onClick={() => {
              setSale(i === 0);
              setError("");
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="pair">
        <label>
          Дата
          <input name="day" type="date" required defaultValue={data.end} />
        </label>
        <label>
          Товар
          <select name="product">
            {Object.entries(data.products).map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Количество, шт.
          <input
            name="qty"
            type="number"
            min={1}
            max={100000}
            required
            defaultValue={1}
          />
        </label>
        {money("price", sale ? "Цена продажи за шт." : "Цена закупки за шт.")}
      </div>
      {sale && (
        <>
          <label>
            Площадка
            <select name="market">
              <option>Ozon</option>
              <option value="WB">Wildberries</option>
            </select>
          </label>
          <small>Расходы на всю продажу</small>
          <div className="triple">
            {fees.map(([key, title]) => money(key, title, true))}
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {busy ? "Сохранение…" : "Сохранить и пересчитать"}
      </button>
    </form>
  );
}
