const fs = require("node:fs");
const path = require("node:path");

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

function buildMarkdown({ marker, title, summary, changedFileRows }) {
  const total = summary.total || {};
  const lines = [
    marker,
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

  return lines.join("\n");
}

module.exports = async function postCoverage({
  github,
  context,
  core,
  title,
  marker,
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

  const body = buildMarkdown({ marker, title, summary, changedFileRows });
  await core.summary.addRaw(`${body}\n`).write();

  if (!pr) return;

  if (pr.head?.repo?.fork) {
    core.info("Skipping PR coverage comment on external fork PR (posted to Job Summary).");
    return;
  }

  try {
    const comments = await github.paginate(github.rest.issues.listComments, {
      owner: context.repo.owner,
      repo: context.repo.repo,
      issue_number: pr.number,
      per_page: 100,
    });

    const existing = comments.find((c) => typeof c.body === "string" && c.body.includes(marker));

    if (existing) {
      await github.rest.issues.updateComment({
        owner: context.repo.owner,
        repo: context.repo.repo,
        comment_id: existing.id,
        body,
      });
    } else {
      await github.rest.issues.createComment({
        owner: context.repo.owner,
        repo: context.repo.repo,
        issue_number: pr.number,
        body,
      });
    }
  } catch (err) {
    core.warning(`Unable to post PR coverage comment: ${err.message}`);
  }
};
