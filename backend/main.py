import os
import sqlite3
from contextlib import asynccontextmanager, closing, contextmanager
from datetime import date
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from .ledger import HERE, Shortage, add_sale, rebuild, report, seed

DB = Path(os.getenv("EXPIM_DB", HERE.parent / "data/expim.db"))


@contextmanager
def transaction(write=False):
    with closing(sqlite3.connect(DB)) as db, db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        yield db


@asynccontextmanager
async def lifespan(app):
    DB.parent.mkdir(exist_ok=True, parents=True)
    with transaction(True) as db:
        db.executescript((HERE / "schema.sql").read_text())
        if not db.execute("SELECT 1 FROM product").fetchone():
            seed(db)
    yield


app = FastAPI(title="EXPIM", lifespan=lifespan)
Money = Annotated[int, Field(strict=True, ge=0, le=100_000_000)]


class Operation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["receipt", "sale"]
    day: date
    product: int = Field(strict=True, gt=0, le=2147483647)
    qty: int = Field(strict=True, gt=0, le=100000)
    price: Money
    market: Literal["Ozon", "WB"] | None = None
    commission: Money = 0
    shipping: Money = 0
    ads: Money = 0


@app.get("/api/report")
def summary(start: date | None = None, end: date | None = None):
    if start and end and start > end:
        raise HTTPException(422, "Дата начала позже даты окончания")
    with transaction() as db:
        return report(db, start and start.isoformat(), end and end.isoformat())


@app.post("/api/operations", status_code=201)
def create(op: Operation):
    with transaction(True) as db:
        if not db.execute("SELECT 1 FROM product WHERE id=?", (op.product,)).fetchone():
            raise HTTPException(422, "Неизвестный товар")
        amounts = (op.commission, op.shipping, op.ads)
        day = op.day.isoformat()
        if op.kind == "receipt":
            if op.market or any(amounts):
                raise HTTPException(
                    422, "Площадка и расходы применимы только к продажам"
                )
            key = db.execute(
                "INSERT INTO receipt(day,product,qty,price) VALUES (?,?,?,?)",
                (day, op.product, op.qty, op.price),
            ).lastrowid
        else:
            listing = db.execute(
                "SELECT id FROM listing WHERE product=? AND market=?",
                (op.product, op.market),
            ).fetchone()
            if not listing:
                raise HTTPException(422, "Нет связи товара с площадкой")
            key = add_sale(db, day, listing[0], op.qty, op.price, amounts)
        try:
            rebuild(db)
        except Shortage as exc:
            raise HTTPException(409, str(exc)) from exc
    return {"id": key}


@app.post("/api/reset")
def reset(confirm: Literal["demo"]):
    with transaction(True) as db:
        seed(db)
    return {"ok": True}


app.mount(
    "/",
    StaticFiles(directory=HERE.parent / "frontend/dist", html=True, check_dir=False),
)
