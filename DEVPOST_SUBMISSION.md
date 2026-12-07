# AI OpenBuild — Devpost Submission Copy (`QueryGuard AI`)

Copy-paste each section below into your Devpost submission form before **December 10, 2026**.

---

## 1. Explain the Idea
- **Who it is for:** Data Engineers, Analytics Engineers, and Backend Developers working with cloud data warehouses (BigQuery, Snowflake, PostgreSQL).
- **The Problem:** Cloud data warehouses bill by bytes scanned or compute time. A single unreviewed `SELECT *`, missing partition filter, or accidental `CROSS JOIN` can cost hundreds of dollars in a single run—and `NOT IN (SELECT ...)` silently returns empty results when `NULL`s are present.
- **Main Features:**
  - Instant **Cost Risk Score (0–100)** via a zero-dependency static SQL analyzer.
  - **Hybrid AI Query Rewriter** (Gemini 2.5 Flash via BYOK, plus an instant Built-in Heuristic Demo Mode so judges can test without an API key).
  - **Python CLI (`queryguard.py`)** for CI/CD pre-flight checks.

---

## 2. Show the AI
- **Model / AI Method:** **Google Gemini 2.5 Flash** (`generateContent` REST API with structured JSON output `responseMimeType: "application/json"`, `temperature: 0.2`), paired with a deterministic static rule engine (`analyzer.js`).
- **AI's Role:** The static analyzer extracts exact cost/correctness anti-patterns first; Gemini 2.5 Flash then uses those findings + optional user-provided table schema to rewrite the SQL cleanly and generate a plain-English explanation.
- **Representative Input:**
  - Dialect: `BigQuery`
  - Schema: `events(event_id STRING, user_id STRING, event_date DATE, payload STRING, revenue_usd FLOAT64)`
  - SQL: `SELECT * FROM analytics.events WHERE user_id NOT IN (SELECT user_id FROM analytics.blocked_users) ORDER BY revenue_usd DESC;`
- **Representative Output:**
  - Risk Score: `65/100 (CRITICAL)` — Flags `SELECT_STAR`, `NO_PARTITION_FILTER`, `NOT_IN_NULL_TRAP`, `UNBOUNDED_ORDER_BY`.
  - Optimized SQL replaces `SELECT *` with explicit columns, adds a date/partition filter, converts `NOT IN` to `NOT EXISTS`, and bounds `ORDER BY` with `LIMIT`.

---

## 3. Demonstrate Your Build
- **Screenshot ready:** `screenshots/queryguard-demo.png` (1280×800).
- **Recommended Public Demo Setup (2 minutes):**
  1. Push `queryguard-ai/` to a **public GitHub repository**.
  2. Enable **GitHub Pages** (`Settings -> Pages -> Deploy from main branch /root`) to get a free public live demo URL.
  3. Record a 60-second screen walkthrough switching between the 3 sample queries and clicking **Analyze & Optimize**.

---

## 4. Document Your Work
- **Tech Stack:** Vanilla HTML5, CSS3, ES6 JavaScript (`index.html`, `app.js`, `analyzer.js`), Python 3 (`queryguard.py`, `test_queryguard.py`). Zero external third-party runtime dependencies.
- **Model Provider:** Google Gemini API (`gemini-2.5-flash`) via user-supplied BYOK key in browser memory only.
- **Datasets / Open-Source Components:** Built-in synthetic sample SQL queries & schemas only; standard library `unittest` for verification.
- **AI Assistance Disclosure:** Built with AI coding assistance (Google Antigravity / Gemini) during the AI OpenBuild event window for architecture, static analyzer rules, UI styling, and unit test generation.
- **Pre-existing vs. Event Work:** 100% of `queryguard-ai/` (UI, static analyzer, Python CLI, unit tests, and documentation) was created specifically for this event.

---

## 5. Include Limitations
- **Failure Case / Constraint 1 (Regex-based static parsing):** `analyzer.js` and `queryguard.py` use comment-stripping + regex heuristics rather than a full SQL AST parser. Deeply nested CTEs or dynamic SQL strings can produce false positives (e.g., flagging `NO_PARTITION_FILTER` when a date filter is applied inside an upstream CTE).
- **Failure Case / Constraint 2 (AI Rewrite Without Full Schema):** If the user omits the table schema, the AI optimizer must infer placeholder column names rather than exact warehouse columns.
- **How We Tested:** Verified core detection logic with `python3 -m unittest -v test_queryguard.py` (3/3 tests passing covering `SELECT *`, `MISSING_WHERE`, `CROSS_JOIN`, `NOT_IN_NULL_TRAP`, and clean partitioned queries), validated JS syntax via `node --check`, and verified live DOM rendering via headless Chrome screenshot (`1280×800`).

---

## 6. List Your Team
- **Solo Builder ([Your Name]):** Product design, SQL cost rules, testing, and Devpost submission.
- **AI Coding Assistant (Antigravity / Gemini):** Code generation, UI implementation, and documentation drafting.

---

## 7. Safety Check Before Submitting
- Zero API keys, private credentials, or private company/personal data exist anywhere in `queryguard-ai/`.
- Submit on Devpost before **December 10, 2026**.
