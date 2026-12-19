import { requestJira, requestConfluence } from '@forge/bridge';

// --- Helpers ---------------------------------------------------------

// Jira descriptions and comments are in Atlassian Document Format (ADF),
// a JSON tree. This walks the tree and collects all plain text.
export function adfToText(node) {
  if (!node) return '';
  if (node.type === 'text') return node.text || '';
  return (node.content || []).map(adfToText).join(' ');
}

export const DECISION_PATTERN =
  /\b(we decided|decided to|agreed|let'?s go with|going with|final decision)\b/i;
const AC_PATTERN =
  /(acceptance criteria|definition of done|\bAC:)/i;
const STALE_DAYS = 90;

// --- Data loading ----------------------------------------------------

async function loadIssue(issueKey) {
  const fields = 'summary,description,assignee,status,issuetype,comment';
  const res = await requestJira(`/rest/api/3/issue/${issueKey}?fields=${fields}`);
  return res.json();
}

// Confluence pages linked to an issue show up as remote links.
async function loadConfluenceLinks(issueKey) {
  const res = await requestJira(`/rest/api/3/issue/${issueKey}/remotelink`);
  const links = await res.json();
  return (Array.isArray(links) ? links : []).filter(
    (l) => l.object && /\/wiki\//.test(l.object.url || '')
  );
}

// Returns how many days since a linked Confluence page was last edited.
async function pageAgeDays(url) {
  const match = (url || '').match(/\/pages\/(\d+)/);
  if (!match) return null;
  try {
    const res = await requestConfluence(`/wiki/api/v2/pages/${match[1]}`);
    const page = await res.json();
    const edited = new Date(page.version?.createdAt);
    return Math.floor((Date.now() - edited.getTime()) / 86400000);
  } catch (e) {
    return null; // Page not readable: skip this signal rather than fail.
  }
}

// --- Scoring ---------------------------------------------------------

// Each signal adds "debt points". The total is capped at 100.
export async function scoreIssue(issueKey) {
  const issue = await loadIssue(issueKey);
  const f = issue.fields;
  const signals = [];
  const add = (id, label, points, fix) => signals.push({ id, label, points, fix });

  const description = adfToText(f.description).trim();
  const comments = (f.comment?.comments || []).map((c) => adfToText(c.body));
  const docLinks = await loadConfluenceLinks(issueKey);
  const isDone = f.status?.statusCategory?.key === 'done';

  // 1. Missing or thin description
  if (!description) {
    add('no-description', 'No description', 25, 'Add a description of the problem and goal.');
  } else if (description.length < 80) {
    add('thin-description', 'Very short description', 15, 'Expand the description with context.');
  }

  // 2. No acceptance criteria
  if (description && !AC_PATTERN.test(description)) {
    add('no-ac', 'No acceptance criteria', 10, 'Add acceptance criteria.');
  }

  // 3. No linked Confluence doc
  if (docLinks.length === 0) {
    add('no-doc', 'No linked Confluence page', 25, 'Link the relevant spec or decision page.');
  } else {
    // 4. Linked doc is stale
    const ages = await Promise.all(docLinks.map((l) => pageAgeDays(l.object.url)));
    const known = ages.filter((a) => a !== null);
    if (known.length && Math.min(...known) > STALE_DAYS) {
      add('stale-doc', `Linked page not updated in ${Math.min(...known)} days`, 15,
        'Review and refresh the linked page.');
    }
  }

  // 5. Decision made in comments but never documented
  const decisionInComments = comments.some((c) => DECISION_PATTERN.test(c));
  if (decisionInComments && docLinks.length === 0) {
    add('undocumented-decision', 'Decision made in comments, not documented', 20,
      'Create a decision record from the comment thread.');
  }

  // 6. No owner
  if (!f.assignee && !isDone) {
    add('no-assignee', 'No assignee', 10, 'Assign an owner.');
  }

  const score = Math.min(100, signals.reduce((sum, s) => sum + s.points, 0));
  return { key: issueKey, summary: f.summary, score, signals };
}   