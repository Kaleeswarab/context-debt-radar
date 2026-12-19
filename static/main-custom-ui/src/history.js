import { requestJira } from '@forge/bridge';

const PROP = 'context-debt-history';
const MAX_POINTS = 30;

// Remembers the last problem so the page can show it (useful for debugging).
let lastError = null;
export function getHistoryError() {
  return lastError;
}

// Reads the saved history for a project (empty list if none yet).
export async function loadHistory(projectKey) {
  try {
    const res = await requestJira(
      `/rest/api/3/project/${projectKey}/properties/${PROP}`
    );
    if (res.status === 404) return []; // no history saved yet: normal
    if (!res.ok) {
      lastError = `Could not read history (HTTP ${res.status})`;
      return [];
    }
    const data = await res.json();
    return (data.value && data.value.points) || [];
  } catch (e) {
    lastError = `Could not read history: ${e.message}`;
    return [];
  }
}

// Adds a point only when the numbers changed. Returns the current history.
export async function recordPoint(projectKey, average, issueCount) {
  const points = await loadHistory(projectKey);
  const last = points[points.length - 1];
  if (last && last.avg === average && last.n === issueCount) return points;

  const next = [
    ...points,
    { t: new Date().toISOString(), avg: average, n: issueCount },
  ].slice(-MAX_POINTS);

  try {
    const res = await requestJira(
      `/rest/api/3/project/${projectKey}/properties/${PROP}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ points: next }),
      }
    );
    if (!res.ok) {
      const text = (await res.text()).slice(0, 200);
      lastError = `Could not save history (HTTP ${res.status}) ${text}`;
      console.error(lastError);
      return points;
    }
    lastError = null;
  } catch (e) {
    lastError = `Could not save history: ${e.message}`;
    return points;
  }
  return next;
}