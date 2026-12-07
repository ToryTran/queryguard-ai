/**
 * QueryGuard AI — Deterministic SQL Cost & Anti-Pattern Analyzer
 * Runs 100% locally in-browser with zero external dependencies.
 */
(function (globalScope) {
  function stripCommentsAndStrings(sql) {
    return sql
      .replace(/--.*$/gm, " ")
      .replace(/\/\*[\s\S]*?\*\//g, " ");
  }

  function analyzeSql(rawSql, schemaText = "") {
    const sql = (rawSql || "").trim();
    if (!sql) {
      return {
        score: 0,
        riskLevel: "LOW",
        findings: [],
        suggestedSql: "",
      };
    }

    const clean = stripCommentsAndStrings(sql);
    const upper = clean.toUpperCase();
    const findings = [];
    let score = 0;

    // 1. SELECT *
    if (/\bSELECT\s+\*/i.test(clean) && !/\bCOUNT\s*\(\s*\*\s*\)/i.test(clean)) {
      score += 35;
      findings.push({
        code: "SELECT_STAR",
        severity: "CRITICAL",
        title: "Full-column scan via SELECT *",
        detail: "Columnar warehouses (BigQuery, Snowflake) bill by bytes scanned per column. Specify only required columns.",
      });
    }

    // 2. Missing WHERE or partition/date filter on SELECT
    const hasFrom = /\bFROM\b/i.test(upper);
    const hasWhere = /\bWHERE\b/i.test(upper);
    const hasDateFilter = /\b(DATE|TIMESTAMP|PARTITION|CREATED_AT|EVENT_DATE|LOGGED_AT|MEASURED_AT|_PARTITIONTIME|_PARTITIONDATE)\b/i.test(
      upper.split(/\bWHERE\b/i)[1] || ""
    );
    if (hasFrom && !hasWhere) {
      score += 40;
      findings.push({
        code: "MISSING_WHERE",
        severity: "CRITICAL",
        title: "Unbounded table scan (no WHERE clause)",
        detail: "Query scans the entire table history. Add a partition or date-range filter to cut scan cost.",
      });
    } else if (hasFrom && hasWhere && !hasDateFilter) {
      score += 20;
      findings.push({
        code: "NO_PARTITION_FILTER",
        severity: "MEDIUM",
        title: "WHERE clause may miss partition/date pruning",
        detail: "No date/partition column detected in WHERE. Verify partition pruning is active on large event tables.",
      });
    }

    // 3. Implicit or explicit CROSS JOIN
    if (/\bCROSS\s+JOIN\b/i.test(upper) || /\bFROM\s+[^,]+,\s*[^\s]+/i.test(clean)) {
      score += 30;
      findings.push({
        code: "CROSS_JOIN",
        severity: "CRITICAL",
        title: "Cartesian product (CROSS JOIN or comma join)",
        detail: "Multiplies row counts (N × M), causing memory spikes and slow execution.",
      });
    }

    // 4. Leading wildcard LIKE '%...'
    if (/\bLIKE\s+['"]%/i.test(clean)) {
      score += 15;
      findings.push({
        code: "LEADING_WILDCARD",
        severity: "MEDIUM",
        title: "Leading wildcard in LIKE '%...'",
        detail: "Prevents index/prefix pruning and forces full string scans across rows.",
      });
    }

    // 5. NOT IN (subquery) NULL trap
    if (/\bNOT\s+IN\s*\(\s*SELECT\b/i.test(upper)) {
      score += 20;
      findings.push({
        code: "NOT_IN_NULL_TRAP",
        severity: "MEDIUM",
        title: "NOT IN (SELECT ...) NULL trap",
        detail: "If the subquery returns any NULL, NOT IN evaluates to empty. Prefer NOT EXISTS or LEFT JOIN ... IS NULL.",
      });
    }

    // 6. ORDER BY without LIMIT
    if (/\bORDER\s+BY\b/i.test(upper) && !/\bLIMIT\b/i.test(upper)) {
      score += 10;
      findings.push({
        code: "UNBOUNDED_ORDER_BY",
        severity: "LOW",
        title: "Global ORDER BY without LIMIT",
        detail: "Sorting the entire result set on a single coordinator node can cause OOM on large outputs.",
      });
    }

    score = Math.min(100, score);
    const riskLevel = score >= 50 ? "CRITICAL" : score >= 20 ? "MEDIUM" : "LOW";

    return {
      score,
      riskLevel,
      findings,
      hasSchema: Boolean((schemaText || "").trim()),
    };
  }

  function buildDeterministicRewrite(sql, schemaText, analysis) {
    let rewritten = (sql || "").trim();
    const colsMatch = (schemaText || "").match(/\b([a-zA-Z_][a-zA-Z0-9_]*)\b/g);
    const sampleCols = colsMatch
      ? colsMatch.filter((c) => !/^(INT64|STRING|DATE|TIMESTAMP|FLOAT64|BOOL|TABLE|CREATE|OR|REPLACE)$/i.test(c)).slice(0, 4)
      : ["id", "created_at", "status"];

    if (/\bSELECT\s+\*/i.test(rewritten)) {
      rewritten = rewritten.replace(/\bSELECT\s+\*/i, `SELECT\n  ${sampleCols.join(",\n  ")}`);
    }
    if (/\bNOT\s+IN\s*\(/i.test(rewritten)) {
      rewritten = rewritten.replace(/\bNOT\s+IN\s*\(/i, "/* TODO: convert to NOT EXISTS */ NOT IN (");
    }
    if (!/\bWHERE\b/i.test(rewritten) && /\bFROM\b/i.test(rewritten)) {
      rewritten += "\nWHERE created_at >= DATE_SUB(CURRENT_DATE(), INTERVAL 30 DAY)";
    }
    if (/\bORDER\s+BY\b/i.test(rewritten) && !/\bLIMIT\b/i.test(rewritten)) {
      rewritten += "\nLIMIT 1000";
    }

    const summary =
      analysis.findings.length === 0
        ? "No major cost or correctness anti-patterns detected. Query already follows partition and projection hygiene."
        : `Detected ${analysis.findings.length} issue(s) (Risk Score ${analysis.score}/100). Recommended replacing SELECT *, enforcing partition/date pruning, and bounding result sets.`;

    return { rewrittenSql: rewritten, explanation: summary, provider: "Built-in Heuristic Demo Mode" };
  }

  globalScope.QueryGuardAnalyzer = {
    analyzeSql,
    buildDeterministicRewrite,
  };
})(typeof self !== "undefined" ? self : window);
