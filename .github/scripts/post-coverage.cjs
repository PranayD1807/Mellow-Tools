const fs = require("node:fs");
const path = require("node:path");

const UNIFIED_MARKER = "<!-- coverage-comment:unified -->";
const LEGACY_MARKERS = [
  "<!-- coverage-comment:backend -->",
  "<!-- coverage-comment:frontend -->",
];
const SECTION_ORDER = ["backend", "frontend"];

function badgeForPct(pct) {
  if (pct >= 80) return "🟢";
  if (pct >= 50) return "🟡";
  return "🔴";
}

function formatMetricRow(label, metric) {
  if (!metric) return `| ${label} | - | - |`;
  const pct = Number(metric.pct ?? 0);
  return `| ${label} | ${metric.covered}/${metric.total} | ${badgeForPct(pct)} ${pct.toFixed(2)}% |`;
}

function normalizeToWorkspaceRel(fileKey, workspaceRoot, workspacePrefix) {
  const normalizedKey = fileKey.replace(/\\/g, "/");
  const normalizedRoot = workspaceRoot.replace(/\\/g, "/").replace(/\/$/, "");
  if (normalizedKey.startsWith(`${normalizedRoot}/`)) {
    return normalizedKey.slice(normalizedRoot.length + 1);
  }
  const idx = normalizedKey.indexOf(`/${workspacePrefix}/`);
  if (idx !== -1) {
    return normalizedKey.slice(idx + 1);
  }
  return normalizedKey.replace(/^\/+/, "");
}

function buildSectionMarkdown({ sectionKey, title, summary, changedFileRows }) {
  const startMarker = `<!-- coverage-section:${sectionKey}:start -->`;
  const endMarker = `<!-- coverage-section:${sectionKey}:end -->`;
  const total = summary.total || {};

  const lines = [
    startMarker,
    `### ${title}`,
    "",
    "| Metric | Covered / Total | Percentage |",
    "| :--- | :---: | :---: |",
    formatMetricRow("Statements", total.statements),
    formatMetricRow("Branches", total.branches),
    formatMetricRow("Functions", total.functions),
    formatMetricRow("Lines", total.lines),
  ];

  if (changedFileRows.length > 0) {
    lines.push(
      "",
      "<details>",
      `<summary>Changed files coverage (${changedFileRows.length})</summary>`,
      "",
      "| File | Stmts | Branches | Funcs | Lines |",
      "| :--- | :---: | :---: | :---: | :---: |",
      ...changedFileRows,
      "",
      "</details>"
    );
  }

  lines.push(endMarker);
  return lines.join("\n");
}

function extractSections(body) {
  const sections = {};
  if (typeof body !== "string") return sections;

  const regex =
    /<!-- coverage-section:([a-z0-9_-]+):start -->[\s\S]*?<!-- coverage-section:\1:end -->/g;
  for (const match of body.matchAll(regex)) {
    sections[match[1]] = match[0];
  }
  return sections;
}

function composeUnifiedBody(sectionsMap) {
  const orderedKeys = [
    ...SECTION_ORDER.filter((k) => sectionsMap[k]),
    ...Object.keys(sectionsMap).filter((k) => !SECTION_ORDER.includes(k)),
  ];

  return [
    UNIFIED_MARKER,
    "## 📊 Code Coverage Summary",
    "",
    orderedKeys.map((k) => sectionsMap[k]).join("\n\n---\n\n"),
  ].join("\n");
}

async function listPrComments(github, context) {
  return github.paginate(github.rest.issues.listComments, {
    owner: context.repo.owner,
    repo: context.repo.repo,
    issue_number: context.payload.pull_request.number,
    per_page: 100,
  });
}

module.exports = async function postCoverage({
  github,
  context,
  core,
  sectionKey,
  title,
  summaryPath,
  workspacePrefix,
}) {
  const workspaceRoot = process.env.GITHUB_WORKSPACE || process.cwd();
  const fullSummaryPath = path.resolve(workspaceRoot, summaryPath);

  if (!fs.existsSync(fullSummaryPath)) {
    core.warning(`Coverage summary not found at ${fullSummaryPath}`);
    return;
  }

  const summary = JSON.parse(fs.readFileSync(fullSummaryPath, "utf8"));
  const pr = context.payload.pull_request;
  const changedFileRows = [];

  if (pr) {
    try {
      const files = await github.paginate(github.rest.pulls.listFiles, {
        owner: context.repo.owner,
        repo: context.repo.repo,
        pull_number: pr.number,
        per_page: 100,
      });
      const changedPaths = new Set(files.map((f) => f.filename));

      for (const [key, metrics] of Object.entries(summary)) {
        if (key === "total") continue;
        const relPath = normalizeToWorkspaceRel(key, workspaceRoot, workspacePrefix);
        if (!changedPaths.has(relPath)) continue;

        changedFileRows.push(
          `| \`${relPath}\` | ${Number(metrics.statements?.pct ?? 0).toFixed(2)}% | ${Number(
            metrics.branches?.pct ?? 0
          ).toFixed(2)}% | ${Number(metrics.functions?.pct ?? 0).toFixed(2)}% | ${Number(
            metrics.lines?.pct ?? 0
          ).toFixed(2)}% |`
        );
      }
    } catch (err) {
      core.warning(`Could not collect changed-file coverage: ${err.message}`);
    }
  }

  const sectionBlock = buildSectionMarkdown({
    sectionKey,
    title,
    summary,
    changedFileRows,
  });

  await core.summary.addRaw(`${sectionBlock}\n`).write();

  if (!pr) return;

  if (pr.head?.repo?.fork) {
    core.info("Skipping PR coverage comment on external fork PR (posted to Job Summary).");
    return;
  }

  try {
    let comments = await listPrComments(github, context);

    // Clean up any legacy per-suite comments if present
    const legacyComments = comments.filter(
      (c) => typeof c.body === "string" && LEGACY_MARKERS.some((m) => c.body.includes(m))
    );
    for (const legacy of legacyComments) {
      try {
        await github.rest.issues.deleteComment({
          owner: context.repo.owner,
          repo: context.repo.repo,
          comment_id: legacy.id,
        });
      } catch (_err) {
        // Best-effort cleanup
      }
    }

    const unifiedComments = comments.filter(
      (c) => typeof c.body === "string" && c.body.includes(UNIFIED_MARKER)
    );

    const sectionsMap = {};
    for (const c of unifiedComments) {
      Object.assign(sectionsMap, extractSections(c.body));
    }
    sectionsMap[sectionKey] = sectionBlock;

    const initialBody = composeUnifiedBody(sectionsMap);

    if (unifiedComments.length > 0) {
      await github.rest.issues.updateComment({
        owner: context.repo.owner,
        repo: context.repo.repo,
        comment_id: unifiedComments[0].id,
        body: initialBody,
      });
    } else {
      await github.rest.issues.createComment({
        owner: context.repo.owner,
        repo: context.repo.repo,
        issue_number: pr.number,
        body: initialBody,
      });
    }

    // Reconcile concurrent updates/creates from parallel CI workflows
    await new Promise((resolve) => setTimeout(resolve, 2500));
    comments = await listPrComments(github, context);
    const latestUnified = comments.filter(
      (c) => typeof c.body === "string" && c.body.includes(UNIFIED_MARKER)
    );

    if (latestUnified.length > 0) {
      const mergedSections = {};
      for (const c of latestUnified) {
        Object.assign(mergedSections, extractSections(c.body));
      }
      mergedSections[sectionKey] = sectionBlock;
      const mergedBody = composeUnifiedBody(mergedSections);

      const primary = latestUnified[0];
      if (primary.body !== mergedBody) {
        await github.rest.issues.updateComment({
          owner: context.repo.owner,
          repo: context.repo.repo,
          comment_id: primary.id,
          body: mergedBody,
        });
      }

      for (const extra of latestUnified.slice(1)) {
        await github.rest.issues.deleteComment({
          owner: context.repo.owner,
          repo: context.repo.repo,
          comment_id: extra.id,
        });
      }
    }
  } catch (err) {
    core.warning(`Unable to post PR coverage comment: ${err.message}`);
  }
};
