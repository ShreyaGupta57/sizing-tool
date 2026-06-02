# sizing-tool ✨

> A modern full-stack application built with [`apx`](https://github.com/databricks-solutions/apx) 🚀

## 🛠️ Tech Stack

This application leverages a powerful, modern tech stack:

- **Backend** 🐍 Python + [FastAPI](https://fastapi.tiangolo.com/)
- **Frontend** ⚛️ React + [shadcn/ui](https://ui.shadcn.com/)
- **API Client** 🔄 Auto-generated TypeScript client from OpenAPI schema

## 🚀 Quick Start

### Development Mode

Start all development servers (backend, frontend, and OpenAPI watcher) in detached mode:

```bash
apx dev start
```

This will start an apx development server, which in it's turn runs backend, frontend and OpenAPI watcher.
All servers run in the background, with logs kept in-memory of the apx dev server.

### 📊 Monitoring & Logs

```bash
# View all logs
apx dev logs

# Stream logs in real-time
apx dev logs -f

# Check server status
apx dev status

# Stop all servers
apx dev stop
```

## ✅ Code Quality

Run type checking and linting for both TypeScript and Python:

```bash
apx dev check
```

## 📦 Build

Create a production-ready build:

```bash
apx build
```

## 🔧 Local Setup

1. Copy the env template and fill in your values:
   ```bash
   cp .env.example .env
   ```
   At minimum you need a `DATABRICKS_CONFIG_PROFILE` and a
   `DATABRICKS_SQL_WAREHOUSE_ID`. Any small Serverless or Pro warehouse
   works — the app reads the pricing tables through it.

2. Start the dev servers:
   ```bash
   apx dev start
   ```

On first boot the app **auto-creates** the schema + three pricing
tables in `main.sizing_tool` (override via `SIZING_TOOL_PRICING_CATALOG`
/ `SIZING_TOOL_PRICING_SCHEMA`) and upserts the seed values from
`src/sizing_tool/backend/pricing_seed.py`. Edit that file and restart
the app to change prices — no SQL editor required.

## 🚢 Deployment

The bundle is fully parameterised — no per-workspace code changes needed.

```bash
databricks bundle deploy -p <your-profile> \
  --var="warehouse_id=<sql-warehouse-id>"
```

Optional overrides:

| Variable                | Default        | What it sets |
|-------------------------|----------------|--------------|
| `warehouse_id`          | _(required)_   | SQL Warehouse the app uses to read pricing tables |
| `pricing_catalog`       | `main`         | UC catalog for pricing tables |
| `pricing_schema`        | `sizing_tool`  | UC schema inside the catalog |
| `database_instance_name`| `sizing-tool`  | Lakebase Postgres instance name |

Then deploy and open the app:

```bash
databricks bundle run sizing-tool-app -p <your-profile>
```

The deployed app's service principal needs:
- `CAN_USE` on the SQL warehouse (granted via the resource binding).
- `USE CATALOG` + `CREATE SCHEMA` on the pricing catalog (or, if the
  schema already exists, `USE SCHEMA` + `CREATE TABLE`).
- Read access on the pricing tables (granted automatically when it
  creates them).

---

<p align="center">Built with ❤️ using <a href="https://github.com/databricks-solutions/apx">apx</a></p>
