const SAMPLES = {
  bigquery_leak: {
    schema: "events(event_id STRING, user_id STRING, event_date DATE, payload STRING, revenue_usd FLOAT64)",
    sql: `SELECT *
FROM analytics.events
WHERE user_id NOT IN (SELECT user_id FROM analytics.blocked_users)
ORDER BY revenue_usd DESC;`
  },
  cross_join: {
    schema: "orders(order_id INT64, customer_id INT64, order_date DATE, total FLOAT64)\ncustomers(customer_id INT64, country STRING)",
    sql: `SELECT *
FROM sales.orders o, sales.customers c
WHERE c.country LIKE '%US%';`
  },
  clean_query: {
    schema: "rpm_readings(patient_token STRING, measured_at DATE, systolic INT64)",
    sql: `SELECT
  patient_token,
  COUNT(DISTINCT measured_at) AS reading_days
FROM dwh.rpm_readings
WHERE measured_at >= DATE_TRUNC(CURRENT_DATE(), MONTH)
GROUP BY patient_token
ORDER BY reading_days DESC
LIMIT 100;`
  }
};

const sampleSelect = document.getElementById("sample-select");
const sqlInput = document.getElementById("sql-input");
const schemaInput = document.getElementById("schema-input");
const dialectSelect = document.getElementById("dialect-select");
const apiKeyInput = document.getElementById("gemini-key");
const btnAnalyze = document.getElementById("btn-analyze");

const riskScoreEl = document.getElementById("risk-score");
const riskBadgeEl = document.getElementById("risk-badge");
const findingsEl = document.getElementById("findings-list");
const rewrittenEl = document.getElementById("rewritten-sql");
const aiExplanationEl = document.getElementById("ai-explanation");
const providerLabelEl = document.getElementById("provider-label");

function loadSample(key) {
  const s = SAMPLES[key];
  if (!s) return;
  sqlInput.value = s.sql;
  schemaInput.value = s.schema;
}

function renderAnalysis(analysis) {
  riskScoreEl.textContent = `Cost Risk Score: ${analysis.score}/100`;
  riskBadgeEl.textContent = analysis.riskLevel;
  riskBadgeEl.className = `risk-badge risk-${analysis.riskLevel}`;

  if (analysis.findings.length === 0) {
    findingsEl.innerHTML = `<div class="finding LOW"><strong>All checks passed</strong><p>No cost or anti-pattern issues found.</p></div>`;
  } else {
    findingsEl.innerHTML = analysis.findings
      .map(
        (f) => `<div class="finding ${f.severity}">
          <strong>[${f.severity}] ${f.title}</strong>
          <p>${f.detail}</p>
        </div>`
      )
      .join("");
  }
}

async function callGeminiOptimizer(sql, schema, dialect, analysis, apiKey) {
  const prompt = `You are a senior ${dialect} SQL performance and cost engineer.
Analyze this SQL query and schema, given these static findings: ${JSON.stringify(analysis.findings)}.
Schema: ${schema || "Not provided"}
SQL:
${sql}

Return STRICT JSON with keys:
- "explanation": concise 2-3 sentence explanation of why the original query is risky and what changed.
- "rewritten_sql": clean, optimized ${dialect} SQL query.`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
    }),
  });
  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}`);
  }
  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
  const parsed = JSON.parse(rawText);
  return {
    rewrittenSql: parsed.rewritten_sql || sql,
    explanation: parsed.explanation || "Optimized by Gemini 2.5 Flash.",
    provider: "Gemini 2.5 Flash (Live API)",
  };
}

async function runAnalysis() {
  const sql = sqlInput.value;
  const schema = schemaInput.value;
  const dialect = dialectSelect.value;
  const apiKey = apiKeyInput.value.trim();

  const analysis = window.QueryGuardAnalyzer.analyzeSql(sql, schema);
  renderAnalysis(analysis);

  btnAnalyze.disabled = true;
  btnAnalyze.textContent = "Analyzing...";

  try {
    let aiResult;
    if (apiKey) {
      aiResult = await callGeminiOptimizer(sql, schema, dialect, analysis, apiKey);
    } else {
      aiResult = window.QueryGuardAnalyzer.buildDeterministicRewrite(sql, schema, analysis);
    }
    rewrittenEl.textContent = aiResult.rewrittenSql;
    aiExplanationEl.textContent = aiResult.explanation;
    providerLabelEl.textContent = aiResult.provider;
  } catch (err) {
    const fallback = window.QueryGuardAnalyzer.buildDeterministicRewrite(sql, schema, analysis);
    rewrittenEl.textContent = fallback.rewrittenSql;
    aiExplanationEl.textContent = `${fallback.explanation} (API fallback: ${err.message})`;
    providerLabelEl.textContent = "Offline Fallback";
  } finally {
    btnAnalyze.disabled = false;
    btnAnalyze.textContent = "Analyze & Optimize";
  }
}

sampleSelect.addEventListener("change", (e) => {
  loadSample(e.target.value);
  runAnalysis();
});
btnAnalyze.addEventListener("click", runAnalysis);

loadSample("bigquery_leak");
runAnalysis();
