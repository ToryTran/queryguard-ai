#!/usr/bin/env python3
"""QueryGuard AI — CLI SQL Cost & Anti-Pattern Analyzer (zero external deps)."""
import argparse
import json
import re
import sys
from pathlib import Path


def strip_comments(sql: str) -> str:
    sql = re.sub(r"--.*$", " ", sql, flags=re.MULTILINE)
    sql = re.sub(r"/\*[\s\S]*?\*/", " ", sql)
    return sql


def analyze_sql(raw_sql: str) -> dict:
    sql = (raw_sql or "").strip()
    if not sql:
        return {"score": 0, "risk_level": "LOW", "findings": []}

    clean = strip_comments(sql)
    upper = clean.upper()
    findings: list[dict] = []
    score = 0

    if re.search(r"\bSELECT\s+\*", clean, re.IGNORECASE) and not re.search(r"\bCOUNT\s*\(\s*\*\s*\)", clean, re.IGNORECASE):
        score += 35
        findings.append({"code": "SELECT_STAR", "severity": "CRITICAL", "title": "Full-column scan via SELECT *"})

    has_from = bool(re.search(r"\bFROM\b", upper))
    has_where = bool(re.search(r"\bWHERE\b", upper))
    where_part = re.split(r"\bWHERE\b", upper, maxsplit=1)[1] if has_where else ""
    has_date_filter = bool(
        re.search(r"\b(DATE|TIMESTAMP|PARTITION|CREATED_AT|EVENT_DATE|LOGGED_AT|MEASURED_AT|_PARTITIONTIME|_PARTITIONDATE)\b", where_part)
    )

    if has_from and not has_where:
        score += 40
        findings.append({"code": "MISSING_WHERE", "severity": "CRITICAL", "title": "Unbounded table scan (no WHERE clause)"})
    elif has_from and has_where and not has_date_filter:
        score += 20
        findings.append({"code": "NO_PARTITION_FILTER", "severity": "MEDIUM", "title": "WHERE clause may miss partition/date pruning"})

    if re.search(r"\bCROSS\s+JOIN\b", upper) or re.search(r"\bFROM\s+[^,]+,\s*[^\s]+", clean, re.IGNORECASE):
        score += 30
        findings.append({"code": "CROSS_JOIN", "severity": "CRITICAL", "title": "Cartesian product (CROSS JOIN or comma join)"})

    if re.search(r"\bLIKE\s+['\"]%", clean, re.IGNORECASE):
        score += 15
        findings.append({"code": "LEADING_WILDCARD", "severity": "MEDIUM", "title": "Leading wildcard in LIKE '%...'"})

    if re.search(r"\bNOT\s+IN\s*\(\s*SELECT\b", upper):
        score += 20
        findings.append({"code": "NOT_IN_NULL_TRAP", "severity": "MEDIUM", "title": "NOT IN (SELECT ...) NULL trap"})

    if re.search(r"\bORDER\s+BY\b", upper) and not re.search(r"\bLIMIT\b", upper):
        score += 10
        findings.append({"code": "UNBOUNDED_ORDER_BY", "severity": "LOW", "title": "Global ORDER BY without LIMIT"})

    score = min(100, score)
    risk_level = "CRITICAL" if score >= 50 else ("MEDIUM" if score >= 20 else "LOW")
    return {"score": score, "risk_level": risk_level, "findings": findings}


def main() -> None:
    parser = argparse.ArgumentParser(description="Analyze SQL query for cloud cost & anti-patterns.")
    parser.add_argument("sql_file", nargs="?", type=Path, help="Path to .sql file (or read stdin)")
    parser.add_argument("--json", action="store_true", help="Output JSON")
    args = parser.parse_args()

    sql_text = args.sql_file.read_text(encoding="utf-8") if args.sql_file else sys.stdin.read()
    res = analyze_sql(sql_text)
    if args.json:
        print(json.dumps(res, indent=2))
    else:
        print(f"Risk: {res['risk_level']} ({res['score']}/100)")
        for f in res["findings"]:
            print(f"- [{f['severity']}] {f['code']}: {f['title']}")


if __name__ == "__main__":
    main()
