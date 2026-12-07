import unittest
from queryguard import analyze_sql


class TestQueryGuard(unittest.TestCase):
    def test_detects_select_star_and_missing_where(self):
        res = analyze_sql("SELECT * FROM analytics.events;")
        codes = {f["code"] for f in res["findings"]}
        self.assertIn("SELECT_STAR", codes)
        self.assertIn("MISSING_WHERE", codes)
        self.assertEqual(res["risk_level"], "CRITICAL")

    def test_detects_cross_join_and_not_in(self):
        sql = "SELECT id FROM a CROSS JOIN b WHERE id NOT IN (SELECT id FROM c);"
        res = analyze_sql(sql)
        codes = {f["code"] for f in res["findings"]}
        self.assertIn("CROSS_JOIN", codes)
        self.assertIn("NOT_IN_NULL_TRAP", codes)

    def test_clean_partitioned_query_is_low_risk(self):
        sql = "SELECT id, total FROM orders WHERE event_date >= '2026-12-01' ORDER BY total DESC LIMIT 50;"
        res = analyze_sql(sql)
        self.assertEqual(res["risk_level"], "LOW")
        self.assertEqual(res["findings"], [])


if __name__ == "__main__":
    unittest.main()
