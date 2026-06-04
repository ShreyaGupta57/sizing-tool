"""Excel export — live-formula edition.

Workbook structure:

  • Pricing tabs (reference data, sourced from the UC pricing registry):
      - AWS Regions
      - Warehouse Prices
      - Cluster Shapes
      - GPU Training Tiers
      - Serving Tiers

  • One tab per use case ("UC: <Name>"). Each UC tab contains:
      - Inputs panel per workload (editable cells, yellow-tinted)
      - Derived panel per workload (Excel formulas referencing inputs +
        the pricing tabs via VLOOKUP)
      - 12-month roll-up per workload (formulas; growth-aware for ETL)
      - Use-case totals (formulas SUM-ing across workload roll-ups)

  • Optional "Summary" tab when more than one use case is present,
    summing each use case's annual total.

Every cell has a thin box border (gridlines off, real borders on).
"""

from __future__ import annotations

import re
from io import BytesIO
from typing import List, Optional

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet
from pydantic import BaseModel, Field

from typing import cast

from .models import EtlDevSizingIn, EtlSizingIn
from .sql_sizing import BiDailyInputs, SqlDevSizingIn, SqlSizingIn
from .aiml_sizing import ModelServingIn, ModelTrainingIn
from .pricing import WarehouseSize, get_pricing
from .regions import DEFAULT_REGION, region_label  # noqa: F401

MONTHS_DISPLAYED = 12


# ---------------------------------------------------------------------------
# API models (unchanged shape — the frontend already speaks this)
# ---------------------------------------------------------------------------


class ExportUseCase(BaseModel):
    name: str = Field(min_length=1)
    region: Optional[str] = None
    # ETL
    etl_enabled: bool = False
    etl_inputs: Optional[EtlSizingIn] = None
    etl_dev_enabled: bool = False
    etl_dev_inputs: Optional[EtlDevSizingIn] = None
    # SQL Analytics
    sql_enabled: bool = False
    sql_inputs: Optional[SqlSizingIn] = None
    sql_dev_enabled: bool = False
    sql_dev_inputs: Optional[SqlDevSizingIn] = None
    # BI
    bi_enabled: bool = False
    bi_live_enabled: bool = False
    bi_live_inputs: Optional[SqlSizingIn] = None
    bi_daily_enabled: bool = False
    bi_daily_inputs: Optional[BiDailyInputs] = None
    bi_dev_enabled: bool = False
    bi_dev_inputs: Optional[SqlDevSizingIn] = None
    # AI / ML
    aiml_enabled: bool = False
    aiml_training_enabled: bool = False
    aiml_training_inputs: Optional[ModelTrainingIn] = None
    aiml_serving_enabled: bool = False
    aiml_serving_inputs: Optional[ModelServingIn] = None


class ExportRequest(BaseModel):
    use_cases: List[ExportUseCase]
    region: str = Field(default=DEFAULT_REGION)


# ---------------------------------------------------------------------------
# Styling
# ---------------------------------------------------------------------------


BLUE = "00AEEF"
BLUE_DARK = "00395D"
SECTION_BG = "EAF6FC"
SUB_HEADER_BG = "B8E2F2"
INPUT_BG = "FFF8DC"        # cream — signals "editable"
DERIVED_BG = "F4F8FB"      # very pale blue
TOTAL_BG = "F4F4F4"
SUBTLE_BORDER = "D0D7DE"

FONT = "Calibri"

BORDER = Border(
    left=Side(style="thin", color=SUBTLE_BORDER),
    right=Side(style="thin", color=SUBTLE_BORDER),
    top=Side(style="thin", color=SUBTLE_BORDER),
    bottom=Side(style="thin", color=SUBTLE_BORDER),
)
BORDER_TOTAL = Border(
    top=Side(style="medium", color=BLUE_DARK),
    left=Side(style="thin", color=SUBTLE_BORDER),
    right=Side(style="thin", color=SUBTLE_BORDER),
    bottom=Side(style="thin", color=SUBTLE_BORDER),
)

USD = '"$"#,##0.00'
USD_PRECISE = '"$"#,##0.0000'
NUM = "#,##0.00"
INT = "#,##0"
PCT = "0.0%"


# ---------------------------------------------------------------------------
# Low-level cell writer (always applies BORDER)
# ---------------------------------------------------------------------------


def _sanitize_cell_value(value):
    """Neutralize Excel/CSV formula injection.

    Any string that Excel would interpret as a formula (leading =, +, -, @, tab,
    or CR) is prefixed with a single quote so Excel renders it as literal text.
    Values starting with `=` that come from the app's own formulas use `Cell`
    objects or are written as numbers, so they bypass this guard. Customer-
    supplied use-case names and other free-text fields are protected.
    """
    if isinstance(value, str) and value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value


def _cell(
    ws: Worksheet,
    row: int,
    col: int,
    value=None,
    *,
    bold: bool = False,
    size: int = 11,
    color: str = "000000",
    fill: Optional[str] = None,
    align: str = "left",
    indent: int = 0,
    fmt: Optional[str] = None,
    border: Border = BORDER,
):
    c = ws.cell(row=row, column=col)
    if value is not None:
        # Strings that start with `=` are intentional formulas written by this
        # module (always literals constructed in code, never raw user input).
        # User-supplied free text is sanitized by _sanitize_cell_value.
        c.value = value if isinstance(value, str) and value.startswith("=") else _sanitize_cell_value(value)
    c.font = Font(name=FONT, bold=bold, size=size, color=color)
    c.alignment = Alignment(vertical="center", horizontal=align, indent=indent)
    c.border = border
    if fill:
        c.fill = PatternFill("solid", fgColor=fill)
    if fmt:
        c.number_format = fmt
    return c


def _band(
    ws: Worksheet,
    row: int,
    text: str,
    *,
    cols: int = 14,
    fill: str = BLUE,
    color: str = "FFFFFF",
    size: int = 13,
    height: int = 24,
):
    """Full-width band across `cols` columns."""
    for i in range(cols):
        if i == 0:
            _cell(ws, row, 1 + i, text, bold=True, size=size, color=color, fill=fill, indent=1)
        else:
            _cell(ws, row, 1 + i, "", fill=fill)
    ws.row_dimensions[row].height = height


def _sub_band(ws: Worksheet, row: int, text: str, cols: int = 14):
    _band(ws, row, text, cols=cols, fill=SUB_HEADER_BG, color=BLUE_DARK, size=11, height=20)


def _safe_sheet_name(raw: str, used: set[str]) -> str:
    """Excel sheet names: <=31 chars, no []:*?/\\, must be unique."""
    cleaned = re.sub(r"[\[\]:*?/\\]", "_", raw).strip() or "Sheet"
    name = cleaned[:31]
    if name not in used:
        used.add(name)
        return name
    # Disambiguate
    base = name[:28]
    n = 2
    while f"{base} ({n})" in used:
        n += 1
    final = f"{base} ({n})"
    used.add(final)
    return final


# ---------------------------------------------------------------------------
# Pricing tabs
# ---------------------------------------------------------------------------
#
# Each pricing tab keeps a consistent layout so that the per-UC sheet's
# VLOOKUPs can reference fixed column positions.


def _write_pricing_tabs(wb: Workbook) -> dict[str, str]:
    """Build the five pricing reference tabs. Returns a {key: sheet_name} map."""
    pricing = get_pricing()
    names: dict[str, str] = {}

    # --- AWS Regions ----------------------------------------------------------
    ws = wb.create_sheet("AWS Regions")
    names["aws"] = ws.title
    headers = ["Region code", "Region label", "i3.2xlarge $/hr", "i3.4xlarge $/hr",
               "i3.8xlarge $/hr", "i3.16xlarge $/hr"]
    for i, h in enumerate(headers):
        _cell(ws, 1, i + 1, h, bold=True, color="FFFFFF", fill=BLUE_DARK, align="left", indent=1)
    sorted_regions = sorted(pricing.regions.values(), key=lambda r: r.code)
    for r_i, r in enumerate(sorted_regions, start=2):
        _cell(ws, r_i, 1, r.code, indent=1)
        _cell(ws, r_i, 2, r.label, indent=1)
        _cell(ws, r_i, 3, r.i3_2xlarge_hourly_usd, align="right", fmt=USD_PRECISE)
        _cell(ws, r_i, 4, r.i3_4xlarge_hourly_usd, align="right", fmt=USD_PRECISE)
        _cell(ws, r_i, 5, r.i3_8xlarge_hourly_usd, align="right", fmt=USD_PRECISE)
        _cell(ws, r_i, 6, r.i3_16xlarge_hourly_usd, align="right", fmt=USD_PRECISE)
    ws.freeze_panes = "A2"
    ws.sheet_view.showGridLines = False
    for col, w in zip("ABCDEF", [16, 30, 16, 16, 16, 17]):
        ws.column_dimensions[col].width = w

    # --- Warehouse Prices -----------------------------------------------------
    ws = wb.create_sheet("Warehouse Prices")
    names["wh"] = ws.title
    headers = ["Size", "Label", "DBU/hr", "List $/DBU", "Customer discount", "$/hr post-discount"]
    for i, h in enumerate(headers):
        _cell(ws, 1, i + 1, h, bold=True, color="FFFFFF", fill=BLUE_DARK, align="left", indent=1)
    sizes_order: list[WarehouseSize] = ["small", "medium", "large", "4x-large"]
    for r_i, size in enumerate(sizes_order, start=2):
        row = pricing.warehouse_prices.get(size)
        if row is None:
            continue
        _cell(ws, r_i, 1, row.warehouse_size, indent=1)
        _cell(ws, r_i, 2, row.size_label, indent=1)
        _cell(ws, r_i, 3, row.dbu_per_hour, align="right", fmt=NUM)
        _cell(ws, r_i, 4, row.list_dbu_price, align="right", fmt=USD_PRECISE)
        _cell(ws, r_i, 5, row.barclays_discount, align="right", fmt=PCT)
        _cell(ws, r_i, 6, row.cost_per_hour, align="right", fmt=USD)
    ws.freeze_panes = "A2"
    ws.sheet_view.showGridLines = False
    for col, w in zip("ABCDEF", [12, 12, 12, 14, 18, 22]):
        ws.column_dimensions[col].width = w

    # --- Cluster Shapes -------------------------------------------------------
    ws = wb.create_sheet("Cluster Shapes")
    names["shape"] = ws.title
    headers = ["Size", "Driver instance", "Workers"]
    for i, h in enumerate(headers):
        _cell(ws, 1, i + 1, h, bold=True, color="FFFFFF", fill=BLUE_DARK, align="left", indent=1)
    for r_i, size in enumerate(sizes_order, start=2):
        row = pricing.cluster_shapes.get(size)
        if row is None:
            continue
        _cell(ws, r_i, 1, row.warehouse_size, indent=1)
        _cell(ws, r_i, 2, row.driver_instance, indent=1)
        _cell(ws, r_i, 3, row.workers, align="right", fmt=INT)
    ws.freeze_panes = "A2"
    ws.sheet_view.showGridLines = False
    for col, w in zip("ABC", [12, 18, 12]):
        ws.column_dimensions[col].width = w

    # --- CPU Training Tiers ---------------------------------------------------
    ws = wb.create_sheet("CPU Training Tiers")
    names["cpu_train"] = ws.title
    headers = ["Tier", "Label", "Instance family", "Workers / run",
               "AWS $/hr per worker", "DBU/hr per worker", "List $/DBU"]
    for i, h in enumerate(headers):
        _cell(ws, 1, i + 1, h, bold=True, color="FFFFFF", fill=BLUE_DARK, align="left", indent=1)
    cpu_tiers = sorted(pricing.cpu_training_tiers.values(), key=lambda t: ["small", "medium", "large"].index(t.tier))
    for r_i, t in enumerate(cpu_tiers, start=2):
        _cell(ws, r_i, 1, t.tier, indent=1)
        _cell(ws, r_i, 2, t.label, indent=1)
        _cell(ws, r_i, 3, t.instance_family, indent=1)
        _cell(ws, r_i, 4, t.workers_per_run, align="right", fmt=INT)
        _cell(ws, r_i, 5, t.aws_hourly_per_worker, align="right", fmt=USD_PRECISE)
        _cell(ws, r_i, 6, t.dbu_per_hour_per_worker, align="right", fmt=NUM)
        _cell(ws, r_i, 7, t.list_dbu_price, align="right", fmt=USD_PRECISE)
    ws.freeze_panes = "A2"
    ws.sheet_view.showGridLines = False
    for col, w in zip("ABCDEFG", [10, 36, 16, 14, 18, 18, 14]):
        ws.column_dimensions[col].width = w

    # --- GPU Training Tiers ---------------------------------------------------
    ws = wb.create_sheet("GPU Training Tiers")
    names["gpu_train"] = ws.title
    headers = ["Tier", "Label", "GPU model", "Instance family", "GPUs / instance",
               "AWS $/hr per GPU", "DBU/hr per GPU", "List $/DBU"]
    for i, h in enumerate(headers):
        _cell(ws, 1, i + 1, h, bold=True, color="FFFFFF", fill=BLUE_DARK, align="left", indent=1)
    tiers = sorted(pricing.gpu_training_tiers.values(), key=lambda t: ["small", "medium", "large"].index(t.tier))
    for r_i, t in enumerate(tiers, start=2):
        _cell(ws, r_i, 1, t.tier, indent=1)
        _cell(ws, r_i, 2, t.label, indent=1)
        _cell(ws, r_i, 3, t.gpu_model, indent=1)
        _cell(ws, r_i, 4, t.instance_family, indent=1)
        _cell(ws, r_i, 5, t.gpus_per_instance, align="right", fmt=INT)
        _cell(ws, r_i, 6, t.aws_hourly_per_gpu, align="right", fmt=USD_PRECISE)
        _cell(ws, r_i, 7, t.dbu_per_hour_per_gpu, align="right", fmt=NUM)
        _cell(ws, r_i, 8, t.list_dbu_price, align="right", fmt=USD_PRECISE)
    ws.freeze_panes = "A2"
    ws.sheet_view.showGridLines = False
    for col, w in zip("ABCDEFGH", [10, 32, 12, 18, 16, 18, 18, 14]):
        ws.column_dimensions[col].width = w

    # --- Serving Tiers (CPU + GPU) --------------------------------------------
    ws = wb.create_sheet("Serving Tiers")
    names["serve"] = ws.title
    headers = ["Compute", "Tier", "Label", "Min concurrency", "Max concurrency",
               "DBU/hr @ max", "Max model GB", "List $/DBU"]
    for i, h in enumerate(headers):
        _cell(ws, 1, i + 1, h, bold=True, color="FFFFFF", fill=BLUE_DARK, align="left", indent=1)
    all_serving = list(pricing.cpu_serving_tiers) + list(pricing.gpu_serving_tiers)
    for r_i, s in enumerate(all_serving, start=2):
        _cell(ws, r_i, 1, s.compute, indent=1)
        _cell(ws, r_i, 2, s.tier, indent=1)
        _cell(ws, r_i, 3, s.label, indent=1)
        _cell(ws, r_i, 4, s.min_concurrency, align="right", fmt=INT)
        _cell(ws, r_i, 5, s.max_concurrency, align="right", fmt=INT)
        _cell(ws, r_i, 6, s.dbu_per_hour_at_max, align="right", fmt=NUM)
        _cell(ws, r_i, 7, s.max_model_gb, align="right", fmt=NUM)
        _cell(ws, r_i, 8, s.list_dbu_price, align="right", fmt=USD_PRECISE)
    ws.freeze_panes = "A2"
    ws.sheet_view.showGridLines = False
    for col, w in zip("ABCDEFGH", [10, 8, 32, 16, 16, 14, 14, 14]):
        ws.column_dimensions[col].width = w

    return names


# ---------------------------------------------------------------------------
# Workload section writers
# ---------------------------------------------------------------------------
#
# Each writer takes a starting row and returns:
#   - the next free row
#   - a dict of named cell references (for downstream formulas)
#   - the cell address of the workload's "Total per Month base" cell so the
#     UC overall row can SUM across workloads


def _sheet_q(name: str) -> str:
    """Quote a sheet name for a formula reference if needed."""
    if re.match(r"^[A-Za-z0-9_]+$", name):
        return name
    return f"'{name}'"


def _fill_blanks(ws: Worksheet, row: int, start_col: int, end_col: int, fill: Optional[str] = None):
    """Fill trailing cells with borders (+ optional fill) so the grid looks continuous."""
    for c in range(start_col, end_col + 1):
        _cell(ws, row, c, "", fill=fill)


def _input_row(ws: Worksheet, row: int, label: str, value, fmt: Optional[str] = None) -> str:
    """Editable input row: label | value | trailing bordered cells across full width."""
    _cell(ws, row, 1, label, indent=1, fill=DERIVED_BG)
    _cell(ws, row, 2, value, fill=INPUT_BG, align="right", fmt=fmt)
    _cell(ws, row, 3, "", fill=INPUT_BG)
    _fill_blanks(ws, row, 4, 2 + MONTHS_DISPLAYED, fill=DERIVED_BG)
    return f"B{row}"


def _formula_row(ws: Worksheet, row: int, label: str, formula: str, fmt: Optional[str] = None) -> str:
    """Derived formula row: label | =formula | trailing bordered cells across full width."""
    _cell(ws, row, 1, label, indent=1, fill=DERIVED_BG)
    _cell(ws, row, 2, f"={formula}", fill=DERIVED_BG, align="right", fmt=fmt)
    _cell(ws, row, 3, "", fill=DERIVED_BG)
    _fill_blanks(ws, row, 4, 2 + MONTHS_DISPLAYED, fill=DERIVED_BG)
    return f"B{row}"


# --- Two-column (Dev | Prod) helpers, TEM-style ---


def _two_col_period_headers(ws: Worksheet, row: int, left: str, right: str):
    """Sub-band row with side-by-side section labels: 'Development Period' | 'Production Period'."""
    _cell(ws, row, 1, left, bold=True, fill=SUB_HEADER_BG, color=BLUE_DARK, indent=1)
    _cell(ws, row, 2, "", fill=SUB_HEADER_BG)
    _cell(ws, row, 3, "", fill=SUB_HEADER_BG)
    _cell(ws, row, 4, right, bold=True, fill=SUB_HEADER_BG, color=BLUE_DARK, indent=1)
    _cell(ws, row, 5, "", fill=SUB_HEADER_BG)
    _fill_blanks(ws, row, 6, 2 + MONTHS_DISPLAYED, fill=SUB_HEADER_BG)
    ws.row_dimensions[row].height = 20


def _two_col_pair_row(
    ws: Worksheet, row: int,
    left_label: Optional[str], left_value, *, left_is_formula: bool = False, left_fmt: Optional[str] = None,
    right_label: Optional[str] = None, right_value=None, right_is_formula: bool = False, right_fmt: Optional[str] = None,
) -> tuple[Optional[str], Optional[str]]:
    """Write a paired row: [left label | left value]  [right label | right value].

    Returns (left_value_cell_address, right_value_cell_address). If a side
    is empty, returns None for that side. Inputs are highlighted yellow,
    formulas/derived stay neutral.
    """
    left_addr: Optional[str] = None
    right_addr: Optional[str] = None
    if left_label is not None:
        _cell(ws, row, 1, left_label, indent=1, fill=DERIVED_BG)
        fill_left = DERIVED_BG if left_is_formula else INPUT_BG
        val_left = f"={left_value}" if (left_is_formula and isinstance(left_value, str)) else left_value
        _cell(ws, row, 2, val_left, fill=fill_left, align="right", fmt=left_fmt)
        left_addr = f"B{row}"
    else:
        _cell(ws, row, 1, "", fill=DERIVED_BG)
        _cell(ws, row, 2, "", fill=DERIVED_BG)
    _cell(ws, row, 3, "", fill=DERIVED_BG)
    if right_label is not None:
        _cell(ws, row, 4, right_label, indent=1, fill=DERIVED_BG)
        fill_right = DERIVED_BG if right_is_formula else INPUT_BG
        val_right = f"={right_value}" if (right_is_formula and isinstance(right_value, str)) else right_value
        _cell(ws, row, 5, val_right, fill=fill_right, align="right", fmt=right_fmt)
        right_addr = f"E{row}"
    else:
        _cell(ws, row, 4, "", fill=DERIVED_BG)
        _cell(ws, row, 5, "", fill=DERIVED_BG)
    _fill_blanks(ws, row, 6, 2 + MONTHS_DISPLAYED, fill=DERIVED_BG)
    return left_addr, right_addr


def _windowed_month_row(
    ws: Worksheet,
    row: int,
    label: str,
    *,
    value_expr: str,                  # the formula for "this month's value" (no leading =)
    start_month_expr: str,            # e.g. "1" or "<dev_months_cell>+1"
    end_month_expr: str,              # e.g. "<dev_months_cell>" or "<dev_months_cell>+<prod_months_cell>"
    fmt: str = USD,
    bold: bool = False,
    fill: Optional[str] = None,
) -> str:
    """Write a 12-month row where each cell is gated by IF(start<=m<=end, value, 0).

    Returns the year-total cell address (rightmost column = SUM).
    """
    _cell(ws, row, 1, label, indent=1, bold=bold, fill=fill)
    for m in range(1, MONTHS_DISPLAYED + 1):
        col = 1 + m
        gate = f"AND({m}>={start_month_expr},{m}<={end_month_expr})"
        formula = f"=IF({gate},{value_expr},0)"
        _cell(ws, row, col, formula, align="right", fmt=fmt, bold=bold, fill=fill)
    year_col = 2 + MONTHS_DISPLAYED
    start_cell = f"{get_column_letter(2)}{row}"
    end_cell = f"{get_column_letter(1 + MONTHS_DISPLAYED)}{row}"
    _cell(ws, row, year_col, f"=SUM({start_cell}:{end_cell})",
          bold=True, align="right", fmt=fmt, fill=TOTAL_BG)
    return f"{get_column_letter(year_col)}{row}"


def _combined_total_row(
    ws: Worksheet, row: int, label: str, monthly_total_rows: list[int], fmt: str = USD,
) -> str:
    """Sum-per-month across multiple monthly-total rows. Returns year-total cell."""
    _cell(ws, row, 1, label, bold=True, fill=TOTAL_BG, color=BLUE_DARK, indent=1, border=BORDER_TOTAL)
    for m in range(1, MONTHS_DISPLAYED + 1):
        col = 1 + m
        col_letter = get_column_letter(col)
        parts = [f"{col_letter}{r}" for r in monthly_total_rows]
        formula = "=" + "+".join(parts) if parts else "=0"
        _cell(ws, row, col, formula, align="right", fmt=fmt, bold=True,
              color=BLUE_DARK, fill=TOTAL_BG, border=BORDER_TOTAL)
    year_col = 2 + MONTHS_DISPLAYED
    start_cell = f"{get_column_letter(2)}{row}"
    end_cell = f"{get_column_letter(1 + MONTHS_DISPLAYED)}{row}"
    _cell(ws, row, year_col, f"=SUM({start_cell}:{end_cell})",
          bold=True, align="right", fmt=fmt, fill=TOTAL_BG, border=BORDER_TOTAL)
    return f"{get_column_letter(year_col)}{row}"


def _month_header_row(ws: Worksheet, row: int):
    _cell(ws, row, 1, "Month →", bold=True, color="FFFFFF", fill=BLUE_DARK, indent=1)
    for m in range(1, MONTHS_DISPLAYED + 1):
        _cell(ws, row, 1 + m, f"Month {m}", bold=True, color="FFFFFF", fill=BLUE_DARK, align="center")
    _cell(ws, row, 2 + MONTHS_DISPLAYED, "Total / Year", bold=True, color="FFFFFF", fill=BLUE_DARK, align="center")
    ws.row_dimensions[row].height = 18


def _monthly_row_with_growth(
    ws: Worksheet,
    row: int,
    label: str,
    base_cell: str,
    growth_factor_cell: Optional[str],
    *,
    start_month: int = 1,
    months_cell: Optional[str] = None,
    fmt: str = USD,
) -> str:
    """Write a 12-month row of formulas. Returns the address of the yearly-total cell.

    - `base_cell` is the Month-`start_month` value (a cell reference like `B12`).
    - `growth_factor_cell` is the monthly compounding factor; if None, every
      month equals `base_cell`.
    - `months_cell` is the input cell holding "how many months to size". Months
      beyond `start_month + months_cell - 1` are zeroed out via IF in the
      formula, so editing the months input updates the row live.
    """
    _cell(ws, row, 1, label, indent=1)
    for m in range(1, MONTHS_DISPLAYED + 1):
        col = 1 + m
        if m < start_month:
            _cell(ws, row, col, 0, align="right", fmt=fmt)
            continue
        offset = m - start_month
        if growth_factor_cell and offset > 0:
            value_expr = f"{base_cell}*({growth_factor_cell}^{offset})"
        else:
            value_expr = base_cell
        if months_cell:
            # Zero out months beyond the configured period.
            formula = f"=IF({m - start_month + 1}<={months_cell},{value_expr},0)"
        else:
            formula = f"={value_expr}"
        _cell(ws, row, col, formula, align="right", fmt=fmt)
    # Year total
    year_col = 2 + MONTHS_DISPLAYED
    start_cell = f"{get_column_letter(2)}{row}"
    end_cell = f"{get_column_letter(1 + MONTHS_DISPLAYED)}{row}"
    _cell(ws, row, year_col, f"=SUM({start_cell}:{end_cell})", bold=True, align="right", fmt=fmt,
          fill=TOTAL_BG)
    return f"{get_column_letter(year_col)}{row}"


def _write_etl_section(
    ws: Worksheet, row: int, uc: ExportUseCase, region_cell: str, names: dict[str, str]
) -> tuple[int, list[str]]:
    """ETL section — TEM-style: combined Dev + Prod, side-by-side inputs and
    compute config, then Dev Workloads (months 1..dev_months) and Production
    Workloads (months dev_months+1..end) month blocks, and a workload total."""
    if not uc.etl_enabled or uc.etl_inputs is None:
        return row, []
    inp_prod = uc.etl_inputs
    inp_dev = uc.etl_dev_inputs if (uc.etl_dev_enabled and uc.etl_dev_inputs) else None

    aws_tab = _sheet_q(names["aws"])

    _band(ws, row, "ETL", fill=BLUE_DARK, size=14, height=24)
    row += 1
    _two_col_period_headers(ws, row, "Development Period", "Production Period")
    row += 1

    # --- Inputs: side-by-side ---
    # Dev rows (4) vs prod rows (9 — including derived). Pair them visually.
    dev_inputs: dict[str, str] = {}
    prod_inputs: dict[str, str] = {}
    derived: dict[str, str] = {}

    # Row 1: Developers | Days per Month (prod)
    left, right = _two_col_pair_row(
        ws, row,
        "Developers", (inp_dev.developers if inp_dev else ""), left_fmt=INT,
        right_label="Days per Month", right_value=inp_prod.production_days_per_month, right_fmt=INT,
    )
    dev_inputs["devs"] = left or "B1"
    prod_inputs["days"] = right or "E1"
    row += 1

    # Row 2: Development Period in Months | Jobs per Day
    left, right = _two_col_pair_row(
        ws, row,
        "Development Period in Months", (inp_dev.months if inp_dev else ""), left_fmt=INT,
        right_label="Jobs per Day", right_value=inp_prod.jobs_per_day, right_fmt=INT,
    )
    dev_inputs["months"] = left or "B1"
    prod_inputs["jobs"] = right or "E1"
    row += 1

    # Row 3: Development Time Per Day in Hours | GB Processed per Session
    left, right = _two_col_pair_row(
        ws, row,
        "Development Time Per Day in Hours", (inp_dev.hours_per_day if inp_dev else ""), left_fmt=NUM,
        right_label="GB Processed per Session", right_value=inp_prod.input_gb, right_fmt=NUM,
    )
    dev_inputs["hours"] = left or "B1"
    prod_inputs["input_gb"] = right or "E1"
    row += 1

    # Row 4: Days per month (dev) | MB Processed per Session (derived = GB × 1024)
    left, right = _two_col_pair_row(
        ws, row,
        "Days per month", (inp_dev.days_per_month if inp_dev else ""), left_fmt=INT,
        right_label="MB Processed per Session", right_value=f"{prod_inputs['input_gb']}*1024",
        right_is_formula=True, right_fmt=NUM,
    )
    dev_inputs["days"] = left or "B1"
    derived["input_mb"] = right or "E1"
    row += 1

    # Row 5: (blank left) | Partitions Required
    _, right = _two_col_pair_row(
        ws, row,
        None, None,
        right_label="Partitions Required", right_value=f"{derived['input_mb']}/128",
        right_is_formula=True, right_fmt=NUM,
    )
    derived["partitions"] = right or "E1"
    row += 1

    # Row 6: (blank) | Complexity of Jobs (input dropdown text)
    _, right = _two_col_pair_row(
        ws, row,
        None, None,
        right_label="Complexity of Jobs", right_value=inp_prod.complexity.capitalize(),
    )
    prod_inputs["complexity"] = right or "E1"
    row += 1

    # Helpers — complexity seconds + target minutes (NOT shown in the
    # visible compute block per the PDF, but the formulas reference them)
    derived["cx_sec_expr"] = (
        f'IF(LOWER({prod_inputs["complexity"]})="simple",30,'
        f'IF(LOWER({prod_inputs["complexity"]})="medium",60,90))'
    )
    sla_default_expr = (
        f'IF(LOWER({prod_inputs["complexity"]})="simple",5,'
        f'IF(LOWER({prod_inputs["complexity"]})="medium",10,15))'
    )
    # SLA expression — if 0/blank, use default
    target_min_expr = (
        f'IF({inp_prod.runtime_sla_minutes or 0}=0,{sla_default_expr},{inp_prod.runtime_sla_minutes or 0})'
    )

    # Row 7: (blank) | Iterations Required (derived: partitions / (workers*8))
    # Workers expression — pick chosen workers from partitions / allowed_iter / 8
    workers_expr = (
        f'MAX(1, CEILING({derived["partitions"]}/('
        f'{target_min_expr}*60/({derived["cx_sec_expr"]}))/8, 1))'
    )
    _, right = _two_col_pair_row(
        ws, row,
        None, None,
        right_label="Iterations Required",
        right_value=f"{derived['partitions']}/({workers_expr}*8)",
        right_is_formula=True, right_fmt=NUM,
    )
    derived["iterations"] = right or "E1"
    row += 1

    # Row 8: (blank) | Mins Taken per Job (iterations × cx_sec / 60)
    _, right = _two_col_pair_row(
        ws, row,
        None, None,
        right_label="Mins Taken per Job",
        right_value=f"{derived['iterations']}*({derived['cx_sec_expr']})/60",
        right_is_formula=True, right_fmt=NUM,
    )
    derived["mins_per_job"] = right or "E1"
    row += 1

    # Row 9: Annual data growth % (dev side gets it too for symmetry) | Hrs Taken per Job
    left, right = _two_col_pair_row(
        ws, row,
        "Annual data growth (%)", inp_prod.annual_data_growth_pct, left_fmt=NUM,
        right_label="Hrs Taken per Job",
        right_value=f"{derived['mins_per_job']}/60",
        right_is_formula=True, right_fmt=NUM,
    )
    prod_inputs["growth_pct"] = left or "B1"
    derived["hrs_per_job"] = right or "E1"
    row += 1

    # Months to size (full prod period) goes below to keep the visual block compact
    row += 1  # blank gap

    # --- Compute config: side-by-side ---
    # Dev: i3.4xlarge driver, 1 driver, nodes from devs (2 if devs<=3, else 4 × clusters), DBU/ph
    dev_nodes_expr = f"IF({dev_inputs['devs']}<=3,2,4)*IF({dev_inputs['devs']}<=4,1,IF({dev_inputs['devs']}<=10,2,2+INT(({dev_inputs['devs']}-11)/5)+1))" if inp_dev else "0"
    dev_dbu_ph_expr = f"2+2*({dev_nodes_expr})" if inp_dev else "0"
    prod_nodes_expr = workers_expr  # chosen workers from sizing
    prod_dbu_ph_expr = f"2+2*({prod_nodes_expr})"

    left, right = _two_col_pair_row(
        ws, row,
        "Compute Type", "i3.2xlarge",  # ETL uses i3.2xlarge for driver + workers; worker count scales
        right_label="Compute Type", right_value="i3.2xlarge",
    )
    row += 1
    left, right = _two_col_pair_row(
        ws, row,
        "Drivers", 1, left_fmt=INT,
        right_label="Drivers", right_value=1, right_fmt=INT,
    )
    row += 1
    left, right = _two_col_pair_row(
        ws, row,
        "Nodes", (dev_nodes_expr if inp_dev else 0),
        left_is_formula=bool(inp_dev), left_fmt=INT,
        right_label="Nodes", right_value=prod_nodes_expr,
        right_is_formula=True, right_fmt=INT,
    )
    row += 1
    left, right = _two_col_pair_row(
        ws, row,
        "DBU/ph", (dev_dbu_ph_expr if inp_dev else 0),
        left_is_formula=bool(inp_dev), left_fmt=NUM,
        right_label="DBU/ph", right_value=prod_dbu_ph_expr,
        right_is_formula=True, right_fmt=NUM,
    )
    row += 1
    row += 1  # gap

    # --- Months input (visible row at the bottom of the inputs zone) ---
    months_cell = _input_row(ws, row, "Total period to size (months)", inp_prod.months, fmt=INT)
    prod_inputs["total_months"] = months_cell
    row += 1
    row += 1

    # --- Development Workloads block (months 1..dev_months) ---
    monthly_total_rows: list[int] = []
    # EC2 i3.2xlarge price — referenced by both Dev and Prod blocks below.
    ec2_2xl_lookup = f"VLOOKUP({region_cell},{aws_tab}!A:F,3,FALSE)"
    dev_workers_expr = f"IF({dev_inputs['devs']}<=3,2,4)" if inp_dev else "0"
    dev_clusters_expr = (
        f"IF({dev_inputs['devs']}<=4,1,IF({dev_inputs['devs']}<=10,2,2+INT(({dev_inputs['devs']}-11)/5)+1))"
        if inp_dev else "0"
    )
    if inp_dev:
        _sub_band(ws, row, "Development Workloads")
        row += 1
        _month_header_row(ws, row)
        row += 1

        # Development Hours per day per month
        hours_value_expr = dev_inputs["hours"]
        _windowed_month_row(
            ws, row, "Development Hours per day",
            value_expr=hours_value_expr,
            start_month_expr="1",
            end_month_expr=dev_inputs["months"],
            fmt=NUM,
        )
        row += 1

        # Interactive Compute - $DBU: dev_dbu_per_hr × hours × days × $0.50
        dev_dbu_per_hr_expr = dev_dbu_ph_expr
        dev_dbu_monthly_expr = f"({dev_dbu_per_hr_expr})*{dev_inputs['hours']}*{dev_inputs['days']}*0.5"
        _windowed_month_row(
            ws, row, "Interactive Compute - $DBU",
            value_expr=dev_dbu_monthly_expr,
            start_month_expr="1",
            end_month_expr=dev_inputs["months"],
            fmt=USD,
        )
        row += 1

        # AWS EC2 at List: (1+nodes_per_cluster) × clusters × ec2_2xl × hours × days
        dev_aws_monthly_expr = (
            f"(1+{dev_workers_expr})*({dev_clusters_expr})*({ec2_2xl_lookup})"
            f"*{dev_inputs['hours']}*{dev_inputs['days']}"
        )
        _windowed_month_row(
            ws, row, "AWS EC2 at List",
            value_expr=dev_aws_monthly_expr,
            start_month_expr="1",
            end_month_expr=dev_inputs["months"],
            fmt=USD,
        )
        row += 1

        # Total per Month (dev) = DBU + AWS
        dev_total_expr = f"({dev_dbu_monthly_expr})+({dev_aws_monthly_expr})"
        dev_total_row = row
        _windowed_month_row(
            ws, row, "Total per Month",
            value_expr=dev_total_expr,
            start_month_expr="1",
            end_month_expr=dev_inputs["months"],
            fmt=USD,
            bold=True, fill=SECTION_BG,
        )
        monthly_total_rows.append(dev_total_row)
        row += 1
        row += 1  # gap

    # --- Production Workloads block (months dev_months+1..end) ---
    _sub_band(ws, row, "Production Workloads")
    row += 1
    _month_header_row(ws, row)
    row += 1

    prod_start_expr = f"({dev_inputs['months']})+1" if inp_dev else "1"
    prod_end_expr = (
        f"({dev_inputs['months']})+{prod_inputs['total_months']}"
        if inp_dev else prod_inputs["total_months"]
    )

    # Jobs Compute - $DBU
    # DBUs/run = cluster_dbu_per_hr × runtime_hr × jobs/day × days × growth_factor^(m-dev_months-1)
    runtime_hr_expr = f"({derived['hrs_per_job']})"
    cluster_dbu_hr_expr = f"({prod_dbu_ph_expr})"
    growth_factor_expr = f"(1+{prod_inputs['growth_pct']}/100)^(1/12)"
    # Per-month: include growth via factor^(m - prod_start)
    # Use AND gate inside _windowed_month_row; here we just compute the base
    # value pre-multiplied with the growth factor. Override the value_expr
    # to include factor^(m-prod_start). To do so, we write the rows manually.
    # Simpler: use the existing windowed helper but with a fixed Month-1 base
    # AND a custom per-month write. We'll inline per-month.
    prod_dbu_per_run_expr = f"{cluster_dbu_hr_expr}*{runtime_hr_expr}"
    prod_dbu_monthly_base_expr = f"{prod_dbu_per_run_expr}*{prod_inputs['jobs']}*{prod_inputs['days']}*0.23"
    # AWS: (1+workers) × ec2_2xl × runtime_hr × jobs × days
    prod_aws_monthly_base_expr = (
        f"(1+({prod_nodes_expr}))*({ec2_2xl_lookup})*{runtime_hr_expr}"
        f"*{prod_inputs['jobs']}*{prod_inputs['days']}"
    )

    def _write_prod_row(label: str, base_expr: str, fmt: str, bold: bool = False, fill: Optional[str] = None) -> int:
        nonlocal row
        _cell(ws, row, 1, label, indent=1, bold=bold, fill=fill)
        for m in range(1, MONTHS_DISPLAYED + 1):
            col = 1 + m
            gate = f"AND({m}>={prod_start_expr},{m}<={prod_end_expr})"
            offset_expr = f"{m}-{prod_start_expr}"
            value_expr = f"({base_expr})*({growth_factor_expr}^({offset_expr}))"
            formula = f"=IF({gate},{value_expr},0)"
            _cell(ws, row, col, formula, align="right", fmt=fmt, bold=bold, fill=fill)
        year_col = 2 + MONTHS_DISPLAYED
        start_cell = f"{get_column_letter(2)}{row}"
        end_cell = f"{get_column_letter(1 + MONTHS_DISPLAYED)}{row}"
        _cell(ws, row, year_col, f"=SUM({start_cell}:{end_cell})",
              bold=True, align="right", fmt=fmt, fill=TOTAL_BG)
        out_row = row
        row += 1
        return out_row

    _write_prod_row("Jobs Compute - $DBU", prod_dbu_monthly_base_expr, USD)
    _write_prod_row("AWS EC2 at List", prod_aws_monthly_base_expr, USD)
    prod_total_row = _write_prod_row(
        "Total per Month",
        f"({prod_dbu_monthly_base_expr})+({prod_aws_monthly_base_expr})",
        USD, bold=True, fill=SECTION_BG,
    )
    monthly_total_rows.append(prod_total_row)
    row += 1

    # --- Combined Total per Month + Total per Year ---
    combined_year_cell = _combined_total_row(ws, row, "Total per Month", monthly_total_rows)
    row += 1
    # Total per Year (right under it, single-cell summary)
    _cell(ws, row, 1, "Total per Year", bold=True, color="FFFFFF",
          fill=BLUE_DARK, indent=1)
    _cell(ws, row, 2, f"={combined_year_cell}", bold=True, color="FFFFFF",
          fill=BLUE_DARK, align="right", fmt=USD)
    for c in range(3, 4 + MONTHS_DISPLAYED):
        _cell(ws, row, c, "", fill=BLUE_DARK)
    ws.row_dimensions[row].height = 22
    row += 2

    return row, [combined_year_cell]


def _write_etl_dev_section(
    ws: Worksheet, row: int, uc: ExportUseCase, region_cell: str, names: dict[str, str]
) -> tuple[int, list[str]]:
    # Dev is now folded into the combined ETL section above; this stub
    # remains for backwards compatibility with existing call sites.
    return row, []


def _write_etl_dev_section_OLD(
    ws: Worksheet, row: int, uc: ExportUseCase, region_cell: str, names: dict[str, str]
) -> tuple[int, list[str]]:
    if not (uc.etl_enabled and uc.etl_dev_enabled and uc.etl_dev_inputs):
        return row, []
    inp = uc.etl_dev_inputs
    aws_tab = _sheet_q(names["aws"])

    _band(ws, row, "ETL — Development", fill=BLUE, size=13)
    row += 1
    _sub_band(ws, row, "Inputs")
    row += 1
    inputs = {}
    inputs["devs"] = _input_row(ws, row, "Number of developers", inp.developers, fmt=INT); row += 1
    inputs["hours"] = _input_row(ws, row, "Active dev hours / day", inp.hours_per_day, fmt=NUM); row += 1
    inputs["days"] = _input_row(ws, row, "Dev working days / month", inp.days_per_month, fmt=INT); row += 1
    inputs["months"] = _input_row(ws, row, "Dev months", inp.months, fmt=INT); row += 1
    inputs["dbu_price"] = _input_row(ws, row, "All-Purpose DBU price ($)", 0.50, fmt=USD_PRECISE); row += 1

    _sub_band(ws, row, "Derived (formulas)")
    row += 1
    derived = {}
    # Cluster shaping rule from dev_cluster_config: keep simple — 2 workers per cluster
    derived["clusters"] = _formula_row(
        ws, row, "Number of clusters",
        f'IF({inputs["devs"]}<=4,1,IF({inputs["devs"]}<=10,2,2+INT(({inputs["devs"]}-11)/5)+1))', fmt=INT,
    ); row += 1
    derived["workers"] = _formula_row(
        ws, row, "Workers per cluster",
        f'IF({inputs["devs"]}<=3,2,4)', fmt=INT,
    ); row += 1
    derived["cluster_dbu_hr"] = _formula_row(ws, row, "Cluster DBU / hr", f'2+2*{derived["workers"]}', fmt=NUM); row += 1
    derived["total_dbu_hr"] = _formula_row(
        ws, row, "Total DBU/hr across clusters",
        f'{derived["cluster_dbu_hr"]}*{derived["clusters"]}', fmt=NUM,
    ); row += 1
    derived["dbu_monthly"] = _formula_row(
        ws, row, "Monthly DBU cost",
        f'{derived["total_dbu_hr"]}*{inputs["hours"]}*{inputs["days"]}*{inputs["dbu_price"]}', fmt=USD,
    ); row += 1
    derived["ec2_2xl"] = _formula_row(
        ws, row, "EC2 i3.2xlarge $/hr",
        f'VLOOKUP({region_cell},{aws_tab}!A:F,3,FALSE)', fmt=USD_PRECISE,
    ); row += 1
    derived["aws_monthly"] = _formula_row(
        ws, row, "Monthly AWS cost",
        f'(1+{derived["workers"]})*{derived["clusters"]}*{derived["ec2_2xl"]}*{inputs["hours"]}*{inputs["days"]}',
        fmt=USD,
    ); row += 1
    derived["monthly_base"] = _formula_row(
        ws, row, "Total monthly cost",
        f'{derived["dbu_monthly"]}+{derived["aws_monthly"]}', fmt=USD,
    ); row += 1

    _sub_band(ws, row, "Monthly cost (flat)")
    row += 1
    _month_header_row(ws, row)
    row += 1
    monthly_total_cell = _monthly_row_with_growth(
        ws, row, "ETL Dev — total/month", derived["monthly_base"], None,
        months_cell=inputs["months"],
    )
    row += 1
    return row, [monthly_total_cell]


def _write_warehouse_tem_section(
    ws: Worksheet,
    row: int,
    section_label: str,
    inp_prod: Optional[SqlSizingIn],
    inp_dev: Optional[SqlDevSizingIn],
    region_cell: str,
    names: dict[str, str],
) -> tuple[int, list[str]]:
    """SQL Analytics / BI Live — TEM-style combined Dev + Prod section.

    Layout per the PDF:
      [Header band]
      [Dev Period | Prod Period sub-headers]
      [Side-by-side inputs]
      [Side-by-side Compute Type / Drivers / Nodes / DBU/ph]
      [Total period months input]
      [Development Workloads month block (months 1..dev_months)]
      [Production Workloads month block (months dev_months+1..end)]
      [Combined Total per Month + Total per Year]
    """
    if inp_prod is None and inp_dev is None:
        return row, []

    aws_tab = _sheet_q(names["aws"])
    wh_tab = _sheet_q(names["wh"])
    shape_tab = _sheet_q(names["shape"])

    _band(ws, row, section_label, fill=BLUE_DARK, size=14, height=24); row += 1
    _two_col_period_headers(ws, row, "Development Period", "Production Period"); row += 1

    dev_inputs: dict[str, str] = {}
    prod_inputs: dict[str, str] = {}
    derived: dict[str, str] = {}

    # --- Inputs (side by side) ---
    # Dev rows show "N/A" when dev is disabled, matching the TEM PDF style.
    NA = "N/A"
    left, right = _two_col_pair_row(
        ws, row,
        "Developers", (inp_dev.developers if inp_dev else NA), left_fmt=(INT if inp_dev else None),
        right_label="Users", right_value=(inp_prod.users if inp_prod else NA), right_fmt=(INT if inp_prod else None),
    ); dev_inputs["devs"] = left or "B1"; prod_inputs["users"] = right or "E1"; row += 1

    left, right = _two_col_pair_row(
        ws, row,
        "Hours per day", (inp_dev.hours_per_day if inp_dev else NA), left_fmt=(NUM if inp_dev else None),
        right_label="Data per query, month 1 (GB)", right_value=(inp_prod.data_per_query_gb if inp_prod else NA), right_fmt=(NUM if inp_prod else None),
    ); dev_inputs["hours"] = left or "B1"; prod_inputs["data_gb"] = right or "E1"; row += 1

    left, right = _two_col_pair_row(
        ws, row,
        "Days per month", (inp_dev.days_per_month if inp_dev else NA), left_fmt=(INT if inp_dev else None),
        right_label="Hours per day (queries)", right_value=(inp_prod.uptime_hours_per_day if inp_prod else NA), right_fmt=(NUM if inp_prod else None),
    ); dev_inputs["days"] = left or "B1"; prod_inputs["hours"] = right or "E1"; row += 1

    left, right = _two_col_pair_row(
        ws, row,
        "Dev period (months)", (inp_dev.months if inp_dev else NA), left_fmt=(INT if inp_dev else None),
        right_label="Active days per month", right_value=(inp_prod.days_per_month if inp_prod else NA), right_fmt=(INT if inp_prod else None),
    ); dev_inputs["months"] = left or "B1"; prod_inputs["days"] = right or "E1"; row += 1

    left, right = _two_col_pair_row(
        ws, row,
        None, None,
        right_label="Annual data growth (%)", right_value=(inp_prod.annual_data_growth_pct if inp_prod else 0), right_fmt=NUM,
    ); prod_inputs["growth_pct"] = right or "E1"; row += 1

    # Concurrent users + clusters (derived, prod-side)
    if inp_prod:
        _, right = _two_col_pair_row(
            ws, row,
            None, None,
            right_label="Concurrent users", right_value=f"{prod_inputs['users']}*0.1",
            right_is_formula=True, right_fmt=NUM,
        ); derived["concurrent"] = right or "E1"; row += 1

        _, right = _two_col_pair_row(
            ws, row,
            None, None,
            right_label="Clusters", right_value=f"MAX(1, INT({derived['concurrent']}/10))",
            right_is_formula=True, right_fmt=INT,
        ); derived["clusters"] = right or "E1"; row += 1

    row += 1  # gap

    # --- Compute Type / Drivers / Nodes / DBU/ph (side by side) ---
    # Dev: cluster shape from dev_cluster_config — 2 workers if devs<=3 else 4; cluster count varies.
    # Prod: warehouse size from data per query (month 1) — picks driver + workers from Cluster Shapes tab.
    if inp_prod:
        # Pick month-1 warehouse size by data thresholds
        prod_size_expr = (
            f'IF({prod_inputs["data_gb"]}<10,"small",'
            f'IF({prod_inputs["data_gb"]}<100,"medium",'
            f'IF({prod_inputs["data_gb"]}<1024,"large","4x-large")))'
        )
        derived["prod_size_expr"] = prod_size_expr
        prod_size_label_expr = f"VLOOKUP({prod_size_expr},{wh_tab}!A:F,2,FALSE)"
        prod_driver_expr = f"VLOOKUP({prod_size_expr},{shape_tab}!A:C,2,FALSE)"
        prod_workers_expr = f"VLOOKUP({prod_size_expr},{shape_tab}!A:C,3,FALSE)"
        prod_dbu_ph_expr = f"VLOOKUP({prod_size_expr},{wh_tab}!A:F,3,FALSE)"
        prod_cost_hr_expr = f"VLOOKUP({prod_size_expr},{wh_tab}!A:F,6,FALSE)"
        prod_cost_day_expr = f"({prod_cost_hr_expr})*({derived['clusters']})*{prod_inputs['hours']}"
    else:
        prod_size_label_expr = '""'
        prod_driver_expr = '""'
        prod_workers_expr = "0"
        prod_dbu_ph_expr = "0"
        prod_cost_day_expr = "0"

    # Dev cluster shape (only meaningful when dev is enabled — show N/A otherwise)
    dev_workers_expr = f"IF({dev_inputs['devs']}<=3,2,4)" if inp_dev else None
    dev_clusters_expr = (
        f"IF({dev_inputs['devs']}<=4,1,IF({dev_inputs['devs']}<=10,2,2+INT(({dev_inputs['devs']}-11)/5)+1))"
        if inp_dev else None
    )
    dev_dbu_ph_expr = f"2+2*({dev_workers_expr})" if inp_dev else None

    # Warehouse Size — explicit row (Prod side gets the label)
    _two_col_pair_row(
        ws, row,
        "Compute Type" if inp_dev else None, ("i3.2xlarge" if inp_dev else "N/A"),
        right_label="Warehouse Size", right_value=prod_size_label_expr,
        right_is_formula=bool(inp_prod),
    ); row += 1

    _two_col_pair_row(
        ws, row,
        "Drivers" if inp_dev else None, (1 if inp_dev else "N/A"), left_fmt=(INT if inp_dev else None),
        right_label="Driver instance", right_value=prod_driver_expr,
        right_is_formula=bool(inp_prod),
    ); row += 1

    _two_col_pair_row(
        ws, row,
        "Nodes (workers/cluster)" if inp_dev else None,
        (dev_workers_expr if inp_dev else "N/A"),
        left_is_formula=bool(inp_dev), left_fmt=(INT if inp_dev else None),
        right_label="Worker instance + count",
        right_value=(f'"i3.2xlarge × "&{prod_workers_expr}' if inp_prod else '""'),
        right_is_formula=bool(inp_prod),
    ); row += 1

    _two_col_pair_row(
        ws, row,
        "DBU/ph" if inp_dev else None,
        (dev_dbu_ph_expr if inp_dev else "N/A"),
        left_is_formula=bool(inp_dev), left_fmt=(NUM if inp_dev else None),
        right_label="DBU/ph", right_value=prod_dbu_ph_expr,
        right_is_formula=bool(inp_prod), right_fmt=NUM,
    ); row += 1

    # Cost per Day (prod-side derived)
    if inp_prod:
        _two_col_pair_row(
            ws, row,
            None, None,
            right_label="Cost per Day (cluster × $/hr × hrs)",
            right_value=prod_cost_day_expr,
            right_is_formula=True, right_fmt=USD,
        ); row += 1
    row += 1

    # Total period (months) input — single row spanning the gap
    prod_months_cell = _input_row(
        ws, row, "Total period to size (months)", (inp_prod.months if inp_prod else (inp_dev.months if inp_dev else 12)),
        fmt=INT,
    )
    prod_inputs["total_months"] = prod_months_cell
    row += 1
    row += 1

    monthly_total_rows: list[int] = []

    # --- Development Workloads month block ---
    if inp_dev:
        _sub_band(ws, row, "Development Workloads"); row += 1
        _month_header_row(ws, row); row += 1

        _windowed_month_row(
            ws, row, "Development Hours per day",
            value_expr=dev_inputs["hours"],
            start_month_expr="1",
            end_month_expr=dev_inputs["months"],
            fmt=NUM,
        ); row += 1

        ec2_2xl_lookup = f"VLOOKUP({region_cell},{aws_tab}!A:F,3,FALSE)"
        dev_dbu_monthly_expr = (
            f"({dev_dbu_ph_expr})*({dev_clusters_expr})*{dev_inputs['hours']}*{dev_inputs['days']}*0.5"
        )
        _windowed_month_row(
            ws, row, "Interactive Compute - $DBU",
            value_expr=dev_dbu_monthly_expr,
            start_month_expr="1", end_month_expr=dev_inputs["months"],
            fmt=USD,
        ); row += 1

        dev_aws_monthly_expr = (
            f"(1+{dev_workers_expr})*({dev_clusters_expr})*({ec2_2xl_lookup})"
            f"*{dev_inputs['hours']}*{dev_inputs['days']}"
        )
        _windowed_month_row(
            ws, row, "AWS EC2 at List",
            value_expr=dev_aws_monthly_expr,
            start_month_expr="1", end_month_expr=dev_inputs["months"],
            fmt=USD,
        ); row += 1

        dev_total_row = row
        _windowed_month_row(
            ws, row, "Total per Month",
            value_expr=f"({dev_dbu_monthly_expr})+({dev_aws_monthly_expr})",
            start_month_expr="1", end_month_expr=dev_inputs["months"],
            fmt=USD, bold=True, fill=SECTION_BG,
        )
        monthly_total_rows.append(dev_total_row); row += 1
        row += 1

    # --- Production Workloads month block ---
    if inp_prod:
        _sub_band(ws, row, "Production Workloads"); row += 1
        _month_header_row(ws, row); row += 1

        prod_start_expr = f"({dev_inputs['months']})+1" if inp_dev else "1"
        prod_end_expr = (
            f"({dev_inputs['months']})+{prod_inputs['total_months']}"
            if inp_dev else prod_inputs["total_months"]
        )

        # Per-month: data grows, warehouse may step up. Recompute size each month.
        growth_factor_expr = f"(1+{prod_inputs['growth_pct']}/100)^(1/12)"
        ec2_2xl_lookup = f"VLOOKUP({region_cell},{aws_tab}!A:F,3,FALSE)"

        def _per_month_size_expr(m: int) -> str:
            offset = f"{m}-{prod_start_expr}"
            data_n = f"{prod_inputs['data_gb']}*({growth_factor_expr})^({offset})"
            return (
                f'IF({data_n}<10,"small",'
                f'IF({data_n}<100,"medium",'
                f'IF({data_n}<1024,"large","4x-large")))'
            )

        def _write_prod_warehouse_row(label: str, kind: str, fmt: str, bold: bool = False, fill: Optional[str] = None) -> int:
            """kind in {'dbu', 'aws', 'total'}."""
            nonlocal row
            _cell(ws, row, 1, label, indent=1, bold=bold, fill=fill)
            for m in range(1, MONTHS_DISPLAYED + 1):
                col = 1 + m
                gate = f"AND({m}>={prod_start_expr},{m}<={prod_end_expr})"
                size_expr = _per_month_size_expr(m)
                dbu_hr = f"VLOOKUP({size_expr},{wh_tab}!A:F,6,FALSE)"
                workers_n = f"VLOOKUP({size_expr},{shape_tab}!A:C,3,FALSE)"
                driver_n = f"VLOOKUP({size_expr},{shape_tab}!A:C,2,FALSE)"
                driver_hr = (
                    f'IF({driver_n}="i3.4xlarge",VLOOKUP({region_cell},{aws_tab}!A:F,4,FALSE),'
                    f'IF({driver_n}="i3.8xlarge",VLOOKUP({region_cell},{aws_tab}!A:F,5,FALSE),'
                    f'VLOOKUP({region_cell},{aws_tab}!A:F,6,FALSE)))'
                )
                aws_per_cluster_hr = f"({driver_hr})+({ec2_2xl_lookup})*({workers_n})"
                dbu_monthly = f"({dbu_hr})*({derived['clusters']})*{prod_inputs['hours']}*{prod_inputs['days']}"
                aws_monthly = f"({aws_per_cluster_hr})*({derived['clusters']})*{prod_inputs['hours']}*{prod_inputs['days']}"
                if kind == "dbu":
                    value_expr = dbu_monthly
                elif kind == "aws":
                    value_expr = aws_monthly
                else:
                    value_expr = f"({dbu_monthly})+({aws_monthly})"
                formula = f"=IF({gate},{value_expr},0)"
                _cell(ws, row, col, formula, align="right", fmt=fmt, bold=bold, fill=fill)
            year_col = 2 + MONTHS_DISPLAYED
            start_cell = f"{get_column_letter(2)}{row}"
            end_cell = f"{get_column_letter(1 + MONTHS_DISPLAYED)}{row}"
            _cell(ws, row, year_col, f"=SUM({start_cell}:{end_cell})",
                  bold=True, align="right", fmt=fmt, fill=TOTAL_BG)
            out_row = row
            row += 1
            return out_row

        _write_prod_warehouse_row("SQL Warehouse - $DBU", "dbu", USD)
        _write_prod_warehouse_row("AWS EC2 at List", "aws", USD)
        prod_total_row = _write_prod_warehouse_row(
            "Total per Month", "total", USD, bold=True, fill=SECTION_BG,
        )
        monthly_total_rows.append(prod_total_row); row += 1

    # --- Combined Total per Month + Total per Year ---
    combined_year_cell = _combined_total_row(ws, row, "Total per Month", monthly_total_rows)
    row += 1
    _cell(ws, row, 1, "Total per Year", bold=True, color="FFFFFF", fill=BLUE_DARK, indent=1)
    _cell(ws, row, 2, f"={combined_year_cell}", bold=True, color="FFFFFF",
          fill=BLUE_DARK, align="right", fmt=USD)
    for c in range(3, 4 + MONTHS_DISPLAYED):
        _cell(ws, row, c, "", fill=BLUE_DARK)
    ws.row_dimensions[row].height = 22
    row += 2

    return row, [combined_year_cell]


# Legacy stub — callers updated to use the TEM section directly.
def _write_warehouse_workload(
    ws: Worksheet, row: int, label: str, inp: SqlSizingIn, region_cell: str, names: dict[str, str],
    months_field: int,
) -> tuple[int, list[str]]:
    """SQL Analytics / BI Live — same warehouse model. `inp` is SqlSizingIn."""
    aws_tab = _sheet_q(names["aws"])
    wh_tab = _sheet_q(names["wh"])
    shape_tab = _sheet_q(names["shape"])

    _band(ws, row, label, fill=BLUE, size=13)
    row += 1
    _sub_band(ws, row, "Inputs")
    row += 1
    inputs = {}
    inputs["users"] = _input_row(ws, row, "Total users", inp.users, fmt=INT); row += 1
    inputs["data_gb"] = _input_row(ws, row, "Data per query, month 1 (GB)", inp.data_per_query_gb, fmt=NUM); row += 1
    inputs["hours"] = _input_row(ws, row, "Hours per day users actively query", inp.uptime_hours_per_day, fmt=NUM); row += 1
    inputs["days"] = _input_row(ws, row, "Active days per month", inp.days_per_month, fmt=INT); row += 1
    inputs["months"] = _input_row(ws, row, "Months to size", months_field, fmt=INT); row += 1
    inputs["growth_pct"] = _input_row(ws, row, "Annual data growth (%)", inp.annual_data_growth_pct, fmt=NUM); row += 1

    _sub_band(ws, row, "Derived (formulas) — month 1 sizing")
    row += 1
    derived = {}
    derived["concurrent"] = _formula_row(ws, row, "Concurrent users", f'{inputs["users"]}*0.1', fmt=NUM); row += 1
    derived["clusters"] = _formula_row(
        ws, row, "Clusters",
        f'MAX(1, INT({derived["concurrent"]}/10))', fmt=INT,
    ); row += 1
    derived["worker_hr"] = _formula_row(
        ws, row, "Worker $/hr (i3.2xlarge)",
        f'VLOOKUP({region_cell},{aws_tab}!A:F,3,FALSE)', fmt=USD_PRECISE,
    ); row += 1
    derived["growth_factor"] = _formula_row(
        ws, row, "Monthly growth factor",
        f'(1+{inputs["growth_pct"]}/100)^(1/12)', fmt=NUM,
    ); row += 1

    # Per-month re-sizing block — each month picks a warehouse size based on
    # grown data, looks up $/hr, computes cost.
    _sub_band(ws, row, "Per-month sizing + cost (data grows, warehouse may step up)")
    row += 1
    _month_header_row(ws, row)
    row += 1

    # Helper row: data per query at month n
    data_row = row
    _cell(ws, row, 1, "Data per query (GB)", indent=1, fill=DERIVED_BG)
    for m in range(1, MONTHS_DISPLAYED + 1):
        col = 1 + m
        formula = f'={inputs["data_gb"]}*{derived["growth_factor"]}^{m - 1}'
        _cell(ws, row, col, formula, align="right", fmt=NUM, fill=DERIVED_BG)
    _cell(ws, row, 2 + MONTHS_DISPLAYED, "", fill=DERIVED_BG)
    row += 1

    # Helper row: warehouse size at month n
    size_row = row
    _cell(ws, row, 1, "Warehouse size", indent=1, fill=DERIVED_BG)
    for m in range(1, MONTHS_DISPLAYED + 1):
        col = 1 + m
        data_cell = f"{get_column_letter(1 + m)}{data_row}"
        formula = (
            f'=IF({data_cell}<10,"small",'
            f'IF({data_cell}<100,"medium",'
            f'IF({data_cell}<1024,"large","4x-large")))'
        )
        _cell(ws, row, col, formula, align="right", fill=DERIVED_BG)
    _cell(ws, row, 2 + MONTHS_DISPLAYED, "", fill=DERIVED_BG)
    row += 1

    # Helper row: $/hr per cluster at month n (from Warehouse Prices)
    cost_hr_row = row
    _cell(ws, row, 1, "$/hr per cluster", indent=1, fill=DERIVED_BG)
    for m in range(1, MONTHS_DISPLAYED + 1):
        col = 1 + m
        size_cell = f"{get_column_letter(1 + m)}{size_row}"
        formula = f"=VLOOKUP({size_cell},{wh_tab}!A:F,6,FALSE)"
        _cell(ws, row, col, formula, align="right", fmt=USD, fill=DERIVED_BG)
    _cell(ws, row, 2 + MONTHS_DISPLAYED, "", fill=DERIVED_BG)
    row += 1

    # Helper row: per-cluster AWS $/hr at month n (driver lookup + workers × i3.2xl)
    aws_hr_row = row
    _cell(ws, row, 1, "AWS $/hr per cluster", indent=1, fill=DERIVED_BG)
    for m in range(1, MONTHS_DISPLAYED + 1):
        col = 1 + m
        size_cell = f"{get_column_letter(1 + m)}{size_row}"
        driver_lookup = f"VLOOKUP({size_cell},{shape_tab}!A:C,2,FALSE)"
        workers_lookup = f"VLOOKUP({size_cell},{shape_tab}!A:C,3,FALSE)"
        driver_hr = (
            f'IF({driver_lookup}="i3.4xlarge",VLOOKUP({region_cell},{aws_tab}!A:F,4,FALSE),'
            f'IF({driver_lookup}="i3.8xlarge",VLOOKUP({region_cell},{aws_tab}!A:F,5,FALSE),'
            f'VLOOKUP({region_cell},{aws_tab}!A:F,6,FALSE)))'
        )
        formula = f"={driver_hr}+{derived['worker_hr']}*{workers_lookup}"
        _cell(ws, row, col, formula, align="right", fmt=USD_PRECISE, fill=DERIVED_BG)
    _cell(ws, row, 2 + MONTHS_DISPLAYED, "", fill=DERIVED_BG)
    row += 1

    # Total per Month + Total per Year, capped at months input
    _cell(ws, row, 1, f"{label} — total/month", indent=1)
    for m in range(1, MONTHS_DISPLAYED + 1):
        col = 1 + m
        cost_cell = f"{get_column_letter(1 + m)}{cost_hr_row}"
        aws_cell = f"{get_column_letter(1 + m)}{aws_hr_row}"
        formula = (
            f"=IF({m}<={inputs['months']},"
            f"({cost_cell}+{aws_cell})*{derived['clusters']}*{inputs['hours']}*{inputs['days']},0)"
        )
        _cell(ws, row, col, formula, align="right", fmt=USD)
    year_col = 2 + MONTHS_DISPLAYED
    start_cell = f"{get_column_letter(2)}{row}"
    end_cell = f"{get_column_letter(1 + MONTHS_DISPLAYED)}{row}"
    monthly_total_cell = f"{get_column_letter(year_col)}{row}"
    _cell(ws, row, year_col, f"=SUM({start_cell}:{end_cell})", bold=True, align="right", fmt=USD, fill=TOTAL_BG)
    row += 1

    return row, [monthly_total_cell]


def _write_bi_daily_section(
    ws: Worksheet, row: int, uc: ExportUseCase, region_cell: str, names: dict[str, str]
) -> tuple[int, list[str]]:
    """BI — Daily Dashboard Refresh, TEM-style prod-only section."""
    if not (uc.bi_enabled and uc.bi_daily_enabled and uc.bi_daily_inputs):
        return row, []
    inp = uc.bi_daily_inputs
    aws_tab = _sheet_q(names["aws"])
    wh_tab = _sheet_q(names["wh"])
    shape_tab = _sheet_q(names["shape"])

    _band(ws, row, "BI — Daily Dashboard Refresh", fill=BLUE_DARK, size=14, height=24); row += 1
    _two_col_period_headers(ws, row, "", "Production Period"); row += 1

    p_in: dict[str, str] = {}
    _, right = _two_col_pair_row(
        ws, row, None, None,
        right_label="Daily dashboards", right_value=inp.daily_reports, right_fmt=INT,
    ); p_in["reports"] = right or "E1"; row += 1
    _, right = _two_col_pair_row(
        ws, row, None, None,
        right_label="Refresh minutes per dashboard", right_value=inp.refresh_minutes_per_report, right_fmt=NUM,
    ); p_in["mins"] = right or "E1"; row += 1
    _, right = _two_col_pair_row(
        ws, row, None, None,
        right_label="Data per refresh, month 1 (GB)", right_value=inp.data_per_refresh_gb, right_fmt=NUM,
    ); p_in["data_gb"] = right or "E1"; row += 1
    _, right = _two_col_pair_row(
        ws, row, None, None,
        right_label="Days per month", right_value=inp.days_per_month, right_fmt=INT,
    ); p_in["days"] = right or "E1"; row += 1
    _, right = _two_col_pair_row(
        ws, row, None, None,
        right_label="Annual data growth (%)", right_value=inp.annual_data_growth_pct, right_fmt=NUM,
    ); p_in["growth_pct"] = right or "E1"; row += 1
    _, right = _two_col_pair_row(
        ws, row, None, None,
        right_label="Total refresh hours / day",
        right_value=f"{p_in['reports']}*{p_in['mins']}/60", right_is_formula=True, right_fmt=NUM,
    ); refresh_hrs = right or "E1"; row += 1
    row += 1

    # Compute config — warehouse from data per refresh
    size_expr = (
        f'IF({p_in["data_gb"]}<10,"small",'
        f'IF({p_in["data_gb"]}<100,"medium",'
        f'IF({p_in["data_gb"]}<1024,"large","4x-large")))'
    )
    size_label_expr = f"VLOOKUP({size_expr},{wh_tab}!A:F,2,FALSE)"
    driver_expr = f"VLOOKUP({size_expr},{shape_tab}!A:C,2,FALSE)"
    workers_expr = f"VLOOKUP({size_expr},{shape_tab}!A:C,3,FALSE)"
    dbu_ph_expr = f"VLOOKUP({size_expr},{wh_tab}!A:F,3,FALSE)"
    cost_hr_expr = f"VLOOKUP({size_expr},{wh_tab}!A:F,6,FALSE)"
    cost_day_expr = f"({cost_hr_expr})*({refresh_hrs})"

    _two_col_pair_row(ws, row, None, None, right_label="Warehouse Size", right_value=size_label_expr, right_is_formula=True); row += 1
    _two_col_pair_row(ws, row, None, None, right_label="Driver instance", right_value=driver_expr, right_is_formula=True); row += 1
    _two_col_pair_row(ws, row, None, None, right_label="Drivers", right_value=1, right_fmt=INT); row += 1
    _two_col_pair_row(ws, row, None, None, right_label="Worker instance + count", right_value=f'"i3.2xlarge × "&{workers_expr}', right_is_formula=True); row += 1
    _two_col_pair_row(ws, row, None, None, right_label="DBU/ph", right_value=dbu_ph_expr, right_is_formula=True, right_fmt=NUM); row += 1
    _two_col_pair_row(ws, row, None, None, right_label="Cost per Day", right_value=cost_day_expr, right_is_formula=True, right_fmt=USD); row += 1
    row += 1

    months_cell = _input_row(ws, row, "Total period to size (months)", inp.months, fmt=INT)
    row += 1
    row += 1

    # Production Workloads month block (per-month re-sizing with growth)
    _sub_band(ws, row, "Production Workloads"); row += 1
    _month_header_row(ws, row); row += 1

    growth_factor_expr = f"(1+{p_in['growth_pct']}/100)^(1/12)"
    ec2_2xl_lookup = f"VLOOKUP({region_cell},{aws_tab}!A:F,3,FALSE)"

    def _per_month_size(m: int) -> str:
        offset = f"{m}-1"
        data_n = f"{p_in['data_gb']}*({growth_factor_expr})^({offset})"
        return (
            f'IF({data_n}<10,"small",'
            f'IF({data_n}<100,"medium",'
            f'IF({data_n}<1024,"large","4x-large")))'
        )

    def _write_row(label: str, kind: str, fmt: str, bold: bool = False, fill: Optional[str] = None) -> int:
        nonlocal row
        _cell(ws, row, 1, label, indent=1, bold=bold, fill=fill)
        for m in range(1, MONTHS_DISPLAYED + 1):
            col = 1 + m
            gate = f"{m}<={months_cell}"
            size_n = _per_month_size(m)
            dbu_hr = f"VLOOKUP({size_n},{wh_tab}!A:F,6,FALSE)"
            workers_n = f"VLOOKUP({size_n},{shape_tab}!A:C,3,FALSE)"
            driver_n = f"VLOOKUP({size_n},{shape_tab}!A:C,2,FALSE)"
            driver_hr = (
                f'IF({driver_n}="i3.4xlarge",VLOOKUP({region_cell},{aws_tab}!A:F,4,FALSE),'
                f'IF({driver_n}="i3.8xlarge",VLOOKUP({region_cell},{aws_tab}!A:F,5,FALSE),'
                f'VLOOKUP({region_cell},{aws_tab}!A:F,6,FALSE)))'
            )
            aws_per_cluster = f"({driver_hr})+({ec2_2xl_lookup})*({workers_n})"
            dbu_monthly = f"({dbu_hr})*({refresh_hrs})*{p_in['days']}"
            aws_monthly = f"({aws_per_cluster})*({refresh_hrs})*{p_in['days']}"
            if kind == "dbu":
                value_expr = dbu_monthly
            elif kind == "aws":
                value_expr = aws_monthly
            else:
                value_expr = f"({dbu_monthly})+({aws_monthly})"
            formula = f"=IF({gate},{value_expr},0)"
            _cell(ws, row, col, formula, align="right", fmt=fmt, bold=bold, fill=fill)
        year_col = 2 + MONTHS_DISPLAYED
        start_cell = f"{get_column_letter(2)}{row}"
        end_cell = f"{get_column_letter(1 + MONTHS_DISPLAYED)}{row}"
        _cell(ws, row, year_col, f"=SUM({start_cell}:{end_cell})",
              bold=True, align="right", fmt=fmt, fill=TOTAL_BG)
        out = row; row += 1; return out

    _write_row("SQL Warehouse - $DBU", "dbu", USD)
    _write_row("AWS EC2 at List", "aws", USD)
    prod_total_row = _write_row("Total per Month", "total", USD, bold=True, fill=SECTION_BG)
    row += 1

    combined_year_cell = _combined_total_row(ws, row, "Total per Month", [prod_total_row])
    row += 1
    _cell(ws, row, 1, "Total per Year", bold=True, color="FFFFFF", fill=BLUE_DARK, indent=1)
    _cell(ws, row, 2, f"={combined_year_cell}", bold=True, color="FFFFFF",
          fill=BLUE_DARK, align="right", fmt=USD)
    for c in range(3, 4 + MONTHS_DISPLAYED):
        _cell(ws, row, c, "", fill=BLUE_DARK)
    ws.row_dimensions[row].height = 22
    row += 2
    return row, [combined_year_cell]


def _write_bi_daily_section_OLD(
    ws: Worksheet, row: int, uc: ExportUseCase, region_cell: str, names: dict[str, str]
) -> tuple[int, list[str]]:
    if not (uc.bi_enabled and uc.bi_daily_enabled and uc.bi_daily_inputs):
        return row, []
    inp = uc.bi_daily_inputs
    aws_tab = _sheet_q(names["aws"])
    wh_tab = _sheet_q(names["wh"])
    shape_tab = _sheet_q(names["shape"])

    _band(ws, row, "BI — Daily Dashboard Refresh", fill=BLUE, size=13)
    row += 1
    _sub_band(ws, row, "Inputs")
    row += 1
    inputs = {}
    inputs["reports"] = _input_row(ws, row, "Daily dashboards", inp.daily_reports, fmt=INT); row += 1
    inputs["mins"] = _input_row(ws, row, "Refresh minutes per dashboard", inp.refresh_minutes_per_report, fmt=NUM); row += 1
    inputs["data_gb"] = _input_row(ws, row, "Data per refresh, month 1 (GB)", inp.data_per_refresh_gb, fmt=NUM); row += 1
    inputs["days"] = _input_row(ws, row, "Days per month", inp.days_per_month, fmt=INT); row += 1
    inputs["months"] = _input_row(ws, row, "Months to size", inp.months, fmt=INT); row += 1
    inputs["growth_pct"] = _input_row(ws, row, "Annual data growth (%)", inp.annual_data_growth_pct, fmt=NUM); row += 1

    _sub_band(ws, row, "Derived (formulas)")
    row += 1
    derived = {}
    derived["size"] = _formula_row(
        ws, row, "Warehouse size",
        f'IF({inputs["data_gb"]}<10,"small",IF({inputs["data_gb"]}<100,"medium",IF({inputs["data_gb"]}<1024,"large","4x-large")))',
    ); row += 1
    derived["refresh_hrs"] = _formula_row(
        ws, row, "Total refresh hours / day",
        f'{inputs["reports"]}*{inputs["mins"]}/60', fmt=NUM,
    ); row += 1
    derived["wh_cost_hr"] = _formula_row(
        ws, row, "$/hr per cluster (post-discount)",
        f'VLOOKUP({derived["size"]},{wh_tab}!A:F,6,FALSE)', fmt=USD,
    ); row += 1
    derived["workers"] = _formula_row(
        ws, row, "Workers per cluster",
        f'VLOOKUP({derived["size"]},{shape_tab}!A:C,3,FALSE)', fmt=INT,
    ); row += 1
    derived["driver"] = _formula_row(
        ws, row, "Driver instance",
        f'VLOOKUP({derived["size"]},{shape_tab}!A:C,2,FALSE)',
    ); row += 1
    derived["driver_hr"] = _formula_row(
        ws, row, "Driver $/hr",
        f'IF({derived["driver"]}="i3.4xlarge",VLOOKUP({region_cell},{aws_tab}!A:F,4,FALSE),'
        f'IF({derived["driver"]}="i3.8xlarge",VLOOKUP({region_cell},{aws_tab}!A:F,5,FALSE),'
        f'VLOOKUP({region_cell},{aws_tab}!A:F,6,FALSE)))',
        fmt=USD_PRECISE,
    ); row += 1
    derived["worker_hr"] = _formula_row(
        ws, row, "Worker $/hr (i3.2xlarge)",
        f'VLOOKUP({region_cell},{aws_tab}!A:F,3,FALSE)', fmt=USD_PRECISE,
    ); row += 1
    derived["per_cluster_aws_hr"] = _formula_row(
        ws, row, "Per-cluster AWS $/hr",
        f'{derived["driver_hr"]}+{derived["worker_hr"]}*{derived["workers"]}', fmt=USD_PRECISE,
    ); row += 1
    derived["dbu_monthly"] = _formula_row(
        ws, row, "Monthly DBU cost",
        f'{derived["wh_cost_hr"]}*{derived["refresh_hrs"]}*{inputs["days"]}', fmt=USD,
    ); row += 1
    derived["aws_monthly"] = _formula_row(
        ws, row, "Monthly AWS cost",
        f'{derived["per_cluster_aws_hr"]}*{derived["refresh_hrs"]}*{inputs["days"]}', fmt=USD,
    ); row += 1
    derived["monthly_base"] = _formula_row(
        ws, row, "Total monthly cost (month 1)",
        f'{derived["dbu_monthly"]}+{derived["aws_monthly"]}', fmt=USD,
    ); row += 1
    derived["growth_factor"] = _formula_row(
        ws, row, "Monthly growth factor",
        f'(1+{inputs["growth_pct"]}/100)^(1/12)', fmt=NUM,
    ); row += 1

    _sub_band(ws, row, "Monthly cost (compounds with growth)")
    row += 1
    _month_header_row(ws, row)
    row += 1
    monthly_total_cell = _monthly_row_with_growth(
        ws, row, "BI Daily — total/month", derived["monthly_base"], derived["growth_factor"],
        months_cell=inputs["months"],
    )
    row += 1
    return row, [monthly_total_cell]


def _write_aiml_combined_section(
    ws: Worksheet, row: int, uc: ExportUseCase, region_cell: str, names: dict[str, str]
) -> tuple[int, list[str]]:
    """AI / ML — TEM-style combined Training (Dev) + Serving (Prod) section."""
    if not uc.aiml_enabled:
        return row, []
    has_train = bool(uc.aiml_training_enabled and uc.aiml_training_inputs)
    has_serve = bool(uc.aiml_serving_enabled and uc.aiml_serving_inputs)
    if not (has_train or has_serve):
        return row, []

    gpu_tab = _sheet_q(names["gpu_train"])
    cpu_tab = _sheet_q(names["cpu_train"])
    serve_tab = _sheet_q(names["serve"])

    # Pick the right training tier tab + columns based on training_compute.
    # gpu_training_tiers: A=tier B=label C=gpu_model D=instance E=gpus F=aws_hr G=dbu_hr H=list_dbu
    # cpu_training_tiers: A=tier B=label C=instance D=workers E=aws_hr F=dbu_hr G=list_dbu
    is_cpu_train = bool(uc.aiml_training_inputs and uc.aiml_training_inputs.training_compute == "cpu")
    train_tab = cpu_tab if is_cpu_train else gpu_tab
    train_cols: dict[str, tuple[str, int]] = (
        {
            "instance": ("A:G", 3),
            "units": ("A:G", 4),
            "dbu_per_unit": ("A:G", 6),
            "aws_per_unit": ("A:G", 5),
            "list_dbu": ("A:G", 7),
        }
        if is_cpu_train
        else {
            "instance": ("A:H", 4),
            "units": ("A:H", 5),
            "dbu_per_unit": ("A:H", 7),
            "aws_per_unit": ("A:H", 6),
            "list_dbu": ("A:H", 8),
        }
    )

    _band(ws, row, "AI / ML", fill=BLUE_DARK, size=14, height=24); row += 1
    _two_col_period_headers(ws, row, "Training Period" if has_train else "", "Serving Period" if has_serve else ""); row += 1

    t = uc.aiml_training_inputs
    s = uc.aiml_serving_inputs

    train_in: dict[str, str] = {}
    serve_in: dict[str, str] = {}

    # Pair training inputs (7) with serving inputs (varies by mode)
    left, right = _two_col_pair_row(
        ws, row,
        "Model type" if has_train else None, (t.model_type if t else None),
        right_label="Mode" if has_serve else None, right_value=(s.mode if s else None),
    ); train_in["model_type"] = left or "B1"; serve_in["mode"] = right or "E1"; row += 1

    left, right = _two_col_pair_row(
        ws, row,
        "Number of models" if has_train else None, (t.num_models if t else None), left_fmt=INT,
        right_label="Compute (cpu/gpu)" if has_serve else None, right_value=(s.compute if s else None),
    ); train_in["num_models"] = left or "B1"; serve_in["compute"] = right or "E1"; row += 1

    left, right = _two_col_pair_row(
        ws, row,
        "Retrain cadence" if has_train else None, (t.retrain_cadence if t else None),
        right_label="Model size (GB)" if has_serve else None, right_value=(s.model_size_gb if s else 0), right_fmt=NUM,
    ); train_in["cadence"] = left or "B1"; serve_in["model_gb"] = right or "E1"; row += 1

    left, right = _two_col_pair_row(
        ws, row,
        "Training data per model (GB)" if has_train else None, (t.training_data_gb_per_model if t else None), left_fmt=NUM,
        right_label=("Records per run" if (s and s.mode == "batch") else "Queries per second") if has_serve else None,
        right_value=((s.records_per_run if s.mode == "batch" else s.queries_per_second) if s else None),
        right_fmt=(INT if (s and s.mode == "batch") else NUM),
    ); train_in["data_gb"] = left or "B1"; serve_in["qps_or_records"] = right or "E1"; row += 1

    tier_str = ((t.cpu_tier if t.training_compute == "cpu" else t.gpu_tier) or "medium") if t else None
    train_compute_label = (
        "CPU tier (small/medium/large)" if (t and t.training_compute == "cpu") else "GPU tier (small/medium/large)"
    )
    left, right = _two_col_pair_row(
        ws, row,
        train_compute_label if has_train else None, tier_str,
        right_label=("Latency per record (sec)" if (s and s.mode == "batch") else "Latency per request (sec)") if has_serve else None,
        right_value=((s.latency_per_record_sec if s.mode == "batch" else s.model_execution_latency_sec) if s else None),
        right_fmt=NUM,
    ); train_in["tier"] = left or "B1"; serve_in["latency"] = right or "E1"; row += 1

    left, right = _two_col_pair_row(
        ws, row,
        "Hours per run (0=auto)" if has_train else None, ((t.hours_per_run or 0) if t else None), left_fmt=NUM,
        right_label=("Runs per month" if (s and s.mode == "batch") else "Uptime hours / day") if has_serve else None,
        right_value=((s.runs_per_month if s.mode == "batch" else s.uptime_hours_per_day) if s else None),
        right_fmt=NUM,
    ); train_in["hours"] = left or "B1"; serve_in["runs_or_uptime"] = right or "E1"; row += 1

    left, right = _two_col_pair_row(
        ws, row,
        "Training period (months)" if has_train else None, (t.training_period_months if t else None), left_fmt=INT,
        right_label="Days per month" if has_serve else None, right_value=(s.days_per_month if s else None), right_fmt=INT,
    ); train_in["months"] = left or "B1"; serve_in["days"] = right or "E1"; row += 1

    left, right = _two_col_pair_row(
        ws, row,
        None, None,
        right_label="Serving period (months)" if has_serve else None, right_value=(s.months if s else None), right_fmt=INT,
    ); serve_in["months"] = right or "E1"; row += 1

    row += 1

    # Compute config — Training tier instance | Serving compute
    if has_train:
        instance_expr = f"VLOOKUP({train_in['tier']},{train_tab}!{train_cols['instance'][0]},{train_cols['instance'][1]},FALSE)"
        gpus_expr = f"VLOOKUP({train_in['tier']},{train_tab}!{train_cols['units'][0]},{train_cols['units'][1]},FALSE)"
        dbu_gpu_expr = f"VLOOKUP({train_in['tier']},{train_tab}!{train_cols['dbu_per_unit'][0]},{train_cols['dbu_per_unit'][1]},FALSE)"
    else:
        instance_expr = '""'; gpus_expr = "0"; dbu_gpu_expr = "0"

    _two_col_pair_row(
        ws, row,
        "Compute Type" if has_train else None, instance_expr if has_train else None,
        left_is_formula=has_train,
        right_label="Compute" if has_serve else None,
        right_value=(s.compute.upper() if s else None),
    ); row += 1
    _two_col_pair_row(
        ws, row,
        "Drivers" if has_train else None, 1 if has_train else None, left_fmt=INT,
        right_label="Endpoint tier" if has_serve else None,
        right_value="(per Serving Tiers)" if has_serve else None,
    ); row += 1
    _two_col_pair_row(
        ws, row,
        "Nodes (GPUs)" if has_train else None, gpus_expr if has_train else None,
        left_is_formula=has_train, left_fmt=INT,
        right_label="(auto-picked)" if has_serve else None, right_value="",
    ); row += 1
    _two_col_pair_row(
        ws, row,
        "DBU/ph per GPU" if has_train else None, dbu_gpu_expr if has_train else None,
        left_is_formula=has_train, left_fmt=NUM,
        right_label="DBU/ph (tier max)" if has_serve else None,
        right_value="", right_fmt=NUM,
    ); row += 1
    row += 1

    monthly_total_rows: list[int] = []

    # --- Training (Dev-like) month block ---
    if has_train:
        _sub_band(ws, row, "Training Workloads"); row += 1
        _month_header_row(ws, row); row += 1

        rpm_expr = (
            f'IF(LOWER({train_in["cadence"]})="continuous",30,'
            f'IF(LOWER({train_in["cadence"]})="daily",30,'
            f'IF(LOWER({train_in["cadence"]})="weekly",4.33,'
            f'IF(LOWER({train_in["cadence"]})="monthly",1,'
            f'IF(LOWER({train_in["cadence"]})="quarterly",1/3,1/{train_in["months"]})))))'
        )
        throughput_expr = (
            f'IF(LOWER({train_in["tier"]})="small",20,'
            f'IF(LOWER({train_in["tier"]})="medium",100,400))'
        )
        hours_per_run_expr = (
            f'IF({train_in["hours"]}=0,MAX(0.5,{train_in["data_gb"]}/({throughput_expr})),{train_in["hours"]})'
        )
        # CPU training has lower throughput than GPU.
        if is_cpu_train:
            throughput_expr = (
                f'IF(LOWER({train_in["tier"]})="small",5,'
                f'IF(LOWER({train_in["tier"]})="medium",15,50))'
            )
            hours_per_run_expr = (
                f'IF({train_in["hours"]}=0,MAX(0.5,{train_in["data_gb"]}/({throughput_expr})),{train_in["hours"]})'
            )

        gpu_hrs_per_mo_expr = f"({hours_per_run_expr})*({rpm_expr})*{train_in['num_models']}*({gpus_expr})"
        list_dbu_expr = f"VLOOKUP({train_in['tier']},{train_tab}!{train_cols['list_dbu'][0]},{train_cols['list_dbu'][1]},FALSE)"
        aws_gpu_hr_expr = f"VLOOKUP({train_in['tier']},{train_tab}!{train_cols['aws_per_unit'][0]},{train_cols['aws_per_unit'][1]},FALSE)"

        dbu_monthly_expr = f"({dbu_gpu_expr})*({list_dbu_expr})*({gpu_hrs_per_mo_expr})"
        aws_monthly_expr = f"({aws_gpu_hr_expr})*({gpu_hrs_per_mo_expr})"

        train_dbu_label = "CPU Jobs Compute - $DBU" if is_cpu_train else "GPU Jobs Compute - $DBU"
        _windowed_month_row(
            ws, row, train_dbu_label,
            value_expr=dbu_monthly_expr,
            start_month_expr="1", end_month_expr=train_in["months"], fmt=USD,
        ); row += 1
        _windowed_month_row(
            ws, row, "AWS EC2 at List",
            value_expr=aws_monthly_expr,
            start_month_expr="1", end_month_expr=train_in["months"], fmt=USD,
        ); row += 1
        train_total_row = row
        _windowed_month_row(
            ws, row, "Total per Month",
            value_expr=f"({dbu_monthly_expr})+({aws_monthly_expr})",
            start_month_expr="1", end_month_expr=train_in["months"],
            fmt=USD, bold=True, fill=SECTION_BG,
        )
        monthly_total_rows.append(train_total_row); row += 1
        row += 1

    # --- Serving (Prod-like) month block ---
    if has_serve:
        _sub_band(ws, row, "Production Workloads"); row += 1
        _month_header_row(ws, row); row += 1

        serve_start_expr = f"({train_in['months']})+1" if has_train else "1"
        serve_end_expr = (
            f"({train_in['months']})+{serve_in['months']}" if has_train else serve_in["months"]
        )

        # Pick serving tier by compute + concurrency + model size
        if s and s.mode == "batch":
            concurrency_expr = "1"
        else:
            concurrency_expr = f"{serve_in['qps_or_records']}*{serve_in['latency']}"

        # Use a simpler tier-picker via SUMPRODUCT-style selection
        tier_filter = (
            f'({serve_tab}!A:A={serve_in["compute"]})*'
            f'({serve_tab}!E:E>={concurrency_expr})*'
            f'IF({serve_in["compute"]}="gpu",{serve_tab}!G:G>={serve_in["model_gb"]},1)'
        )
        dbu_max_expr = f"INDEX({serve_tab}!F:F, MATCH(1, {tier_filter}, 0))"
        list_dbu_expr = f"INDEX({serve_tab}!H:H, MATCH(1, {tier_filter}, 0))"

        if s and s.mode == "batch":
            runtime_per_mo_expr = (
                f"{serve_in['qps_or_records']}*{serve_in['latency']}/3600*{serve_in['runs_or_uptime']}"
            )
            cost_per_month_expr = f"({dbu_max_expr})*({list_dbu_expr})*({runtime_per_mo_expr})"
            dbu_label = "Model Serving (Batch) - $DBU"
        else:
            billable_hrs = serve_in["runs_or_uptime"]  # uptime
            cost_per_month_expr = (
                f"({dbu_max_expr})*({list_dbu_expr})*"
                f"{billable_hrs}*{serve_in['days']}"
            )
            dbu_label = "Model Serving (Real-Time) - $DBU"

        def _write_serve(label: str, value_expr: str, fmt: str, bold: bool = False, fill: Optional[str] = None) -> int:
            nonlocal row
            _cell(ws, row, 1, label, indent=1, bold=bold, fill=fill)
            for m in range(1, MONTHS_DISPLAYED + 1):
                col = 1 + m
                gate = f"AND({m}>={serve_start_expr},{m}<={serve_end_expr})"
                formula = f"=IF({gate},{value_expr},0)"
                _cell(ws, row, col, formula, align="right", fmt=fmt, bold=bold, fill=fill)
            year_col = 2 + MONTHS_DISPLAYED
            start_cell = f"{get_column_letter(2)}{row}"
            end_cell = f"{get_column_letter(1 + MONTHS_DISPLAYED)}{row}"
            _cell(ws, row, year_col, f"=SUM({start_cell}:{end_cell})",
                  bold=True, align="right", fmt=fmt, fill=TOTAL_BG)
            out = row; row += 1; return out

        _write_serve(dbu_label, cost_per_month_expr, USD)
        # Serving has no separate AWS line (it's bundled into DBU pricing) — but
        # to match TEM format show a row for visual symmetry, set to 0.
        _write_serve("AWS EC2 at List (bundled)", "0", USD)
        serve_total_row = _write_serve(
            "Total per Month", cost_per_month_expr, USD, bold=True, fill=SECTION_BG,
        )
        monthly_total_rows.append(serve_total_row); row += 1

    # Combined Total per Month + Total per Year
    combined_year_cell = _combined_total_row(ws, row, "Total per Month", monthly_total_rows)
    row += 1
    _cell(ws, row, 1, "Total per Year", bold=True, color="FFFFFF", fill=BLUE_DARK, indent=1)
    _cell(ws, row, 2, f"={combined_year_cell}", bold=True, color="FFFFFF",
          fill=BLUE_DARK, align="right", fmt=USD)
    for c in range(3, 4 + MONTHS_DISPLAYED):
        _cell(ws, row, c, "", fill=BLUE_DARK)
    ws.row_dimensions[row].height = 22
    row += 2
    return row, [combined_year_cell]


def _write_aiml_training_section(
    ws: Worksheet, row: int, uc: ExportUseCase, region_cell: str, names: dict[str, str]
) -> tuple[int, list[str]]:
    # Folded into _write_aiml_combined_section.
    return row, []


def _write_aiml_serving_section(
    ws: Worksheet, row: int, uc: ExportUseCase, region_cell: str, names: dict[str, str]
) -> tuple[int, list[str]]:
    # Folded into _write_aiml_combined_section.
    return row, []


def _write_aiml_training_section_OLD(
    ws: Worksheet, row: int, uc: ExportUseCase, region_cell: str, names: dict[str, str]
) -> tuple[int, list[str]]:
    if not (uc.aiml_enabled and uc.aiml_training_enabled and uc.aiml_training_inputs):
        return row, []
    inp = uc.aiml_training_inputs
    gpu_tab = _sheet_q(names["gpu_train"])

    _band(ws, row, "AI / ML — Training", fill=BLUE, size=13)
    row += 1
    _sub_band(ws, row, "Inputs")
    row += 1
    inputs = {}
    inputs["model_type"] = _input_row(ws, row, "Model type (classical / deep_learning / llm_finetune / embeddings)", inp.model_type); row += 1
    inputs["num_models"] = _input_row(ws, row, "Number of models", inp.num_models, fmt=INT); row += 1
    inputs["cadence"] = _input_row(ws, row, "Retrain cadence (continuous/daily/weekly/monthly/quarterly/once)", inp.retrain_cadence); row += 1
    inputs["data_gb"] = _input_row(ws, row, "Training data per model (GB)", inp.training_data_gb_per_model, fmt=NUM); row += 1
    # Resolve the auto-pick at export time so the user can override the tier string here.
    tier_str = (inp.cpu_tier if inp.training_compute == "cpu" else inp.gpu_tier) or "medium"
    inputs["tier"] = _input_row(ws, row, "Training tier (small / medium / large)", tier_str); row += 1
    inputs["hours"] = _input_row(ws, row, "Hours per run (0 = auto)", inp.hours_per_run or 0, fmt=NUM); row += 1
    inputs["months"] = _input_row(ws, row, "Training period (months)", inp.training_period_months, fmt=INT); row += 1

    _sub_band(ws, row, "Derived (formulas)")
    row += 1
    derived = {}
    derived["rpm"] = _formula_row(
        ws, row, "Runs per month",
        f'IF(LOWER({inputs["cadence"]})="continuous",30,IF(LOWER({inputs["cadence"]})="daily",30,'
        f'IF(LOWER({inputs["cadence"]})="weekly",4.33,IF(LOWER({inputs["cadence"]})="monthly",1,'
        f'IF(LOWER({inputs["cadence"]})="quarterly",1/3,1/{inputs["months"]})))))', fmt=NUM,
    ); row += 1
    # Auto hours: throughput from tier (Small=20, Medium=100, Large=400 GB/hr)
    derived["throughput"] = _formula_row(
        ws, row, "Throughput GB/hr (per tier)",
        f'IF(LOWER({inputs["tier"]})="small",20,IF(LOWER({inputs["tier"]})="medium",100,400))', fmt=NUM,
    ); row += 1
    derived["hours_per_run"] = _formula_row(
        ws, row, "Hours per run (final)",
        f'IF({inputs["hours"]}=0,MAX(0.5,{inputs["data_gb"]}/{derived["throughput"]}),{inputs["hours"]})', fmt=NUM,
    ); row += 1
    derived["gpus_per_run"] = _formula_row(
        ws, row, "GPUs per run (from tier)",
        f'VLOOKUP({inputs["tier"]},{gpu_tab}!A:I,5,FALSE)', fmt=INT,
    ); row += 1
    derived["dbu_per_gpu_hr"] = _formula_row(
        ws, row, "DBU/hr per GPU",
        f'VLOOKUP({inputs["tier"]},{gpu_tab}!A:I,7,FALSE)', fmt=NUM,
    ); row += 1
    derived["list_dbu"] = _formula_row(
        ws, row, "List $/DBU",
        f'VLOOKUP({inputs["tier"]},{gpu_tab}!A:I,8,FALSE)', fmt=USD_PRECISE,
    ); row += 1
    derived["discount"] = _formula_row(
        ws, row, "Customer discount",
        f'VLOOKUP({inputs["tier"]},{gpu_tab}!A:I,9,FALSE)', fmt=PCT,
    ); row += 1
    derived["aws_per_gpu_hr"] = _formula_row(
        ws, row, "AWS $/hr per GPU",
        f'VLOOKUP({inputs["tier"]},{gpu_tab}!A:I,6,FALSE)', fmt=USD_PRECISE,
    ); row += 1
    derived["gpu_hours_per_mo"] = _formula_row(
        ws, row, "GPU-hours per month (all models)",
        f'{derived["hours_per_run"]}*{derived["rpm"]}*{inputs["num_models"]}*{derived["gpus_per_run"]}', fmt=NUM,
    ); row += 1
    derived["dbu_monthly"] = _formula_row(
        ws, row, "Monthly DBU cost",
        f'{derived["dbu_per_gpu_hr"]}*{derived["list_dbu"]}*(1-{derived["discount"]})*{derived["gpu_hours_per_mo"]}', fmt=USD,
    ); row += 1
    derived["aws_monthly"] = _formula_row(
        ws, row, "Monthly AWS cost",
        f'{derived["aws_per_gpu_hr"]}*{derived["gpu_hours_per_mo"]}', fmt=USD,
    ); row += 1
    derived["monthly_base"] = _formula_row(
        ws, row, "Total monthly cost",
        f'{derived["dbu_monthly"]}+{derived["aws_monthly"]}', fmt=USD,
    ); row += 1

    _sub_band(ws, row, "Monthly cost (flat)")
    row += 1
    _month_header_row(ws, row)
    row += 1
    monthly_total_cell = _monthly_row_with_growth(
        ws, row, "AI/ML Training — total/month", derived["monthly_base"], None,
        months_cell=inputs["months"],
    )
    row += 1
    return row, [monthly_total_cell]


def _write_aiml_serving_section(
    ws: Worksheet, row: int, uc: ExportUseCase, region_cell: str, names: dict[str, str]
) -> tuple[int, list[str]]:
    if not (uc.aiml_enabled and uc.aiml_serving_enabled and uc.aiml_serving_inputs):
        return row, []
    inp = uc.aiml_serving_inputs
    serve_tab = _sheet_q(names["serve"])

    section_title = "AI / ML — Model Serving (Batch)" if inp.mode == "batch" else "AI / ML — Model Serving (Real-Time)"
    _band(ws, row, section_title, fill=BLUE, size=13)
    row += 1
    _sub_band(ws, row, "Inputs")
    row += 1
    inputs = {}
    inputs["mode"] = _input_row(ws, row, "Mode (realtime / batch)", inp.mode); row += 1
    inputs["compute"] = _input_row(ws, row, "Compute (cpu / gpu)", inp.compute); row += 1
    inputs["model_gb"] = _input_row(ws, row, "Model size (GB; GPU only)", inp.model_size_gb or 0, fmt=NUM); row += 1
    if inp.mode == "batch":
        inputs["records"] = _input_row(ws, row, "Records per batch run", inp.records_per_run, fmt=INT); row += 1
        inputs["lat_rec"] = _input_row(ws, row, "Latency per record (sec)", inp.latency_per_record_sec, fmt=NUM); row += 1
        inputs["runs"] = _input_row(ws, row, "Runs per month", inp.runs_per_month, fmt=NUM); row += 1
    else:
        inputs["qps"] = _input_row(ws, row, "Queries per second", inp.queries_per_second, fmt=NUM); row += 1
        inputs["latency"] = _input_row(ws, row, "Model latency per request (sec)", inp.model_execution_latency_sec, fmt=NUM); row += 1
        inputs["uptime"] = _input_row(ws, row, "Uptime hours / day", inp.uptime_hours_per_day, fmt=NUM); row += 1
        inputs["s2z"] = _input_row(ws, row, "Scale-to-zero (TRUE/FALSE; CPU only)", "TRUE" if inp.scale_to_zero else "FALSE"); row += 1
    inputs["days"] = _input_row(ws, row, "Days per month", inp.days_per_month, fmt=INT); row += 1
    inputs["months"] = _input_row(ws, row, "Months", inp.months, fmt=INT); row += 1

    _sub_band(ws, row, "Derived (formulas) — uses Serving Tiers tab")
    row += 1
    derived = {}
    if inp.mode == "batch":
        # Batch saturates tier; concurrency is 1 (we just want the tier picked
        # by model_size for GPU, smallest by default for CPU).
        derived["concurrency"] = _formula_row(ws, row, "Concurrency target (batch=1)", "1", fmt=NUM); row += 1
    else:
        derived["concurrency"] = _formula_row(
            ws, row, "Average concurrency", f'{inputs["qps"]}*{inputs["latency"]}', fmt=NUM,
        ); row += 1
    # Tier picker: lookup the smallest CPU/GPU tier whose max_concurrency >= avg
    # Using a manual IF chain because Excel VLOOKUP can't "find smallest >= X" easily.
    # We assume the Serving Tiers tab is sorted ascending by max_concurrency within compute group.
    # For simplicity, pick the first matching tier name via INDEX/MATCH with an array formula
    # that filters by compute group.
    # The simpler approach: rely on the user-edited tier (we already know it from picking).
    # We mirror the calc result for the tier label here.
    derived["tier_label"] = _formula_row(
        ws, row, "Endpoint tier",
        # find smallest tier whose max_concurrency >= concurrency for the given compute
        f'INDEX({serve_tab}!C:C, MATCH(1, ({serve_tab}!A:A={inputs["compute"]})*({serve_tab}!E:E>={derived["concurrency"]})*'
        f'IF({inputs["compute"]}="gpu",{serve_tab}!G:G>={inputs["model_gb"]},1), 0))',
    )
    # Note: This is an array formula. openpyxl writes formulas as-is; modern Excel
    # auto-detects this. If older Excel is used, the user can wrap in =CSE.
    row += 1
    derived["max_conc"] = _formula_row(
        ws, row, "Tier max concurrency",
        f'INDEX({serve_tab}!E:E, MATCH(1, ({serve_tab}!A:A={inputs["compute"]})*({serve_tab}!E:E>={derived["concurrency"]})*'
        f'IF({inputs["compute"]}="gpu",{serve_tab}!G:G>={inputs["model_gb"]},1), 0))',
        fmt=INT,
    ); row += 1
    derived["dbu_max"] = _formula_row(
        ws, row, "Tier DBU/hr @ max",
        f'INDEX({serve_tab}!F:F, MATCH(1, ({serve_tab}!A:A={inputs["compute"]})*({serve_tab}!E:E>={derived["concurrency"]})*'
        f'IF({inputs["compute"]}="gpu",{serve_tab}!G:G>={inputs["model_gb"]},1), 0))',
        fmt=NUM,
    ); row += 1
    derived["min_conc"] = _formula_row(
        ws, row, "Tier min concurrency",
        f'INDEX({serve_tab}!D:D, MATCH(1, ({serve_tab}!A:A={inputs["compute"]})*({serve_tab}!E:E>={derived["concurrency"]})*'
        f'IF({inputs["compute"]}="gpu",{serve_tab}!G:G>={inputs["model_gb"]},1), 0))',
        fmt=INT,
    ); row += 1
    derived["utilization"] = _formula_row(
        ws, row, "Utilization (avg/max, floored at min/max)",
        f'MAX({derived["min_conc"]}/{derived["max_conc"]}, MIN(1, {derived["concurrency"]}/{derived["max_conc"]}))',
        fmt=PCT,
    ); row += 1
    derived["dbu_per_hr"] = _formula_row(
        ws, row, "DBU / hr (at utilization)",
        f'{derived["dbu_max"]}*{derived["utilization"]}', fmt=NUM,
    ); row += 1
    derived["list_dbu"] = _formula_row(
        ws, row, "List $/DBU",
        f'INDEX({serve_tab}!H:H, MATCH(1, ({serve_tab}!A:A={inputs["compute"]})*({serve_tab}!E:E>={derived["concurrency"]})*'
        f'IF({inputs["compute"]}="gpu",{serve_tab}!G:G>={inputs["model_gb"]},1), 0))',
        fmt=USD_PRECISE,
    ); row += 1
    derived["discount"] = _formula_row(
        ws, row, "Customer discount",
        f'INDEX({serve_tab}!I:I, MATCH(1, ({serve_tab}!A:A={inputs["compute"]})*({serve_tab}!E:E>={derived["concurrency"]})*'
        f'IF({inputs["compute"]}="gpu",{serve_tab}!G:G>={inputs["model_gb"]},1), 0))',
        fmt=PCT,
    ); row += 1
    if inp.mode == "batch":
        derived["runtime_per_run"] = _formula_row(
            ws, row, "Runtime hours per run",
            f'{inputs["records"]}*{inputs["lat_rec"]}/3600',
            fmt=NUM,
        ); row += 1
        derived["runtime_per_mo"] = _formula_row(
            ws, row, "Runtime hours per month",
            f'{derived["runtime_per_run"]}*{inputs["runs"]}',
            fmt=NUM,
        ); row += 1
        derived["monthly_base"] = _formula_row(
            ws, row, "Total monthly cost",
            f'{derived["dbu_max"]}*{derived["list_dbu"]}*(1-{derived["discount"]})*{derived["runtime_per_mo"]}',
            fmt=USD,
        ); row += 1
    else:
        derived["billable_hrs"] = _formula_row(
            ws, row, "Billable hours / day",
            f'IF(AND(LOWER({inputs["compute"]})="cpu",UPPER({inputs["s2z"]})="TRUE"),{inputs["uptime"]},24)',
            fmt=NUM,
        ); row += 1
        derived["monthly_base"] = _formula_row(
            ws, row, "Total monthly cost",
            f'{derived["dbu_per_hr"]}*{derived["list_dbu"]}*(1-{derived["discount"]})*{derived["billable_hrs"]}*{inputs["days"]}',
            fmt=USD,
        ); row += 1

    _sub_band(ws, row, "Monthly cost (flat)")
    row += 1
    _month_header_row(ws, row)
    row += 1
    monthly_total_cell = _monthly_row_with_growth(
        ws, row, "AI/ML Serving — total/month", derived["monthly_base"], None,
        months_cell=inputs["months"],
    )
    row += 1
    return row, [monthly_total_cell]


# ---------------------------------------------------------------------------
# Use case sheet
# ---------------------------------------------------------------------------


def _write_use_case_sheet(wb: Workbook, uc: ExportUseCase, req_region: str, names: dict[str, str], used_names: set[str]) -> Worksheet:
    sheet_name = _safe_sheet_name(f"UC - {uc.name}", used_names)
    ws = wb.create_sheet(sheet_name)
    ws.sheet_view.showGridLines = False

    # Column widths
    ws.column_dimensions["A"].width = 38
    ws.column_dimensions["B"].width = 18
    ws.column_dimensions["C"].width = 18
    for c in range(4, 4 + MONTHS_DISPLAYED):
        ws.column_dimensions[get_column_letter(c)].width = 13
    ws.column_dimensions[get_column_letter(2 + MONTHS_DISPLAYED)].width = 16

    # Title bar
    _band(ws, 1, f"Use Case: {uc.name}", fill=BLUE_DARK, size=18, height=32)
    # Region row (editable)
    _cell(ws, 2, 1, "AWS region (edit to recalculate)", indent=1, fill=DERIVED_BG)
    _cell(ws, 2, 2, uc.region or req_region, fill=INPUT_BG, align="right")
    _cell(ws, 2, 3, "", fill=INPUT_BG)
    _fill_blanks(ws, 2, 4, 2 + MONTHS_DISPLAYED, fill=DERIVED_BG)
    region_cell = "B2"
    row = 3

    yearly_cells: list[str] = []
    next_row, cells = _write_etl_section(ws, row, uc, region_cell, names); row = next_row; yearly_cells += cells
    if uc.sql_enabled and (uc.sql_inputs or uc.sql_dev_inputs):
        next_row, cells = _write_warehouse_tem_section(
            ws, row, "SQL Analytics",
            inp_prod=uc.sql_inputs,
            inp_dev=(uc.sql_dev_inputs if uc.sql_dev_enabled else None),
            region_cell=region_cell, names=names,
        ); row = next_row; yearly_cells += cells
    if uc.bi_enabled and (uc.bi_live_enabled or uc.bi_dev_enabled) and (uc.bi_live_inputs or uc.bi_dev_inputs):
        next_row, cells = _write_warehouse_tem_section(
            ws, row, "BI — Live Refresh",
            inp_prod=(uc.bi_live_inputs if uc.bi_live_enabled else None),
            inp_dev=(uc.bi_dev_inputs if uc.bi_dev_enabled else None),
            region_cell=region_cell, names=names,
        ); row = next_row; yearly_cells += cells
    next_row, cells = _write_bi_daily_section(ws, row, uc, region_cell, names); row = next_row; yearly_cells += cells

    # Use case overall
    if yearly_cells:
        _band(ws, row, "Use Case Overall", fill=BLUE_DARK, size=14, height=26); row += 1
        _cell(ws, row, 1, "Total annual cost (SUM across workloads)",
              bold=True, color="FFFFFF", fill=BLUE_DARK, indent=1)
        formula = "+".join(yearly_cells)
        _cell(ws, row, 2, f"={formula}", bold=True, color="FFFFFF",
              fill=BLUE_DARK, align="right", fmt=USD)
        for c in range(3, 4 + MONTHS_DISPLAYED):
            _cell(ws, row, c, "", fill=BLUE_DARK)
        ws.row_dimensions[row].height = 26
        row += 1

    ws.freeze_panes = "A4"
    return ws


# ---------------------------------------------------------------------------
# Summary tab (only when multiple use cases)
# ---------------------------------------------------------------------------


def _write_summary_tab(wb: Workbook, uc_sheets: list[tuple[str, ExportUseCase]]):
    ws = wb.create_sheet("Summary", 0)  # insert at front
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 40
    ws.column_dimensions["B"].width = 22

    _band(ws, 1, "All Use Cases — Summary", fill=BLUE_DARK, size=18, height=32, cols=2)
    _cell(ws, 2, 1, "Use case", bold=True, color="FFFFFF", fill=BLUE_DARK, indent=1)
    _cell(ws, 2, 2, "Total annual cost", bold=True, color="FFFFFF", fill=BLUE_DARK, align="right")
    row = 3
    refs: list[str] = []
    for sheet_name, uc in uc_sheets:
        _cell(ws, row, 1, uc.name, indent=1)
        # The "Total annual cost" cell is the last filled row in column B on the UC sheet.
        # We point to the actual cell by reading it back.
        target = wb[sheet_name]
        last_row = target.max_row
        # Walk back up to find the row that has "Total annual cost (SUM..." in col A
        annual_row = last_row
        for r in range(last_row, 0, -1):
            v = target.cell(row=r, column=1).value
            if isinstance(v, str) and v.startswith("Total annual cost"):
                annual_row = r
                break
        ref = f"={_sheet_q(sheet_name)}!B{annual_row}"
        _cell(ws, row, 2, ref, align="right", fmt=USD)
        refs.append(f"{_sheet_q(sheet_name)}!B{annual_row}")
        row += 1

    # Grand total
    if refs:
        _cell(ws, row, 1, "Grand total", bold=True, color="FFFFFF", fill=BLUE_DARK, indent=1)
        _cell(ws, row, 2, f"={'+'.join(refs)}", bold=True, color="FFFFFF",
              fill=BLUE_DARK, align="right", fmt=USD)
        ws.row_dimensions[row].height = 26


# ---------------------------------------------------------------------------
# Assumptions tab — flat table of every input across every use case, by domain
# ---------------------------------------------------------------------------


def _assumptions_for_use_case(uc: ExportUseCase, default_region: str) -> list[tuple[str, str, object]]:
    """Return [(domain, question, answer), ...] for one use case.

    Only includes enabled workloads. Each row is the verbatim input the
    customer (or the auto-seeder) provided.
    """
    rows: list[tuple[str, str, object]] = []
    region = uc.region or default_region
    rows.append(("Use Case Metadata", "AWS region", region))

    if uc.etl_enabled and uc.etl_inputs:
        e = uc.etl_inputs
        D = "ETL — Production"
        rows.extend([
            (D, "Complexity", e.complexity),
            (D, "Data per session (GB)", e.input_gb),
            (D, "Jobs per day", e.jobs_per_day),
            (D, "Production days per month", e.production_days_per_month),
            (D, "Runtime SLA (minutes)", e.runtime_sla_minutes if e.runtime_sla_minutes else "auto"),
            (D, "Production months", e.months),
            (D, "Annual data growth (%)", e.annual_data_growth_pct),
        ])
    if uc.etl_enabled and uc.etl_dev_enabled and uc.etl_dev_inputs:
        d = uc.etl_dev_inputs
        D = "ETL — Development"
        rows.extend([
            (D, "Number of developers", d.developers),
            (D, "Hours per day per developer", d.hours_per_day),
            (D, "Dev working days per month", d.days_per_month),
            (D, "Dev period (months)", d.months),
        ])

    if uc.sql_enabled and uc.sql_inputs:
        s = uc.sql_inputs
        D = "SQL Analytics — Production"
        rows.extend([
            (D, "Total users", s.users),
            (D, "Data per query (GB)", s.data_per_query_gb),
            (D, "Hours per day actively querying", s.uptime_hours_per_day),
            (D, "Active days per month", s.days_per_month),
            (D, "Production months", s.months),
            (D, "Annual data growth (%)", s.annual_data_growth_pct),
        ])
    if uc.sql_enabled and uc.sql_dev_enabled and uc.sql_dev_inputs:
        sd = uc.sql_dev_inputs
        D = "SQL Analytics — Development"
        rows.extend([
            (D, "Developers", sd.developers),
            (D, "Data per query (GB)", sd.data_per_query_gb),
            (D, "Hours per day", sd.hours_per_day),
            (D, "Days per month", sd.days_per_month),
            (D, "Dev period (months)", sd.months),
        ])

    if uc.bi_enabled and uc.bi_live_enabled and uc.bi_live_inputs:
        bl = uc.bi_live_inputs
        D = "BI — Live Refresh"
        rows.extend([
            (D, "Total users", bl.users),
            (D, "Data per query (GB)", bl.data_per_query_gb),
            (D, "Hours per day actively querying", bl.uptime_hours_per_day),
            (D, "Active days per month", bl.days_per_month),
            (D, "Production months", bl.months),
            (D, "Annual data growth (%)", bl.annual_data_growth_pct),
        ])
    if uc.bi_enabled and uc.bi_dev_enabled and uc.bi_dev_inputs:
        bd = uc.bi_dev_inputs
        D = "BI — Development"
        rows.extend([
            (D, "Developers", bd.developers),
            (D, "Data per query (GB)", bd.data_per_query_gb),
            (D, "Hours per day", bd.hours_per_day),
            (D, "Days per month", bd.days_per_month),
            (D, "Dev period (months)", bd.months),
        ])
    if uc.bi_enabled and uc.bi_daily_enabled and uc.bi_daily_inputs:
        bd = uc.bi_daily_inputs
        D = "BI — Daily Dashboard Refresh"
        rows.extend([
            (D, "Daily dashboards refreshed", bd.daily_reports),
            (D, "Refresh minutes per dashboard", bd.refresh_minutes_per_report),
            (D, "Data per refresh (GB)", bd.data_per_refresh_gb),
            (D, "Active days per month", bd.days_per_month),
            (D, "Production months", bd.months),
            (D, "Annual data growth (%)", bd.annual_data_growth_pct),
        ])

    if uc.aiml_enabled and uc.aiml_training_enabled and uc.aiml_training_inputs:
        t = uc.aiml_training_inputs
        D = "AI / ML — Training"
        rows.extend([
            (D, "Model type", t.model_type),
            (D, "Number of models", t.num_models),
            (D, "Retrain cadence", t.retrain_cadence),
            (D, "Training data per model (GB)", t.training_data_gb_per_model),
            (D, "Training compute", t.training_compute),
            (
                D,
                "Training tier",
                (t.cpu_tier if t.training_compute == "cpu" else t.gpu_tier) or "auto",
            ),
            (D, "Hours per run", t.hours_per_run if t.hours_per_run else "auto"),
            (D, "Training period (months)", t.training_period_months),
        ])
    if uc.aiml_enabled and uc.aiml_serving_enabled and uc.aiml_serving_inputs:
        v = uc.aiml_serving_inputs
        D = "AI / ML — Model Serving"
        rows.append((D, "Mode", v.mode))
        rows.append((D, "Compute", v.compute))
        if v.compute == "gpu":
            rows.append((D, "Model size (GB)", v.model_size_gb or 0))
        if v.mode == "batch":
            rows.extend([
                (D, "Records per batch run", v.records_per_run),
                (D, "Latency per record (sec)", v.latency_per_record_sec),
                (D, "Runs per month", v.runs_per_month),
            ])
        else:
            rows.extend([
                (D, "Queries per second", v.queries_per_second),
                (D, "Model execution latency (sec)", v.model_execution_latency_sec),
                (D, "Uptime hours per day", v.uptime_hours_per_day),
                (D, "Scale-to-zero (CPU only)", "Yes" if v.scale_to_zero else "No"),
            ])
        rows.extend([
            (D, "Active days per month", v.days_per_month),
            (D, "Production months", v.months),
        ])

    return rows


def _write_assumptions_tab(wb: Workbook, use_cases: list[ExportUseCase], default_region: str):
    """Build a flat 'Assumptions' table: Use Case | Domain | Question | Answer."""
    ws = wb.create_sheet("Assumptions", 0)
    ws.sheet_view.showGridLines = False

    ws.column_dimensions["A"].width = 32
    ws.column_dimensions["B"].width = 34
    ws.column_dimensions["C"].width = 44
    ws.column_dimensions["D"].width = 24

    # Title band
    _band(ws, 1, "Assumptions — every input across every use case", fill=BLUE_DARK,
          size=14, height=26, cols=4)

    # Column headers
    headers = ["Use Case", "Domain", "Question", "Answer"]
    for i, h in enumerate(headers, start=1):
        _cell(ws, 2, i, h, bold=True, color="FFFFFF", fill=BLUE_DARK, align="left", indent=1)
    ws.row_dimensions[2].height = 20

    row = 3
    alt = False
    for uc in use_cases:
        assumptions = _assumptions_for_use_case(uc, default_region)
        if not assumptions:
            continue
        last_domain: Optional[str] = None
        for (domain, question, answer) in assumptions:
            fill = DERIVED_BG if alt else None
            _cell(ws, row, 1, uc.name if domain != last_domain else "", indent=1, fill=fill)
            _cell(ws, row, 2, domain if domain != last_domain else "", indent=1, fill=fill)
            _cell(ws, row, 3, question, indent=1, fill=fill)
            # Numbers right-aligned; strings left-aligned
            if isinstance(answer, (int, float)) and not isinstance(answer, bool):
                _cell(ws, row, 4, answer, align="right", fmt=NUM, fill=fill)
            else:
                _cell(ws, row, 4, str(answer), align="left", indent=1, fill=fill)
            last_domain = domain
            row += 1
            alt = not alt
        # Light separator row between use cases
        for c in range(1, 5):
            _cell(ws, row, c, "", fill=SECTION_BG, border=BORDER)
        ws.row_dimensions[row].height = 6
        row += 1

    ws.freeze_panes = "A3"


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def build_sizing_workbook(req: ExportRequest) -> bytes:
    wb = Workbook()
    # Remove the default empty sheet
    default = wb.active
    wb.remove(default)

    # Pricing tabs first (so VLOOKUP references resolve when UC tabs are opened)
    names = _write_pricing_tabs(wb)

    used_names: set[str] = set(wb.sheetnames)
    uc_sheets: list[tuple[str, ExportUseCase]] = []
    for uc in req.use_cases:
        sheet = _write_use_case_sheet(wb, uc, req.region, names, used_names)
        uc_sheets.append((sheet.title, uc))

    # Assumptions tab — at the front so it's the first thing the user sees
    _write_assumptions_tab(wb, req.use_cases, req.region)

    # Summary tab if more than one use case (inserted at very front)
    if len(uc_sheets) > 1:
        _write_summary_tab(wb, uc_sheets)

    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()
