"""Refresh frontend/assets/data/products.json (the static GitHub Pages demo catalog) from the DB.

Usage (repo root):  python scripts/export_catalog.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app.services.product_service import export_static_catalog  # noqa: E402

print(f"Wrote {export_static_catalog()}")
