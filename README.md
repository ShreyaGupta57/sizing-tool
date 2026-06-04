# Sizing Tool

A Databricks workload **cost-sizing** app for Barclays. A solution architect answers a few
plain-language questions per workload and the tool estimates monthly + multi-month Databricks
(DBU) and AWS (EC2) cost, then exports a branded Excel workbook. Use cases are saved per user.

Full-stack [Databricks App](https://docs.databricks.com/dev-tools/databricks-apps/index.html)
built with [`apx`](https://github.com/databricks-solutions/apx): **FastAPI** backend + **React/shadcn**
frontend, deployed via a **Databricks Asset Bundle (DAB)**.

---

## What it does

Each *use case* can mix three workloads; each produces a cost breakdown and a step-by-step
"how the calculation works" panel:

| Workload | Modes | Sizing inputs | Priced as |
|----------|-------|---------------|-----------|
| **ETL** | Production + Development | data/run GB, complexity, jobs/day, runtime SLA, growth | Jobs Compute Classic DBUs + i3 EC2 |
| **SQL Analytics** | Production + Development | users/devs, data/query, uptime, growth | SQL Warehouse Pro DBUs (Barclays discount) + i3 EC2 |
| **BI** | Live (interactive) + Daily refresh + Development | reports/day, refresh minutes, concurrency | SQL Warehouse Pro DBUs (Barclays discount) + i3 EC2 |

Costs combine a **Databricks DBU** side and an **AWS EC2** side, compound an optional annual data-growth
rate month over month, and roll up across all use cases on a **Summary** page that exports to `.xlsx`.

> Pricing is **Barclays-contracted** (e.g. SQL Warehouse Pro at a negotiated DBU rate + discount) and AWS
> i3 list prices per region. All rates live in `src/sizing_tool/backend/pricing_seed.py` — see
> [Pricing data](#pricing-data).

---

## Architecture

```
src/sizing_tool/
├── backend/                 # FastAPI app
│   ├── app.py               # entrypoint: sizing_tool.backend.app:app
│   ├── router.py            # sizing + export routes  (/api/etl, /api/sql, /api/bi, /api/export)
│   ├── use_case_router.py   # CRUD for saved use cases + user settings (Lakebase)
│   ├── models.py            # ETL sizing models + calc
│   ├── sql_sizing.py        # SQL + BI sizing models + calc
│   ├── pricing.py           # UC-backed pricing registry (bootstraps + reads 3 Delta tables)
│   ├── pricing_seed.py      # canonical price data (edit here to change prices)
│   ├── excel.py             # .xlsx export builder
│   ├── regions.py           # AWS region helpers
│   └── core/                # apx plumbing: config, lifespan, Lakebase, static serving
└── ui/                      # React + Vite + shadcn/ui (TanStack Router, Zustand store)
```

The backend serves the built frontend at `/` and the API under `/api`. The TypeScript API client is
**auto-generated** from the OpenAPI schema — don't edit `ui/lib/api.ts` by hand.

### Pricing registry (Unity Catalog)

On startup the app bootstraps three Delta tables in `<catalog>.<schema>` (default `main.sizing_tool`)
from `pricing_seed.py`, then loads them into memory:

| Table | Contents |
|-------|----------|
| `aws_region_prices` | i3 family $/hr (on-demand, Linux) per AWS region |
| `warehouse_prices` | SQL Warehouse DBU/hr, list DBU $, Barclays discount, $/hr per size |
| `warehouse_cluster_shapes` | driver instance + worker count per warehouse size |

Bootstrap MERGEs are **insert-only** (`WHEN NOT MATCHED`): once a row exists in UC it is the source
of truth, so manual edits in Unity Catalog survive restarts. To force a refresh from the seed, delete
the row(s) and restart the app.

### Persistence (Lakebase)

Saved use cases and per-user settings are stored in a **Lakebase Postgres** instance, provisioned by the
bundle. Locally, `apx` runs an embedded PGlite so no real instance is needed.

### API routes (`/api`)

`GET /version` · `GET /current-user` · `POST /etl/size` · `POST /etl/dev-size` · `POST /sql/size` ·
`POST /sql/dev-size` · `POST /bi/daily-size` · `POST /export/xlsx` · `GET/POST/PUT/DELETE /use-cases[/{id}]` ·
`GET/PUT /user-settings`

> Interactive docs (`/docs`, `/redoc`, `/openapi.json`) are **off by default** in deployed installs
> (`SIZING_TOOL_EXPOSE_DOCS`).

---

## Prerequisites

- [`uv`](https://docs.astral.sh/uv/) (Python) and [`bun`](https://bun.sh/) (frontend) — both bundled by `apx`
- [Databricks CLI](https://docs.databricks.com/dev-tools/cli/) configured with a workspace profile
  (`databricks auth login --profile <name>`)
- A **SQL Warehouse** (any small Serverless or Pro) — the app reads pricing tables through it
- Permission to create a **Lakebase** instance and a **Databricks App** in the target workspace

---

## Local development

```bash
# 1. Configure env
cp .env.example .env        # then edit (see Configuration below)

# 2. Start backend + frontend + OpenAPI watcher (detached)
apx dev start

# 3. Useful commands
apx dev logs -f             # stream logs
apx dev status              # server status / ports
apx dev check               # TypeScript + Python type checks
apx dev stop                # stop everything
```

At minimum set `DATABRICKS_CONFIG_PROFILE`, `DATABRICKS_SQL_WAREHOUSE_ID`, and `PGAPPNAME` in `.env`.
On first boot the app creates the pricing schema + tables in `main.sizing_tool` (override with the
`SIZING_TOOL_PRICING_*` vars) and seeds them from `pricing_seed.py`.

---

## Configuration

`.env` is **dev-only** (see `.env.example`); in production these values flow in through the bundle's
resource bindings (`app.yml` + `databricks.yml`).

| Variable | Required | Default | Purpose |
|----------|----------|---------|---------|
| `DATABRICKS_CONFIG_PROFILE` | dev | `DEFAULT` | Workspace profile from `~/.databrickscfg` |
| `DATABRICKS_SQL_WAREHOUSE_ID` | ✅ | — | Warehouse used to bootstrap + read pricing tables |
| `PGAPPNAME` | ✅ | `sizing-tool` | Lakebase instance name; must match `database_instance_name` |
| `SIZING_TOOL_PRICING_CATALOG` | — | `main` | UC catalog for pricing tables |
| `SIZING_TOOL_PRICING_SCHEMA` | — | `sizing_tool` | UC schema inside the catalog |
| `SIZING_TOOL_BRAND_NAME` | — | `Barclays` | Display/brand name in the export filename |
| `SIZING_TOOL_EXPOSE_DOCS` | — | `false` | Expose `/docs`, `/redoc`, `/openapi.json` (set `true` for local dev) |

### Pricing data

To change prices, edit `src/sizing_tool/backend/pricing_seed.py` and restart — no SQL editor needed.
Because the bootstrap is insert-only, **existing UC rows win**: to re-seed a changed row, delete it in
Unity Catalog first, then restart.

---

## Deployment (Databricks Asset Bundle)

All infrastructure is declared in `databricks.yml` and deployed as a **DAB** — no per-workspace code
changes. The bundle provisions:

| Resource | Bundle key | Notes |
|----------|------------|-------|
| **Databricks App** | `apps.sizing-tool-app` | Serves the FastAPI backend + built React UI from `./.build` |
| **Lakebase instance** | `database_instances.sizing-tool-db` | Postgres (`CU_1`) for saved use cases / settings |
| **SQL warehouse binding** | app resource `sql_warehouse` | Grants the app `CAN_USE` on your warehouse |
| **Database binding** | app resource `db` | Grants the app `CAN_CONNECT_AND_CREATE` on the Lakebase DB |

`apx build` runs automatically as the bundle's build step (compiles the frontend into `./.build`).

### 1. Deploy the resources

```bash
databricks bundle deploy -p <your-profile> \
  --var="warehouse_id=<sql-warehouse-id>"
```

Optional `--var` overrides:

| Variable | Default | Sets |
|----------|---------|------|
| `warehouse_id` | _(required)_ | SQL Warehouse the app reads pricing from |
| `pricing_catalog` | `main` | UC catalog for pricing tables |
| `pricing_schema` | `sizing_tool` | UC schema inside the catalog |
| `database_instance_name` | `sizing-tool` | Lakebase Postgres instance name |

```bash
# example with overrides
databricks bundle deploy -p my-profile \
  --var="warehouse_id=0123456789abcdef" \
  --var="pricing_catalog=my_catalog" \
  --var="pricing_schema=sizing_tool"
```

### 2. Start the app

```bash
databricks bundle run sizing-tool-app -p <your-profile>
```

The command prints the app URL. The first start runs the pricing bootstrap against your warehouse
(a cold warehouse can take a minute to spin up).

### 3. Grant the app's service principal

The deployed app runs as its own service principal, which needs:

- **`CAN_USE`** on the SQL warehouse — granted by the bundle's `sql_warehouse` resource binding.
- **`USE CATALOG` + `CREATE SCHEMA`** on the pricing catalog (or, if the schema already exists,
  **`USE SCHEMA` + `CREATE TABLE`** plus rights to MERGE seed rows). Grant these in Unity Catalog to
  the app's service principal once.
- **`CAN_CONNECT_AND_CREATE`** on the Lakebase database — granted by the bundle's `db` resource binding.

> If the pricing tables were created by a *different* identity (e.g. someone running locally against the
> same catalog/schema), the app SP may lack rights to modify them. Point the app at its **own** schema
> (`--var="pricing_schema=..."`) or grant the SP ownership on the existing tables.

### Update an existing deployment

Re-run `bundle deploy` then `bundle run` after any code or pricing change:

```bash
databricks bundle deploy -p <your-profile> --var="warehouse_id=<id>"
databricks bundle run sizing-tool-app -p <your-profile>
```

---

<p align="center">Built with <a href="https://github.com/databricks-solutions/apx">apx</a></p>
