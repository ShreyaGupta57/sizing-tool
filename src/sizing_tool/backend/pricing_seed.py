"""Canonical seed data for the UC-backed pricing registry.

This module is the single source of truth for AWS region prices, SQL
warehouse DBU pricing + Barclays discount, and warehouse cluster shapes.

On app startup, `pricing.bootstrap_registry()` will create the schema +
tables in the configured catalog (if missing) and upsert these rows so
the deployed app always matches the code. To change prices, edit this
file and restart the app — no manual SQL needed.
"""

from __future__ import annotations

from typing import Literal, NamedTuple

WarehouseSize = Literal["small", "medium", "large", "4x-large"]


class RegionSeed(NamedTuple):
    code: str
    label: str
    i3_2xlarge: float
    i3_4xlarge: float
    i3_8xlarge: float
    i3_16xlarge: float


class WarehousePriceSeed(NamedTuple):
    warehouse_size: WarehouseSize
    size_label: str
    dbu_per_hour: float
    list_dbu_price: float
    barclays_discount: float
    cost_per_hour: float


class ClusterShapeSeed(NamedTuple):
    warehouse_size: WarehouseSize
    driver_instance: str
    workers: int


# AWS i3 family list price, USD/hr, Linux, on-demand. Source: customer-supplied
# AWS price table (May 2026). Barclays discount NOT applied here.
AWS_REGIONS: list[RegionSeed] = [
    RegionSeed("af-south-1",     "Africa (Cape Town)",        0.8200, 1.6400, 3.2800, 6.5600),
    RegionSeed("ap-east-1",      "Asia Pacific (Hong Kong)",  0.8240, 1.6480, 3.2960, 6.5920),
    # ap-east-2 (Taipei) intentionally omitted — AWS does not offer the i3
    # family in that region, so any quote here would be invalid.
    RegionSeed("ap-northeast-1", "Asia Pacific (Tokyo)",      0.7320, 1.4640, 2.9280, 5.8560),
    RegionSeed("ap-northeast-2", "Asia Pacific (Seoul)",      0.7320, 1.4640, 2.9280, 5.8560),
    RegionSeed("ap-northeast-3", "Asia Pacific (Osaka)",      0.7320, 1.4640, 2.9280, 5.8560),
    RegionSeed("ap-south-1",     "Asia Pacific (Mumbai)",     0.7080, 1.4160, 2.8320, 5.6640),
    RegionSeed("ap-south-2",     "Asia Pacific (Hyderabad)",  0.7080, 1.4160, 2.8320, 5.6640),
    RegionSeed("ap-southeast-1", "Asia Pacific (Singapore)",  0.7480, 1.4960, 2.9920, 5.9840),
    RegionSeed("ap-southeast-2", "Asia Pacific (Sydney)",     0.7480, 1.4960, 2.9920, 5.9840),
    RegionSeed("ap-southeast-3", "Asia Pacific (Jakarta)",    0.7480, 1.4960, 2.9920, 5.9840),
    RegionSeed("ap-southeast-4", "Asia Pacific (Melbourne)",  0.7480, 1.4960, 2.9920, 5.9840),
    RegionSeed("ca-central-1",   "Canada (Central)",          0.6880, 1.3760, 2.7520, 5.5040),
    RegionSeed("eu-central-1",   "EU (Frankfurt)",            0.7440, 1.4880, 2.9760, 5.9520),
    RegionSeed("eu-central-2",   "EU (Zurich)",               0.8180, 1.6370, 3.2740, 6.5470),
    RegionSeed("eu-north-1",     "EU (Stockholm)",            0.6520, 1.3040, 2.6080, 5.2160),
    RegionSeed("eu-south-1",     "EU (Milan)",                0.7240, 1.4480, 2.8960, 5.7920),
    RegionSeed("eu-south-2",     "EU (Spain)",                0.6880, 1.3760, 2.7520, 5.5040),
    RegionSeed("eu-west-1",      "EU (Ireland)",              0.6880, 1.3760, 2.7520, 5.5040),
    RegionSeed("eu-west-2",      "EU (London)",               0.7240, 1.4480, 2.8960, 5.7920),
    RegionSeed("eu-west-3",      "EU (Paris)",                0.7240, 1.4480, 2.8960, 5.7920),
    RegionSeed("il-central-1",   "Israel (Tel Aviv)",         0.7220, 1.4450, 2.8900, 5.7790),
    RegionSeed("me-central-1",   "Middle East (UAE)",         0.7570, 1.5140, 3.0270, 6.0540),
    RegionSeed("me-south-1",     "Middle East (Bahrain)",     0.7570, 1.5140, 3.0270, 6.0540),
    RegionSeed("sa-east-1",      "South America (São Paulo)", 0.9960, 1.9920, 3.9840, 7.9680),
    RegionSeed("us-east-1",      "US East (N. Virginia)",     0.6240, 1.2480, 2.4960, 4.9920),
    RegionSeed("us-east-2",      "US East (Ohio)",            0.6240, 1.2480, 2.4960, 4.9920),
    RegionSeed("us-gov-east-1",  "AWS GovCloud (US-East)",    0.7520, 1.5040, 3.0080, 6.0160),
    RegionSeed("us-west-1",      "US West (N. California)",   0.6880, 1.3760, 2.7520, 5.5040),
    RegionSeed("us-west-2",      "US West (Oregon)",          0.6240, 1.2480, 2.4960, 4.9920),
]


# SQL Warehouse Pro DBU pricing. `cost_per_hour` is the post-Barclays-discount
# $/hr per cluster (i.e. dbu_per_hour * list_dbu_price * (1 - barclays_discount)).
WAREHOUSE_PRICES: list[WarehousePriceSeed] = [
    WarehousePriceSeed("small",    "Small",     12, 0.74, 0.21,   7.02),
    WarehousePriceSeed("medium",   "Medium",    24, 0.74, 0.21,  14.03),
    WarehousePriceSeed("large",    "Large",     40, 0.74, 0.21,  23.38),
    # Pro doesn't ship X-Large or 2X-Large — those sizes round up to 4XL.
    WarehousePriceSeed("4x-large", "4X-Large", 528, 0.74, 0.21, 308.67),
]


# Cluster make-up per warehouse size. Workers are always i3.2xlarge.
CLUSTER_SHAPES: list[ClusterShapeSeed] = [
    ClusterShapeSeed("small",    "i3.4xlarge",    4),
    ClusterShapeSeed("medium",   "i3.8xlarge",    8),
    ClusterShapeSeed("large",    "i3.8xlarge",   16),
    ClusterShapeSeed("4x-large", "i3.16xlarge", 256),
]


