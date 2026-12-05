"""
Prepare the Grafana issue analytics dataset.

Reads the two source workbooks and writes compact, typed JSON files consumed by
the React application.  The source files are never modified.

Outputs (public/data):
  issues.json      - all issue records + field dictionary
  subissues.json   - normalized parent -> child hierarchy
  validation.json  - computed KPIs vs. the Summary sheet
  quality.json     - missingness, duplicates, integrity checks
  meta.json        - manifest, checksums, snapshot metadata
"""

from __future__ import annotations

import gzip
import hashlib
import json
import math
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data" / "source"
OUT = ROOT / "public" / "data"
FEATURES = SOURCE / "grafana_issues_features.xlsx"
LINKS = SOURCE / "grafana_issues_with_subissues_links.xlsx"

OUT.mkdir(parents=True, exist_ok=True)


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def clean(value):
    """Convert pandas/numpy scalars into JSON-safe values."""
    if value is None:
        return None
    if isinstance(value, (pd.Timestamp, datetime)):
        if pd.isna(value):
            return None
        return value.isoformat()
    if isinstance(value, (np.bool_, bool)):
        return bool(value)
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating, float)):
        if math.isnan(value) or math.isinf(value):
            return None
        return round(float(value), 6)
    if pd.isna(value):
        return None
    return value


def split_tokens(value):
    if not isinstance(value, str) or not value.strip():
        return []
    return [v.strip() for v in value.split("|") if v.strip()]


def first_token(value, fallback):
    tokens = split_tokens(value)
    return tokens[0] if tokens else fallback


print("Reading workbooks...")
df = pd.read_excel(FEATURES, sheet_name="Data")
summary = pd.read_excel(FEATURES, sheet_name="Summary", header=None)
issues_sheet = pd.read_excel(LINKS, sheet_name="Issues")
sub_sheet = pd.read_excel(LINKS, sheet_name="Sub-issues")

issues_sheet.columns = ["number", "title", "state", "n_sub", "url"]
sub_sheet.columns = ["parent", "child", "title", "state", "repo", "url"]

for col in ["created_at", "updated_at", "closed_at"]:
    df[col] = pd.to_datetime(df[col], errors="coerce")

snapshot = df["updated_at"].max()
snapshot_date = snapshot.normalize()

# ---------------------------------------------------------------------------
# Derived analytical fields
# ---------------------------------------------------------------------------
df["primary_type"] = df["type"].map(lambda v: first_token(v, "Untyped"))
df["primary_priority"] = df["priority"].map(lambda v: first_token(v, "No priority"))
df["primary_domain"] = df["keyword_domains"].map(lambda v: first_token(v, "Unclassified"))

parent_match = df["parent_issue_url"].astype("string").str.extract(r"/issues/(\d+)", expand=False)
df["parent_number"] = pd.to_numeric(parent_match, errors="coerce")

df["created_year"] = df["created_at"].dt.year
df["created_month"] = df["created_at"].dt.strftime("%Y-%m")
df["created_quarter"] = df["created_at"].dt.year.astype(str) + "-Q" + df["created_at"].dt.quarter.astype(str)
df["closed_year"] = df["closed_at"].dt.year
df["closed_month"] = df["closed_at"].dt.strftime("%Y-%m")
df["age_days"] = np.where(
    df["state"].eq("open"),
    (snapshot - df["created_at"]).dt.total_seconds() / 86400,
    np.nan,
)

# ---------------------------------------------------------------------------
# Field dictionary / row extraction
# ---------------------------------------------------------------------------
FIELDS = [
    ("id", "ID", "int", "Identity", "GitHub issue database id"),
    ("number", "Issue #", "int", "Identity", "Repository issue number"),
    ("url", "URL", "string", "Identity", "GitHub issue URL"),
    ("title", "Title", "string", "Identity", "Issue title"),
    ("state", "State", "string", "Status", "open / closed at snapshot"),
    ("state_reason", "State reason", "string", "Status", "completed / not planned / duplicate / reopened"),
    ("author", "Author", "string", "People", "GitHub login of issue author"),
    ("author_association", "Association", "string", "People", "NONE / CONTRIBUTOR / MEMBER / COLLABORATOR"),
    ("assignees", "Assignees", "string", "People", "Assignee logins (70.6% missing)"),
    ("milestone", "Milestone", "string", "Planning", "Milestone title (87.3% missing)"),
    ("created_at", "Created", "datetime", "Time", "Issue creation timestamp (UTC)"),
    ("updated_at", "Updated", "datetime", "Time", "Last update timestamp (UTC)"),
    ("closed_at", "Closed", "datetime", "Time", "Closure timestamp (UTC), null when open"),
    ("days_to_close", "Days to close", "float", "Resolution", "Calendar days from creation to closure; closed only"),
    ("locked", "Locked", "bool", "Status", "Conversation locked"),
    ("comments", "Comments", "int", "Engagement", "Comment count"),
    ("reactions_total", "Reactions", "int", "Engagement", "Total reaction count"),
    ("labels", "Labels", "string", "Classification", "Pipe-separated label names"),
    ("n_labels", "Label count", "int", "Classification", "Number of labels"),
    ("type", "Type labels", "string", "Classification", "Pipe-separated type/* labels, without prefix"),
    ("primary_type", "Primary type", "string", "Classification", "First type token or Untyped"),
    ("areas", "Area labels", "string", "Classification", "Pipe-separated area labels"),
    ("datasources", "Datasources", "string", "Classification", "Pipe-separated datasource labels"),
    ("priority", "Priority labels", "string", "Classification", "Pipe-separated prio/* labels"),
    ("primary_priority", "Primary priority", "string", "Classification", "First priority token or No priority"),
    ("other_labels", "Other labels", "string", "Classification", "Remaining labels"),
    ("keyword_domains", "Normalized domains", "string", "Domains", "Curated 12-domain taxonomy, pipe-separated"),
    ("domains_all", "All domain tokens", "string", "Domains", "All mapped raw domain tokens"),
    ("n_domains", "Domain count", "int", "Domains", "Number of raw domain tokens"),
    ("is_cross_domain", "Cross-domain", "bool", "Domains", "True when n_domains > 1"),
    ("primary_domain", "Primary domain", "string", "Domains", "First normalized domain or Unclassified"),
    ("title_len", "Title length", "int", "Text", "Characters in title"),
    ("body_len", "Body length", "int", "Text", "Characters in body"),
    ("body_words", "Body words", "int", "Text", "Words in body"),
    ("code_blocks", "Code blocks", "int", "Text", "Fenced code blocks in body"),
    ("n_images", "Images", "int", "Text", "Images in body"),
    ("n_urls", "URLs", "int", "Text", "URLs in body"),
    ("has_stack_trace", "Stack trace", "bool", "Text", "Body contains a stack trace"),
    ("n_versions_mentioned", "Version mentions", "int", "Text", "Version-like strings mentioned"),
    ("n_issue_refs", "Issue references", "int", "Text", "Referenced issue numbers"),
    ("referenced_issues", "Referenced issues", "string", "Text", "Referenced issue list (94.4% missing)"),
    ("has_sub_issues", "Has sub-issues", "bool", "Structure", "Issue is a parent"),
    ("sub_issues_total", "Sub-issues", "int", "Structure", "Number of sub-issues"),
    ("sub_issues_completed", "Sub-issues done", "int", "Structure", "Completed sub-issues"),
    ("sub_issues_pct_completed", "Sub-issues %", "int", "Structure", "Rounded completion percentage"),
    ("is_sub_issue", "Is sub-issue", "bool", "Structure", "Issue has a parent issue"),
    ("parent_issue_url", "Parent URL", "string", "Structure", "GitHub API URL of parent issue"),
    ("parent_number", "Parent #", "int", "Structure", "Parsed parent issue number"),
    ("checklist_total", "Checklist items", "int", "Structure", "Markdown checklist items"),
    ("checklist_done", "Checklist done", "int", "Structure", "Checked checklist items"),
    ("is_split", "Split", "bool", "Structure", "Issue was split into sub-issues/checklist"),
    ("complexity_score", "Complexity", "float", "Complexity", "Provided complexity score (0-64)"),
    ("complexity_tier", "Complexity tier", "string", "Complexity", "low < 25, medium 25-50, high >= 50"),
    ("created_year", "Created year", "int", "Derived", "Extracted creation year"),
    ("created_month", "Created month", "string", "Derived", "YYYY-MM creation month"),
    ("created_quarter", "Created quarter", "string", "Derived", "YYYY-Qn creation quarter"),
    ("closed_year", "Closed year", "int", "Derived", "Extracted closure year"),
    ("closed_month", "Closed month", "string", "Derived", "YYYY-MM closure month"),
    ("age_days", "Open age (days)", "float", "Derived", "Snapshot date minus created_at for open issues"),
]

field_meta = [
    {"key": k, "label": label, "type": typ, "group": group, "description": desc}
    for k, label, typ, group, desc in FIELDS
]

rows = []
for record in df.to_dict(orient="records"):
    rows.append([clean(record[k]) for k, *_ in FIELDS])

issues_payload = {
    "generatedAt": datetime.now(timezone.utc).isoformat(),
    "snapshot": snapshot_date.strftime("%Y-%m-%d"),
    "count": len(rows),
    "fields": field_meta,
    "rows": rows,
}

# ---------------------------------------------------------------------------
# Validation against the Summary sheet
# ---------------------------------------------------------------------------
def summary_value(section_start: int, label: str, column: int = 1):
    for i in range(section_start, min(section_start + 20, len(summary))):
        value = summary.iloc[i, 0]
        if isinstance(value, str) and value.strip().lower() == label.lower():
            return summary.iloc[i, column]
    return None


validation_groups = []


def add_group(name: str, items: list[dict]):
    passed = sum(1 for item in items if item["status"] == "pass")
    validation_groups.append(
        {
            "name": name,
            "passed": passed,
            "total": len(items),
            "items": items,
        }
    )


def comparison(label: str, summary_val, computed_val, tolerance=0.01):
    if summary_val is None:
        return {
            "label": label,
            "summary": None,
            "computed": computed_val,
            "delta": None,
            "status": "unavailable",
        }
    try:
        s = float(summary_val)
        c = float(computed_val)
        delta = abs(s - c)
        status = "pass" if delta <= tolerance else "fail"
    except (TypeError, ValueError):
        status = "pass" if str(summary_val) == str(computed_val) else "fail"
        delta = None
    return {
        "label": label,
        "summary": clean(summary_val),
        "computed": clean(computed_val),
        "delta": clean(delta),
        "status": status,
    }


overview_items = [
    comparison("Total issues", summary_value(4, "Total issues"), len(df)),
    comparison("Open issues", summary_value(4, "Open"), int((df["state"] == "open").sum())),
    comparison("Closed issues", summary_value(4, "Closed"), int((df["state"] == "closed").sum())),
    comparison(
        "Avg days to close",
        summary_value(4, "Avg days to close (closed issues)"),
        df.loc[df["state"] == "closed", "days_to_close"].mean(),
        0.001,
    ),
    comparison("Total comments", summary_value(4, "Total comments"), int(df["comments"].sum())),
    comparison("Total reactions", summary_value(4, "Total reactions"), int(df["reactions_total"].sum())),
    comparison("Cross-domain issues", summary_value(4, "Cross-domain issues"), int(df["is_cross_domain"].sum())),
    comparison("Issues with stack trace", summary_value(4, "Issues with stack trace"), int(df["has_stack_trace"].sum())),
]
add_group("Overview", overview_items)

tier_items = []
for tier in ["low", "medium", "high"]:
    subset = df[df["complexity_tier"] == tier]
    tier_items.append(
        comparison(f"{tier} — issues", summary_value(13, tier, 1), len(subset))
    )
    tier_items.append(
        comparison(
            f"{tier} — avg days to close",
            summary_value(13, tier, 2),
            subset.loc[subset["state"] == "closed", "days_to_close"].mean(),
            0.001,
        )
    )
add_group("Complexity tiers", tier_items)

type_items = []
for i in range(19, 29):
    label = summary.iloc[i, 0]
    if not isinstance(label, str):
        continue
    subset = df[df["type"] == label]
    type_items.append(comparison(f"{label} — issues", summary.iloc[i, 1], len(subset)))
    type_items.append(
        comparison(f"{label} — open", summary.iloc[i, 2], int((subset["state"] == "open").sum()))
    )
add_group("Top 10 types", type_items)

assoc_items = []
for i in range(31, 35):
    label = summary.iloc[i, 0]
    if not isinstance(label, str):
        continue
    assoc_items.append(
        comparison(f"{label} — issues", summary.iloc[i, 1], int((df["author_association"] == label).sum()))
    )
add_group("Author association", assoc_items)

year_items = []
for i in range(37, 49):
    raw_year = summary.iloc[i, 0]
    if pd.isna(raw_year):
        continue
    year = int(raw_year)
    subset = df[df["created_year"] == year]
    year_items.append(comparison(f"{year} — created", summary.iloc[i, 1], len(subset)))
    year_items.append(
        comparison(f"{year} — still open", summary.iloc[i, 2], int((subset["state"] == "open").sum()))
    )
add_group("Year cohorts", year_items)

validation_payload = {
    "generatedAt": datetime.now(timezone.utc).isoformat(),
    "groups": validation_groups,
    "totalItems": sum(g["total"] for g in validation_groups),
    "passedItems": sum(g["passed"] for g in validation_groups),
}

# ---------------------------------------------------------------------------
# Sub-issue hierarchy
# ---------------------------------------------------------------------------
data_by_number = df.set_index("number", drop=False)
parent_summary = df[df["has_sub_issues"]].copy()

link_parents = set(issues_sheet["number"].dropna().astype(int).tolist())
all_parent_numbers = set(parent_summary["number"].astype(int).tolist()) | link_parents

# Normalize links; keep first duplicate only.
sub_links = sub_sheet.copy()
sub_links["parent"] = pd.to_numeric(sub_links["parent"], errors="coerce")
sub_links["child"] = pd.to_numeric(sub_links["child"], errors="coerce")
sub_links = sub_links.dropna(subset=["parent", "child"])
duplicate_link_rows = int(sub_links.duplicated(["parent", "child"]).sum())
sub_links = sub_links.drop_duplicates(["parent", "child"])
sub_links["parent"] = sub_links["parent"].astype(int)
sub_links["child"] = sub_links["child"].astype(int)

# Data-derived child rows (covers parents missing from the links workbook).
data_children = df[df["parent_number"].notna()].copy()
data_children["parent_number"] = data_children["parent_number"].astype(int)

link_pairs = set(zip(sub_links["parent"], sub_links["child"]))
data_pairs = set(zip(data_children["parent_number"], data_children["number"]))

child_records: dict[int, dict[int, dict]] = {}

for _, row in sub_links.iterrows():
    parent = int(row["parent"])
    child = int(row["child"])
    in_data = child in data_by_number.index
    data_state = data_by_number.at[child, "state"] if in_data else None
    link_state = str(row["state"]).lower() if isinstance(row["state"], str) else None
    state = data_state if data_state else link_state
    child_records.setdefault(parent, {})[child] = {
        "number": child,
        "title": data_by_number.at[child, "title"] if in_data else clean(row["title"]),
        "state": state,
        "repo": clean(row["repo"]) if isinstance(row["repo"], str) else "grafana/grafana",
        "url": data_by_number.at[child, "url"] if in_data else clean(row["url"]),
        "existsInData": bool(in_data),
        "stateSource": "data" if data_state else "links",
        "stateMismatch": bool(in_data and link_state and data_state != link_state),
        "source": "links",
    }

for _, row in data_children.iterrows():
    parent = int(row["parent_number"])
    child = int(row["number"])
    if child in child_records.get(parent, {}):
        continue
    child_records.setdefault(parent, {})[child] = {
        "number": child,
        "title": row["title"],
        "state": row["state"],
        "repo": "grafana/grafana",
        "url": row["url"],
        "existsInData": True,
        "stateSource": "data",
        "stateMismatch": False,
        "source": "data",
    }

parents_payload = []
for parent in sorted(all_parent_numbers):
    if parent in data_by_number.index:
        p = data_by_number.loc[parent]
        parent_record = {
            "number": parent,
            "title": p["title"],
            "state": p["state"],
            "url": p["url"],
            "createdAt": clean(p["created_at"]),
            "closedAt": clean(p["closed_at"]),
            "type": p["primary_type"],
            "complexity": clean(p["complexity_score"]),
            "tier": p["complexity_tier"],
            "author": p["author"],
            "subIssuesTotal": int(p["sub_issues_total"]),
            "subIssuesCompleted": int(p["sub_issues_completed"]),
            "completionPct": int(p["sub_issues_pct_completed"]),
            "inData": True,
        }
    else:
        parent_record = {
            "number": parent,
            "title": f"Issue #{parent}",
            "state": "unknown",
            "url": f"https://github.com/grafana/grafana/issues/{parent}",
            "createdAt": None,
            "closedAt": None,
            "type": "Unknown",
            "complexity": None,
            "tier": None,
            "author": None,
            "subIssuesTotal": 0,
            "subIssuesCompleted": 0,
            "completionPct": 0,
            "inData": False,
        }

    children = sorted(
        child_records.get(parent, {}).values(),
        key=lambda c: (0 if c["state"] == "open" else 1, c["number"]),
    )
    parent_record["children"] = children
    parent_record["childRows"] = len(children)
    parent_record["closedChildRows"] = sum(1 for c in children if c["state"] == "closed")
    parent_record["openChildRows"] = sum(1 for c in children if c["state"] == "open")
    parents_payload.append(parent_record)

parents_payload.sort(key=lambda p: (-p["subIssuesTotal"], p["number"]))

subissues_payload = {
    "generatedAt": datetime.now(timezone.utc).isoformat(),
    "parents": parents_payload,
    "summary": {
        "parents": len(parents_payload),
        "parentsInData": sum(1 for p in parents_payload if p["inData"]),
        "linkRows": int(len(sub_sheet)),
        "uniqueLinks": int(len(sub_links)),
        "duplicateLinkRows": duplicate_link_rows,
        "childrenInData": int(df["is_sub_issue"].sum()),
        "aggregateChildren": int(df["sub_issues_total"].sum()),
        "aggregateCompleted": int(df["sub_issues_completed"].sum()),
        "linksMissingFromData": int(len(set(sub_links["child"]) - set(df["number"]))),
        "stateMismatches": int(
            sum(1 for c in child_records.values() for child in c.values() if child["stateMismatch"])
        ),
        "parentsMissingFromLinks": int(len(set(parent_summary["number"].astype(int)) - link_parents)),
    },
}

# ---------------------------------------------------------------------------
# Data quality
# ---------------------------------------------------------------------------
missingness = []
for key, label, typ, group, _description in FIELDS:
    missing = int(df[key].isna().sum())
    missingness.append(
        {
            "key": key,
            "label": label,
            "group": group,
            "type": typ,
            "missing": missing,
            "missingPct": round(100 * missing / len(df), 3),
            "unique": int(df[key].nunique(dropna=True)),
        }
    )

empty_columns = [m["key"] for m in missingness if m["missing"] == len(df)]
title_dupes = df[df["title"].duplicated(keep=False)]

closed = df[df["state"] == "closed"]
date_integrity = {
    "minCreated": clean(df["created_at"].min()),
    "maxCreated": clean(df["created_at"].max()),
    "minClosed": clean(df["closed_at"].min()),
    "maxClosed": clean(df["closed_at"].max()),
    "closedWithoutClosedAt": int(((df["state"] == "closed") & df["closed_at"].isna()).sum()),
    "openWithClosedAt": int(((df["state"] == "open") & df["closed_at"].notna()).sum()),
    "closedBeforeCreated": int((df["closed_at"] < df["created_at"]).sum()),
    "updatedBeforeCreated": int((df["updated_at"] < df["created_at"]).sum()),
    "closedAfterUpdated": int((df["closed_at"] > df["updated_at"]).sum()),
    "negativeResolution": int((df["days_to_close"] < 0).sum()),
    "resolutionFormulaMismatches": int(
        (
            (
                (df["closed_at"] - df["created_at"]).dt.total_seconds() / 86400
                - df["days_to_close"]
            ).abs()
            > 0.01
        ).sum()
    ),
    "maxResolutionDays": clean(df["days_to_close"].max()),
    "minResolutionDays": clean(df["days_to_close"].min()),
}

migration = df[
    (df["created_at"].dt.date.astype(str) == "2024-02-15")
]
migration_event = {
    "date": "2024-02-15",
    "issues": int(len(migration)),
    "authors": int(migration["author"].nunique()),
    "topAuthor": migration["author"].value_counts().index[0] if len(migration) else None,
    "topAuthorIssues": int(migration["author"].value_counts().iloc[0]) if len(migration) else 0,
    "migratedDiscussionLabels": int(
        migration["labels"].fillna("").str.contains("migrated-discussions").sum()
    ),
    "featureRequests": int(migration["primary_type"].eq("feature-request").sum()),
}

quality_payload = {
    "generatedAt": datetime.now(timezone.utc).isoformat(),
    "snapshot": snapshot_date.strftime("%Y-%m-%d"),
    "rows": len(df),
    "columns": len(FIELDS),
    "sourceRows": int(df.shape[0]),
    "sourceColumns": int(df.shape[1]),
    "duplicates": {
        "fullRows": int(df.duplicated().sum()),
        "id": int(df["id"].duplicated().sum()),
        "number": int(df["number"].duplicated().sum()),
        "url": int(df["url"].duplicated().sum()),
        "titleRows": int(len(title_dupes)),
        "titleGroups": int(title_dupes["title"].nunique()),
    },
    "emptyColumns": empty_columns,
    "missingness": missingness,
    "dateIntegrity": date_integrity,
    "outliers": {
        "bodyLenOver100k": int((df["body_len"] > 100_000).sum()),
        "versionMentionsOver100": int((df["n_versions_mentioned"] > 100).sum()),
        "urlsOver50": int((df["n_urls"] > 50).sum()),
        "maxBodyLen": int(df["body_len"].max()),
        "maxVersionMentions": int(df["n_versions_mentioned"].max()),
        "maxUrls": int(df["n_urls"].max()),
    },
    "migrationEvent": migration_event,
    "subIssueLinks": subissues_payload["summary"],
    "notes": [
        "Five extract columns are fully empty: n_participants, n_linked_prs, n_cross_references, n_label_changes, n_timeline_events.",
        "Type is missing for 49.3% of issues; priority is missing for 93.4%.",
        "The sub-issue links workbook is incomplete and contains state inconsistencies; Data aggregates are treated as authoritative.",
        "2026 is partial, through the snapshot date.",
        "Resolution time is observed only for closed issues; recent cohorts are right-censored.",
    ],
}

# ---------------------------------------------------------------------------
# Meta manifest
# ---------------------------------------------------------------------------
meta_payload = {
    "generatedAt": datetime.now(timezone.utc).isoformat(),
    "snapshot": snapshot_date.strftime("%Y-%m-%d"),
    "snapshotTimestamp": clean(snapshot),
    "counts": {
        "issues": int(len(df)),
        "open": int((df["state"] == "open").sum()),
        "closed": int((df["state"] == "closed").sum()),
        "authors": int(df["author"].nunique()),
        "parents": int(df["has_sub_issues"].sum()),
        "subIssues": int(df["is_sub_issue"].sum()),
        "domains": 12,
    },
    "sources": [
        {
            "file": FEATURES.name,
            "sha256": sha256(FEATURES),
            "sheets": ["Summary", "Data"],
        },
        {
            "file": LINKS.name,
            "sha256": sha256(LINKS),
            "sheets": ["Issues", "Sub-issues"],
        },
    ],
    "methods": {
        "resolutionDays": "closed_at - created_at, expressed in calendar days",
        "closureRate": "closed issues / all issues in the selected population",
        "openAge": "snapshot date - created_at, for issues that are still open",
        "median": "50th percentile of observed values; null-safe",
        "complexityTiers": "low < 25, medium 25 to < 50, high >= 50 (provided tiers)",
        "primaryType": "first token of the type field, or Untyped",
        "primaryDomain": "first token of keyword_domains, or Unclassified",
        "crossDomain": "n_domains > 1",
    },
    "limitations": [
        "Latest-state snapshot; not a complete historical event stream.",
        "No participant, linked-PR, label-change, cross-reference, or timeline-event columns are populated.",
        "Text analysis uses metadata counts only; no semantic NLP is performed.",
        "Sub-issue links workbook is partial and inconsistent; Data aggregates are authoritative.",
        "Open issues have no resolution time; recent cohorts are right-censored.",
    ],
}


def write_json(name: str, payload):
    path = OUT / name
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    path.write_bytes(raw)
    with gzip.open(str(path) + ".gz", "wb", compresslevel=9) as fh:
        fh.write(raw)
    size = path.stat().st_size / 1_000_000
    gz_size = Path(str(path) + ".gz").stat().st_size / 1_000_000
    print(f"  {name:18s} {size:8.2f} MB  ({gz_size:.2f} MB gzip)")


print("Writing JSON...")
write_json("issues.json", issues_payload)
write_json("subissues.json", subissues_payload)
write_json("validation.json", validation_payload)
write_json("quality.json", quality_payload)
write_json("meta.json", meta_payload)

print("Done.")
print(f"Snapshot: {snapshot_date.date()}  |  rows: {len(df):,}  |  validation: {validation_payload['passedItems']}/{validation_payload['totalItems']}")
