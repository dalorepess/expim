import pytest
from fastapi.testclient import TestClient

from backend import main


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DB", tmp_path / "test.db")
    with TestClient(main.app) as client:
        yield client


def test_reconcile_fifo_and_expenses(api):
    data = api.get("/api/report").json()
    sales = data["sales"]
    assert [s["profit"] for s in sales] == [65000, 20000, 76000]
    assert [line["price"] for line in sales[0]["lots"]] == [80000, 100000]
    assert [
        sum(s[k] for s in sales) for k in ("revenue", "cost", "expenses", "profit")
    ] == [690000, 400000, 129000, 161000]
    assert sum(r["balance"] * r["price"] for r in data["lots"]) == 280000


def test_period_keeps_opening_lots_and_excludes_future_sales(api):
    data = api.get("/api/report?start=2026-12-06&end=2026-12-06").json()
    assert len(data["sales"]) == 1
    assert data["sales"][0]["cost"] == 100000
    assert sum(r["balance"] * r["price"] for r in data["lots"]) == 400000


def test_backdated_entry_and_atomic_rollback(api):
    op = {
        "kind": "receipt",
        "day": "2026-12-02",
        "product": 1,
        "qty": 1,
        "price": 90000,
    }
    assert api.post("/api/operations", json=op).status_code == 201
    snapshot = api.get("/api/report").json()
    assert snapshot["sales"][0]["profit"] == 75000
    # This sale fits on the 4th but would invalidate the sale on the 6th.
    op.update(kind="sale", day="2026-12-04", market="WB", qty=3)
    assert api.post("/api/operations", json=op).status_code == 409
    assert api.get("/api/report").json() == snapshot
    op.update(qty=1, price=100001, ads=1)
    assert api.post("/api/operations", json=op).status_code == 201
    assert api.get("/api/report").json()["sales"][0]["profit"] == 20000
