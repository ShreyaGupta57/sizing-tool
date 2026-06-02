"""Backwards-compatible shim around the UC-backed pricing registry.

The AWS region price data used to live here as a Python constant. It now
lives in Unity Catalog (see `pricing.py`). This module keeps the public
function names callers already use (`hourly_price`, `region_label`) and
delegates to the registry.
"""

from __future__ import annotations

from .pricing import DEFAULT_REGION, get_pricing

__all__ = ["DEFAULT_REGION", "hourly_price", "region_label"]


def hourly_price(region_code: str, instance: str = "i3.2xlarge") -> float:
    """Per-hour list price for the given i3 instance type in the given region."""
    return get_pricing().hourly_price(region_code, instance)


def region_label(region_code: str) -> str:
    return get_pricing().region_label(region_code)
