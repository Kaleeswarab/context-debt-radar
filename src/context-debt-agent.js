// Backend actions for the Context Debt Agent (a Rovo agent).
// These run on Forge's servers, so they use @forge/api instead of
// @forge/bridge. They only READ data, as the person chatting with Rovo.
import api, { route } from '@forge/api';

const STALE_DAYS = 90;
const BATCH = 5; // score a few issues at a time

// Keep these in sync with static/main-custom-ui/src/scoring.js
const DECISION_PATTERN =
  /\b(we decided|decided to|agreed|let[’']?s go with|going with|final decision|we('ll| will) (use|go with)|approved|settled on)\b/i;
const AC_PATTERN = /(acceptance criteria|definition of done|\bAC:)/i;

// Only accept well-formed keys, so nothing odd is placed into a query.
const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/;
const PROJECT_KEY = /^[A-Z][A-Z0-9_]+$/;

// --- Helpers ---------------------------------------------------------

// Jira descriptions and comments are ADF (a JSON tree): collect the text.
function adfToText(node) {
  if (!node) return '';
  if (node.type === 'text') return node.text || '';
  return (node.content || []).map(adfToText).join(' ');
}

// Calls Jira as the current user and returns parsed JSON.
async function getJson(request) {
  const res = await api.asUser().requestJira(request);
  if (!res.ok) throw new Error(`Jira request failed (HTTP ${res.status})`);
  return res.json();
}

function levelFor(score) {
  if (score >= 60) return 'High';
  if (score >= 30) return 'Medium';
  return 'Low';
}

// Days since a linked Confluence page was last edited (null if unknown).
async function pageAgeDays(url) {
  const match = (url || '').match(/\/pages\/(\d+)/);
  if (!match) return null;
  try {
    const res = await api
      .asUser()
      .requestConfluence(route`/wiki/api/v2/pages/${match[1]}`);
    if (!res.ok) return null;
    const page = await res.json();
    const edited = new Date(page.version && page.version.createdAt);
    return Math.floor((Date.now() - edited.getTime()) / 86400000);
  } catch (e) {
    return null; // not readable: skip this signal instead of failing
  }
}

// --- Scoring (same rules as the UI) ---------------------------------

async function scoreIssue(issueKey) {
  const issue = await getJson(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,assignee,status,comment`
  );
  const f = issue.fields || {};

  const links = await getJson(route`/rest/api/3/issue/${issueKey}/remotelink`);
  const docLinks = (Array.isArray(links) ? links : []).filter(
    (l) => l.object && /\/wiki\//.test(l.object.url || '')
  );

  const signals = [];
  const add = (id, label, points, fix) => signals.push({ id, label, points, fix });

  const description = adfToText(f.description).trim();
  const comments = ((f.comment && f.comment.comments) || []).map((c) =>
    adfToText(c.body)
  );
  const isDone =
    f.status && f.status.statusCategory && f.status.statusCategory.key === 'done';

  if (!description) {
    add('no-description', 'No description', 25, 'Add a description of the problem and goal.');
  } else if (description.length < 80) {
    add('thin-description', 'Very short description', 15, 'Expand the description with context.');
  }
  if (description && !AC_PATTERN.test(description)) {
    add('no-ac', 'No acceptance criteria', 10, 'Add acceptance criteria.');
  }

  if (docLinks.length === 0) {
    add('no-doc', 'No linked Confluence page', 25, 'Link the relevant spec or decision page.');
  } else {
    const ages = await Promise.all(docLinks.map((l) => pageAgeDays(l.object.url)));
    const known = ages.filter((a) => a !== null);
    if (known.length && Math.min(...known) > STALE_DAYS) {
      add('stale-doc', `Linked page not updated in ${Math.min(...known)} days`, 15,
        'Review and refresh the linked page.');
    }
  }

  if (comments.some((c) => DECISION_PATTERN.test(c)) && docLinks.length === 0) {
    add('undocumented-decision', 'Decision made in comments, not documented', 20,
      'Create a decision record from the comment thread.');
  }
  if (!f.assignee && !isDone) {
    add('no-assignee', 'No assignee', 10, 'Assign an owner.');
  }

  const score = Math.min(100, signals.reduce((sum, s) => sum + s.points, 0));
  return { key: issueKey, summary: f.summary, score, signals };
}

// --- Action 1: one issue --------------------------------------------

export async function getIssueContextDebt(payload) {
  // Rovo passes the action's inputs on the payload.
  const issueKey = String(
    payload.issueKey ||
      (payload.context && payload.context.jira && payload.context.jira.issueKey) ||
      ''
  ).toUpperCase();

  if (!ISSUE_KEY.test(issueKey)) {
    return { error: 'Please provide a valid issue key, for example KAN-5.' };
  }

  try {
    const r = await scoreIssue(issueKey);
    return {
      issue: r.key,
      summary: r.summary,
      contextDebtScore: r.score,
      level: levelFor(r.score),
      problems: r.signals.map((s) => ({
        problem: s.label,
        points: s.points,
        suggestedFix: s.fix,
      })),
    };
  } catch (e) {
    console.error(e);
    return { error: `Could not score ${issueKey}: ${e.message}` };
  }
}

// --- Action 2: a whole project --------------------------------------

export async function getProjectContextDebt(payload) {
  const projectKey = String(
    payload.projectKey ||
      (payload.context && payload.context.jira && payload.context.jira.projectKey) ||
      ''
  ).toUpperCase();

  if (!PROJECT_KEY.test(projectKey)) {
    return { error: 'Please provide a valid project key, for example KAN.' };
  }

  try {
    const jql = `project = "${projectKey}" AND statusCategory != Done ORDER BY created DESC`;
    const data = await getJson(
      route`/rest/api/3/search/jql?jql=${jql}&fields=summary&maxResults=20`
    );
    const issues = data.issues || [];
    if (issues.length === 0) {
      return { project: projectKey, message: 'No open issues found in this project.' };
    }

    const scored = [];
    for (let i = 0; i < issues.length; i += BATCH) {
      const batch = await Promise.all(
        issues.slice(i, i + BATCH).map((it) => scoreIssue(it.key))
      );
      scored.push(...batch);
    }

    const average = Math.round(
      scored.reduce((s, r) => s + r.score, 0) / scored.length
    );
    const countWith = (id) =>
      scored.filter((r) => r.signals.some((s) => s.id === id)).length;

    // How often each kind of problem appears.
    const tally = {};
    scored.forEach((r) =>
      r.signals.forEach((s) => {
        tally[s.label] = (tally[s.label] || 0) + 1;
      })
    );

    const worst = [...scored].sort((a, b) => b.score - a.score).slice(0, 5);

    return {
      project: projectKey,
      issuesScanned: scored.length,
      averageContextDebt: average,
      level: levelFor(average),
      decisionsBuriedInComments: countWith('undocumented-decision'),
      issuesWithNoLinkedDoc: countWith('no-doc'),
      issuesWithNoOwner: countWith('no-assignee'),
      highDebtIssues: scored.filter((r) => r.score >= 60).length,
      mostCommonProblems: Object.entries(tally)
        .sort((a, b) => b[1] - a[1])
        .map(([problem, issuesAffected]) => ({ problem, issuesAffected })),
      worstIssues: worst.map((r) => ({
        issue: r.key,
        summary: r.summary,
        contextDebtScore: r.score,
        level: levelFor(r.score),
        problems: r.signals.map((s) => s.label),
        topFix: r.signals[0] ? r.signals[0].fix : 'Nothing missing',
      })),
    };
  } catch (e) {
    console.error(e);
    return { error: `Could not scan project ${projectKey}: ${e.message}` };
  }
}