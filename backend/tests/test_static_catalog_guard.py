"""Regression guard: the live server must never rewrite the static GitHub Pages catalog.

Before 2026-12 every order, product create, update and delete rewrote
frontend/assets/data/products.json. That raced under concurrent orders, was lost on
ephemeral hosts and dirtied git. Only scripts/export_catalog.py may write it.
"""
import ast
import json
from pathlib import Path

from app.services import product_service

SERVICES = Path(product_service.__file__).resolve().parent


def test_no_runtime_code_writes_the_static_catalog():
    """No service module may open FRONTEND_PRODUCTS_PATH (or the old helper) for writing."""
    offenders = []
    for py in SERVICES.glob("*.py"):
        tree = ast.parse(py.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.FunctionDef) and node.name == "export_static_catalog":
                continue
            if isinstance(node, ast.Call) and getattr(node.func, "id", "") == "open":
                src = ast.unparse(node)
                if ("FRONTEND_PRODUCTS_PATH" in src or "_frontend_catalog_path" in src) and ("'w'" in src or '"w"' in src):
                    offenders.append(f"{py.name}:{node.lineno}")
    assert not offenders, f"runtime code writes the static catalog: {offenders}"


def test_deduct_stock_leaves_static_catalog_alone(tmp_path, monkeypatch):
    mirror = tmp_path / "products.json"
    monkeypatch.setattr(product_service, "FRONTEND_PRODUCTS_PATH", mirror)
    products = product_service.load_products()
    assert products, "test catalog should be seeded"
    p = next(x for x in products if int(x.get("stock", 0)) > 0)
    product_service.deduct_stock([{"id": p["id"], "qty": 1}], order_id="ORD-GUARD")
    assert not mirror.exists()


def test_export_static_catalog_writes_atomically(tmp_path):
    out = product_service.export_static_catalog(tmp_path / "products.json")
    data = json.loads(out.read_text(encoding="utf-8"))
    assert isinstance(data, list) and data
    assert not (tmp_path / "products.tmp").exists()


def test_fake_success_auth_endpoints_stay_removed():
    """/logout-all and /deactivate used to reply success without doing anything. Real account
    deletion is POST /api/v1/account/delete; a real all-device logout needs token versioning."""
    from fastapi.testclient import TestClient
    from app.main import app

    client = TestClient(app)
    for path in ("/api/v1/auth/logout-all", "/api/v1/auth/deactivate"):
        assert client.post(path).status_code in (404, 405), path
