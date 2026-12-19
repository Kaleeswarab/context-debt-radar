import { requestJira, requestConfluence } from '@forge/bridge';
import { adfToText, DECISION_PATTERN } from './scoring';

// Escape text so it is safe to put inside Confluence's HTML-like format.
function esc(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Builds the Confluence page body. If a comment on the issue contains a
// decision (matched by the same pattern the scorer uses), it is quoted
// on the page with its author and date, so the record is useful at once.
async function buildDecisionBody(issueKey, summary) {
  const res = await requestJira(
    `/rest/api/3/issue/${issueKey}?fields=description,status,comment`
  );
  const issue = res.ok ? await res.json() : { fields: {} };
  const f = issue.fields || {};

  const decisions = ((f.comment && f.comment.comments) || [])
    .map((c) => ({
      text: adfToText(c.body).trim(),
      author: c.author ? c.author.displayName : 'Unknown',
      date: c.created ? new Date(c.created).toISOString().slice(0, 10) : '',
    }))
    .filter((c) => DECISION_PATTERN.test(c.text));

  const decisionHtml = decisions.length
    ? decisions.map((d) =>
        `<blockquote><p>${esc(d.text)}</p></blockquote>` +
        `<p><em>Recorded by ${esc(d.author)} on ${esc(d.date)} in ${esc(issueKey)}</em></p>`
      ).join('')
    : '<p>What was decided?</p>';

  const description = adfToText(f.description).trim();
  const background = description
    ? `<p>${esc(description.slice(0, 800))}${description.length > 800 ? '…' : ''}</p>`
    : '<p>-</p>';
  const status = f.status ? f.status.name : 'Unknown';

  return `
    <h2>Context</h2>
    <p>Source issue: ${esc(issueKey)} - ${esc(summary)} (status: ${esc(status)})</p>
    <h2>Decision</h2>${decisionHtml}
    <h2>Background</h2>${background}
    <h2>Alternatives considered</h2><p>-</p>
    <h2>Consequences</h2><p>-</p>`;
}

// Creates a Confluence page for an issue and links it back to the issue.
export async function createDecisionRecord(issueKey, summary) {
  // 1. Find a Confluence space to put the page in (first one available).
  // 1. Find a Confluence space to put the page in (first one available).
  const spacesRes = await requestConfluence('/wiki/api/v2/spaces?limit=1');
  if (!spacesRes.ok) {
    throw new Error(
      `Could not read Confluence spaces (HTTP ${spacesRes.status}). ` +
      'Check that Confluence is set up and the app has access.'
    );
  }
  const spaces = await spacesRes.json();
  const space = spaces.results && spaces.results[0];
  if (!space) {
    throw new Error('No Confluence space found. Create a space in Confluence first.');
  } 

  // 2. Create the page with a simple decision-record template.
  const body = await buildDecisionBody(issueKey, summary);

  const pageRes = await requestConfluence('/wiki/api/v2/pages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      spaceId: space.id,
      status: 'current',
      title: `Decision record: ${issueKey} ${summary} (${Date.now()})`,
      body: { representation: 'storage', value: body },
    }),
  });
  if (!pageRes.ok) throw new Error(`Could not create page (${pageRes.status})`);
  const page = await pageRes.json();
  const url = page._links.base + page._links.webui;

  // 3. Link the new page back to the Jira issue as a remote link.
  const linkRes = await requestJira(`/rest/api/3/issue/${issueKey}/remotelink`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      relationship: 'documented by',
      object: { url, title: `Decision record: ${summary}` },
    }),
  });
  if (!linkRes.ok) throw new Error(`Page created but linking failed (${linkRes.status})`);

  return url;
}