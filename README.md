# QueryGuard AI

Pre-flight SQL Cost Analyzer & AI Query Optimizer for Data Engineers (BigQuery, Snowflake, PostgreSQL).

## Features
- **Deterministic SQL Cost Analyzer (`analyzer.js` / `queryguard.py`):** Instant offline detection of `SELECT *`, unbounded table scans (missing `WHERE` or partition/date filters), `CROSS JOIN` / Cartesian products, leading wildcards (`LIKE '%...'`), `NOT IN (SELECT ...)` NULL traps, and unbounded `ORDER BY`.
- **Hybrid AI Optimizer (`Gemini 2.5 Flash` BYOK + Offline Demo Fallback):** Rewrites risky SQL queries using optional table schemas and explains why each change reduces scan cost.
- **Zero Backend / Zero Credential Leakage:** Static HTML/JS app runs 100% in-browser (deployable to GitHub Pages) and never stores API keys.

## Quick Start
1. **Web UI:** Open `index.html` in any browser (or serve via `python3 -m http.server 8080`).
2. **CLI:**
   ```bash
   python3 queryguard.py --json < path/to/query.sql
   ```
3. **Run Tests:**
   ```bash
   python3 -m unittest -v test_queryguard.py
   ```
