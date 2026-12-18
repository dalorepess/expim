from collections import defaultdict, deque
from pathlib import Path

HERE = Path(__file__).parent
REPORT_SQL = (HERE / "report.sql").read_text()
FEES = ("commission", "shipping", "ads")


class Shortage(ValueError):
    pass


def rebuild(db):
    """Replay the entire ledger, including sales after a backdated insert."""
    db.execute("DELETE FROM allocation")
    lots = defaultdict(deque)
    events = db.execute("""
        SELECT day, 0 AS kind, id, product, qty FROM receipt
        UNION ALL
        SELECT s.day, 1, s.id, l.product, s.qty FROM sale s JOIN listing l ON s.listing=l.id
        ORDER BY day, kind, id
    """)
    for day, kind, key, product, qty in events:
        queue = lots[product]
        if kind == 0:
            queue.append([key, qty])
            continue
        remaining = qty
        while remaining:
            if not queue:
                title = db.execute(
                    "SELECT title FROM product WHERE id=?", (product,)
                ).fetchone()[0]
                raise Shortage(
                    f"{title} · {day[8:]}.{day[5:7]}.{day[:4]} для продажи №{key} "
                    f"не хватает {remaining} шт. Проверьте дату и количество."
                )
            lot = queue[0]
            take = min(remaining, lot[1])
            db.execute("INSERT INTO allocation VALUES (?,?,?)", (key, lot[0], take))
            remaining -= take
            lot[1] -= take
            if not lot[1]:
                queue.popleft()


def add_sale(db, day, listing, qty, price, amounts):
    key = db.execute(
        "INSERT INTO sale(day,listing,qty,price) VALUES (?,?,?,?)",
        (day, listing, qty, price),
    ).lastrowid
    db.executemany(
        "INSERT INTO expense VALUES (?,?,?)",
        [(key, kind, value) for kind, value in zip(FEES, amounts)],
    )
    return key


def seed(db):
    for table in ("allocation", "expense", "sale", "receipt", "listing", "product"):
        db.execute(f"DELETE FROM {table}")
    db.executemany("INSERT INTO product VALUES (?,?)", [(1, "Товар А"), (2, "Товар Б")])
    db.executemany(
        "INSERT INTO listing VALUES (?,?,?,?)",
        [
            (1, 1, "Ozon", "OZ-101"),
            (2, 1, "WB", "WB-201"),
            (3, 2, "Ozon", "OZ-102"),
            (4, 2, "WB", "WB-202"),
        ],
    )
    db.executemany(
        "INSERT INTO receipt(day,product,qty,price) VALUES (?,?,?,?)",
        [
            ("2026-12-01", 1, 1, 80000),
            ("2026-12-03", 1, 3, 100000),
            ("2026-12-04", 2, 5, 60000),
        ],
    )
    add_sale(db, "2026-12-05", 1, 2, 150000, (30000, 10000, 15000))
    add_sale(db, "2026-12-06", 2, 1, 150000, (15000, 5000, 10000))
    add_sale(db, "2026-12-07", 3, 2, 120000, (24000, 12000, 8000))
    rebuild(db)


def report(db, start, end):
    first, last = db.execute("""
        SELECT MIN(day), MAX(day) FROM (SELECT day FROM sale UNION ALL SELECT day FROM receipt)
    """).fetchone()
    start, end = start or min(first, end or first), end or max(last, start or last)
    params = {"start": start, "end": end}
    sales = [dict(row) for row in db.execute(REPORT_SQL, params)]
    allocations = defaultdict(list)
    for row in db.execute(
        """
        SELECT a.sale,a.receipt,r.day,a.qty,r.price FROM allocation a
        JOIN receipt r ON r.id=a.receipt JOIN sale s ON s.id=a.sale
        WHERE s.day BETWEEN :start AND :end ORDER BY r.day,r.id
    """,
        params,
    ):
        allocations[row["sale"]].append(dict(row))
    for sale in sales:
        sale["lots"] = allocations[sale["id"]]
    lots = [
        dict(row)
        for row in db.execute(
            """
        WITH used AS (
          SELECT a.receipt, SUM(a.qty) AS sold FROM allocation a JOIN sale s ON s.id=a.sale
          WHERE s.day<=:end GROUP BY a.receipt
        )
        SELECT r.*,r.qty-COALESCE(u.sold,0) AS balance FROM receipt r
        LEFT JOIN used u ON r.id=u.receipt WHERE r.day<=:end ORDER BY r.day,r.id
    """,
            params,
        )
    ]
    return {
        "start": start,
        "end": end,
        "first": first,
        "last": last,
        "sales": sales,
        "lots": lots,
        "products": dict(db.execute("SELECT id,title FROM product ORDER BY id")),
    }
