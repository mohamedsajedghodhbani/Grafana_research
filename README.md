# Grafana Issue Intelligence

An interactive, evidence-first analytics dashboard for **46,127 Grafana GitHub issues** (2014-01-16 → 2026-12-04). Built with React, TypeScript, Vite, Tailwind CSS, and Recharts. Every number, chart, and finding is computed deterministically from the two supplied Excel workbooks — there is no mock data and no LLM-generated analysis.

---

## Highlights

- **11 analytical pages** covering executive overview, temporal trends, classification, contributors, complexity, domains, sub-issue structure, statistical inference, insights, record exploration, and data quality.
- **Global filters** (date, state, type, priority, author association, domain, complexity tier, cross-domain breadth, author search) applied consistently across every page, with active-filter chips, URL persistence, and one-click reset.
- **Real statistics**: Spearman/Pearson correlation, OLS regression on log-resolution, Kruskal–Wallis and Mann–Whitney tests, IQR outlier detection, box plots, log histograms, heatmaps, parallel coordinates.
- **Deterministic insights** with evidence, interpretation, recommendation, limitations, and confidence ratings.
- **Exports**: CSV of the filtered explorer population and a print-to-PDF analytical report.
- **Reproducible pipeline**: source workbooks are copied byte-for-byte and transformed by a documented Python script into compact JSON.

---

## Quick start

### Prerequisites

- Node.js 18+ (20 LTS recommended)
- Python 3.10+ with `pandas` and `openpyxl` — only needed to regenerate the dataset

### Run the app

```bash
npm install
npm run dev
```

Open http://localhost:5173. The preprocessed data in `public/data/` is already committed, so no Python step is required to run the dashboard.

### Production build

```bash
npm run build
npm run preview
```

### Tests

```bash
npm test
```

The suite in `tests/stats.test.ts` covers descriptive statistics, correlation, outlier fencing, hypothesis tests, and multiple regression.

### Regenerate the dataset

```bash
npm run prepare-data
```

This reads the two workbooks from `data/source/`, validates the `Data` sheet against `Summary`, and rewrites the payloads in `public/data/` (both plain `.json` and compressed `.json.gz`). The app loads the gzip payload and falls back to plain JSON if needed.

---

## Tech stack

| Layer | Choice |
| --- | --- |
| UI | React 18, TypeScript 5.7 |
| Build | Vite 6 |
| Styling | Tailwind CSS 3.4, CSS custom properties for light/dark themes |
| Charts | Recharts 2.15 + custom SVG (box plots, correlation heatmap, parallel coordinates) |
| Icons | Lucide React |
| Data transfer | `fflate` gzip decoding |
| Statistics | In-house implementation in `src/lib/stats.ts` (validated with Vitest) |
| Data prep | Python, pandas, openpyxl |

---

## Project structure

```
dataset_r2026/
├─ data/
│  └─ source/                    # original workbooks, untouched
│     ├─ grafana_issues_features.xlsx
│     └─ grafana_issues_with_subissues_links.xlsx
├─ public/data/                  # generated payloads consumed by the app
│  ├─ issues.json(.gz)           # 46,127 issue records
│  ├─ subissues.json(.gz)        # parent/child hierarchy from the links workbook
│  ├─ validation.json(.gz)       # 62 Summary-sheet checks
│  ├─ quality.json(.gz)          # missingness, duplicates, date integrity, links
│  └─ meta.json(.gz)             # snapshot, counts, source hashes, methods
├─ scripts/prepare_data.py       # reproducible preprocessing + validation
├─ src/
│  ├─ components/                # Layout, FilterBar, UI primitives, ChartKit
│  ├─ lib/                       # data loader, analytics, stats, insights, formatting
│  ├─ pages/                     # the 11 dashboard pages
│  ├─ state/app.tsx              # global filter context + URL sync
│  ├─ types.ts                   # payload and filter contracts
│  ├─ App.tsx / main.tsx
│  └─ index.css
├─ tests/stats.test.ts
├─ index.html
└─ README.md
```

---

## Dataset

### Source workbooks

| File | Sheet | Shape | Role |
| --- | --- | --- | --- |
| `grafana_issues_features.xlsx` | `Data` | 46,127 × 54 | Authoritative issue-level records |
| `grafana_issues_features.xlsx` | `Summary` | 50 × 3 | Published aggregates used for validation |
| `grafana_issues_with_subissues_links.xlsx` | `Issues` | 309 × 5 | Parent issue list |
| `grafana_issues_with_subissues_links.xlsx` | `Sub-issues` | 2,526 × 6 | Parent→child links |

### Derived field groups

- **Identity & status**: number, url, title, state, state reason, author, author association, assignees, milestone, timestamps, locked.
- **Classification**: labels, label count, type tokens and `primary_type`, areas, datasources, priority tokens and `primary_priority`.
- **Domains**: normalized `keyword_domains`, raw `domains_all`, `n_domains`, `is_cross_domain`, `primary_domain`.
- **Text signals**: title/body length, body words, code blocks, images, URLs, stack traces, version mentions, issue references.
- **Structure**: sub-issue totals/completion, is-sub-issue, parent number, checklist totals/completion, split flag.
- **Complexity**: `complexity_score` and `complexity_tier` (low < 25, medium 25 to < 50, high ≥ 50).
- **Time**: created year/month/quarter, closed year/month, open age in days.

### Population at snapshot

| Metric | Value |
| --- | --- |
| Issues | 46,127 |
| Open / closed | 2,413 / 43,714 |
| Closure rate | 94.77% |
| Distinct authors | 16,109 |
| Median / mean resolution | 19.09 / 190.59 days |
| Cross-domain issues | 37,100 (80.4%) |
| Parent issues | 312 |
| Sub-issue rows | 2,482 |
| Domains in taxonomy | 12 |

---

## Pages

| Route | Page | Focus |
| --- | --- | --- |
| `/` | Executive Overview | Headline KPIs, mix, trends, top signals |
| `/temporal` | Temporal Analysis | Creation/closure cadence, cohorts, seasonality, resolution drift |
| `/issues` | Issues & Classification | Type/priority/label coverage, resolution by type, classification gaps |
| `/contributors` | Contributors | Concentration, Pareto, association mix, author behavior |
| `/complexity` | Complexity | Score distribution, tier outcomes, driver correlations |
| `/domains` | Domains | Domain volume, cross-domain structure, resolution by domain |
| `/sub-issues` | Sub-Issues & Relationships | Parent-child completion, hierarchy explorer, link caveats |
| `/advanced` | Advanced Statistical Analysis | Correlation matrix, regression, tests, outliers, box plots |
| `/insights` | Insights & Findings | Filterable evidence cards + printable report |
| `/explorer` | Detailed Data Explorer | Search, sort, column selection, row detail, CSV export |
| `/quality` | Data Quality & Methods | Validation, missingness, duplicates, methods, limitations |

---

## Global filters

| Filter | Behavior |
| --- | --- |
| Date range | Matches **creation** date; presets and custom bounds |
| State | Open / closed |
| Issue type | Multi-select of derived `primary_type` |
| Priority | Multi-select of derived `primary_priority` |
| Author association | Multi-select (MEMBER, CONTRIBUTOR, …) |
| Domain | Multi-select against normalized domain tokens |
| Complexity tier | Low / medium / high |
| Domain breadth | All / cross-domain / single-domain |
| Author search | Case-insensitive substring on author |

Filters are stored in the URL query string, so views are shareable. Every KPI, chart, insight, and export recomputes from the filtered set. Empty results render explicit empty states rather than zeros.

---

## KPI definitions

| KPI | Formula |
| --- | --- |
| Total issues | Row count in the filtered population |
| Closure rate | Closed ÷ total |
| Median / mean resolution | Median / mean of `closed_at − created_at` (days) for closed issues |
| p90 resolution | 90th percentile of resolution days |
| Median open age | Median of `snapshot − created_at` for open issues |
| Contributors | Distinct `author` values |
| Avg comments / reactions | Mean comments / reactions per issue |
| Cross-domain share | Issues with `n_domains > 1` ÷ total |
| Untyped share | Issues with `primary_type = "Untyped"` ÷ total |
| Priority coverage | Issues with a real priority ÷ total |
| Sub-issue completion | Completed child links ÷ total child links for parent issues |
| Checklist completion | Completed checklist items ÷ total checklist items |
| Complexity tier | Provided tiers: low < 25, medium 25–< 50, high ≥ 50 |

Missing values are excluded pair-wise from a calculation; they are **not** coerced to zero.

---

## Statistical methods

All routines live in `src/lib/stats.ts` and are exercised by the test suite.

- **Descriptive statistics** — null-safe median, mean, percentiles (p90/p95/p99), min/max, standard deviation.
- **Distributions** — configurable histograms; log10(days + 1) histograms for heavy-tailed resolution; box statistics with Tukey whiskers at 1.5 × IQR. Values outside the fences are flagged, not deleted.
- **Correlation** — Spearman rank correlation with tie correction is the default because resolution is strongly right-skewed; Pearson is available for comparison. Matrices use pairwise-complete observations and report the pairwise *n*.
- **Group tests** — Kruskal–Wallis for 3+ groups and Mann–Whitney U for two groups, using normal approximations with tie correction. p-values are two-sided and **unadjusted** for multiple comparisons; effect size and medians should be read alongside significance.
- **Regression** — OLS of `log10(days_to_close + 1)` on complexity score, label count, domain count, log10 body words, comments, and issue references, capped at 12,000 closed issues for responsiveness. Outputs coefficients, standard errors, t statistics, R², adjusted R², and RMSE. This is an **adjusted description, not a causal model**.
- **Outliers** — IQR fences on resolution; text-field extremes are reported separately on the Quality page.
- **Small samples** — pages show a sample warning below 100 records; insights are suppressed below 30 records.

Important confounding note: labels, comments, domains, and issue references accumulate over an issue's lifetime, so they partly encode issue age. Correlations involving those fields should not be read as independent drivers.

---

## Insights engine

`src/lib/insights.ts` applies explicit rules and thresholds to the filtered population. Each insight carries:

- category, title, and one-sentence finding
- evidence lines with the underlying counts/statistics
- scope, interpretation, recommendation
- limitation and a confidence rating (`high`, `medium`, `low`)

Insights are deterministic, filter-aware, and suppressed when the population is too small. They are not generated by a language model. The page also produces a print-optimized report with the applied filters, KPI table, all findings, methods, source hashes, and limitations.

---

## Data preparation pipeline

`scripts/prepare_data.py` performs:

1. Reads both workbooks with pandas/openpyxl without modifying the originals.
2. Verifies the `Data` sheet against the `Summary` sheet across 62 checks (overview totals, complexity tiers, top-10 types, author associations, yearly cohorts).
3. Derives primary type/priority/domain, domain breadth, complexity tier, calendar fields, and open age.
4. Builds the parent-child hierarchy from the links workbook and cross-checks it against `Data`.
5. Computes missingness, duplicate counts, date-integrity checks, text outliers, and the 2024-02-15 migration batch.
6. Writes reproducible JSON payloads plus gzip copies and records SHA-256 hashes of both source files.

**Authoritative source decision:** the `Data` sheet wins for sub-issue counts. The links workbook is used only for hierarchy detail and is explicitly flagged where it disagrees.

---

## Data quality and validation

- **62/62 Summary checks pass**: Overview (8), Complexity tiers (6), Top 10 types (20), Author association (4), Year cohorts (24).
- **No duplicate IDs, issue numbers, URLs, or full rows.** 871 rows share 356 titles, which is expected for re-filed and templated issues.
- **Date integrity**: zero closed-before-created, zero negative resolution, zero resolution-formula mismatches; 2 rows have `closed_at` after `updated_at`.
- **Five source columns are entirely empty** (`n_participants`, `n_linked_prs`, `n_cross_references`, `n_label_changes`, `n_timeline_events`) and are excluded from derived analysis.
- **Missing classification is structural**: type is missing for 49.3% of issues, priority for 93.4%.
- **Links workbook caveats**: 15 child IDs absent from `Data`, 63 state mismatches, 42 completed-count mismatches, 2 duplicate link rows.
- **Migration event**: 310 issues on 2024-02-15, 276 by one author, 270 labeled `migrated-discussions` — a data-generation batch, not organic intake.

---

## Exports

- **Explorer CSV** — 47 source/derived fields for the full filtered search result (not just the visible page), with proper CSV quoting.
- **Insights CSV** — every generated finding with evidence, interpretation, recommendation, and limitation.
- **PDF report** — use the “Export PDF report” button on Insights (or print on Quality) and choose *Save as PDF*. Dedicated print styles hide navigation and reveal a report-only layout.

---

## Performance notes

- The 26 MB issue payload is served as a ~5 MB gzip file and decoded once on load, then held in memory.
- Pages memoize expensive aggregations against the filtered population.
- Regression is capped at 12,000 records; scatter plots are decimated for rendering.
- Heavy visualizations (box plots, heatmaps, parallel coordinates) are custom SVG to avoid unnecessary chart-library overhead.

---

## Limitations

- **Latest-state snapshot, not an event stream.** State changes, label edits, and reopenings are not reconstructable.
- **No semantic NLP.** Text analysis is limited to counts (words, code blocks, URLs, versions, references).
- **Right-censoring.** Open issues have no resolution time; recent cohorts are structurally incomplete. 2026 is partial through December 4.
- **Classification gaps.** Nearly half of issues lack a type and most lack a priority; “Untyped” and “No priority” are absence categories, not substantive ones.
- **Observational data.** All associations are correlations. No experiment, randomization, or causal identification is present.
- **Link workbook inconsistency.** Hierarchy charts rely on `Data` aggregates; use the Sub-Issues page caveats when interpreting individual relationships.
- **Unadjusted p-values.** Multiple tests are reported; treat borderline significance cautiously.
- **Snapshot-bound counts.** Headline claims in this README describe the 2026-12-04 extract and will change if the data is regenerated.

---

## Source attribution

Issue data is derived from the two Grafana GitHub issue workbooks supplied with this project. Original files are preserved unchanged in `data/source/`. SHA-256 checksums are recorded in `public/data/meta.json` and displayed on the Data Quality page.
