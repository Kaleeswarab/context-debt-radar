import React, { useCallback, useEffect, useState } from 'react';
import { view, requestJira, router } from '@forge/bridge';
import { scoreIssue } from '../scoring';
import { createDecisionRecord } from '../decision';
import { FONT, EXPLAINER, levelFor, Lozenge, primaryButton, secondaryButton } from '../ui';

const MAX_ISSUES = 20; // keep the demo fast
const BATCH = 5;       // score a few issues at a time

// Load the open (not Done) issues of a project.
async function loadOpenIssues(projectKey) {
  const jql = encodeURIComponent(
    `project = "${projectKey}" AND statusCategory != Done ORDER BY created DESC`
  );
  const res = await requestJira(
    `/rest/api/3/search/jql?jql=${jql}&fields=summary&maxResults=${MAX_ISSUES}`
  );
  const data = await res.json();
  return data.issues || [];
}

const card = {
  border: '1px solid #DCDFE4', borderRadius: 8, padding: 20, marginBottom: 20,
  background: '#fff',
};

export default function App() {
  const [rows, setRows] = useState(null);
  const [progress, setProgress] = useState('Loading…');
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyKey, setBusyKey] = useState(null);   // issue currently being fixed
  const [scanning, setScanning] = useState(false);
  const [scannedAt, setScannedAt] = useState(null);

  // Scans the whole project. Used on first load and by the Rescan button.
  const scan = useCallback(async () => {
    setScanning(true);
    setError(null);
    setActionError(null);
    try {
      const context = await view.getContext();
      const projectKey = context.extension.project.key;
      const issues = await loadOpenIssues(projectKey);

      const results = [];
      for (let i = 0; i < issues.length; i += BATCH) {
        setProgress(`Scanning ${Math.min(i + BATCH, issues.length)} of ${issues.length}…`);
        const batch = await Promise.all(
          issues.slice(i, i + BATCH).map((it) => scoreIssue(it.key))
        );
        results.push(...batch);
      }
      setRows(results);
      setScannedAt(new Date());
    } catch (e) {
      console.error(e);
      setError(e.message || 'Could not scan this project');
    }
    setScanning(false);
  }, []);

  useEffect(() => { scan(); }, [scan]);

  // Creates a decision record for one issue, then re-scores just that issue.
  async function handleCreate(row) {
    setBusyKey(row.key);
    setActionError(null);
    try {
      await createDecisionRecord(row.key, row.summary);
      const updated = await scoreIssue(row.key);
      setRows((prev) => prev.map((r) => (r.key === row.key ? updated : r)));
    } catch (e) {
      console.error(e);
      setActionError(e.message || 'Could not create the decision record');
    }
    setBusyKey(null);
  }

  if (error) {
    return (
      <div style={{ fontFamily: FONT, padding: 24 }}>
        <p>Error: {error}</p>
        <button style={secondaryButton} onClick={scan}>Try again</button>
      </div>
    );
  }
  if (!rows) return <p style={{ fontFamily: FONT, padding: 24 }}>{progress}</p>;

  const average = rows.length
    ? Math.round(rows.reduce((s, r) => s + r.score, 0) / rows.length)
    : 0;
  const level = levelFor(average);
  const worst = [...rows].sort((a, b) => b.score - a.score).slice(0, 10);

  // Count how often each kind of missing context appears.
  const counts = {};
  rows.forEach((r) => r.signals.forEach((s) => {
    counts[s.label] = (counts[s.label] || 0) + 1;
  }));
  const breakdown = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const maxCount = breakdown.length ? breakdown[0][1] : 1;

  return (
    <div style={{ fontFamily: FONT, padding: 24, maxWidth: 960, color: '#172B4D' }}>
      {/* Header with the Rescan button */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Context Debt Radar</h2>
        <button style={primaryButton} onClick={scan} disabled={scanning}>
          {scanning ? progress : 'Rescan'}
        </button>
      </div>
      <p style={{ color: '#626F86', margin: '8px 0 20px' }}>{EXPLAINER}</p>

      {actionError && (
        <div style={{ background: '#FFECEB', color: '#AE2E24', padding: 10,
                      borderRadius: 4, marginBottom: 16 }}>
          {actionError}
        </div>
      )}

      {rows.length === 0 ? (
        <div style={card}>No open issues to scan.</div>
      ) : (
        <>
          {/* Project score */}
          <div style={card}>
            <div style={{ fontSize: 13, color: '#626F86' }}>Project context debt</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
              <span style={{ fontSize: 56, fontWeight: 700, color: level.accent }}>
                {average}
              </span>
              <span style={{ color: '#626F86' }}>/ 100</span>
              <Lozenge score={average} />
            </div>
            <div style={{ fontSize: 12, color: '#626F86' }}>
              {rows.length} open issues scanned
              {scannedAt ? ` · last scanned ${scannedAt.toLocaleTimeString()}` : ''}
            </div>
          </div>

          {/* What's missing most */}
          <div style={card}>
            <h3 style={{ marginTop: 0 }}>What's missing most</h3>
            {breakdown.length === 0 && <p>Nothing missing. Nice work.</p>}
            {breakdown.map(([label, n]) => (
              <div key={label} style={{ margin: '10px 0' }}>
                <div style={{ fontSize: 13, marginBottom: 3 }}>{label} ({n})</div>
                <div style={{ background: '#DCDFE4', height: 8, borderRadius: 4 }}>
                  <div style={{ width: `${(n / maxCount) * 100}%`, height: 8,
                                borderRadius: 4, background: '#0C66E4' }} />
                </div>
              </div>
            ))}
          </div>

          {/* Worst issues, with the fix button */}
          <div style={card}>
            <h3 style={{ marginTop: 0 }}>Highest-debt issues</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ textAlign: 'left', color: '#626F86', fontSize: 12,
                             borderBottom: '2px solid #DCDFE4' }}>
                  <th style={{ padding: 8 }}>Issue</th>
                  <th style={{ padding: 8 }}>Summary</th>
                  <th style={{ padding: 8 }}>Debt</th>
                  <th style={{ padding: 8 }}>Top problem</th>
                  <th style={{ padding: 8 }}>Fix</th>
                </tr>
              </thead>
              <tbody>
                {worst.map((r) => {
                  // The fix button only makes sense for missing docs/decisions.
                  const fixable = r.signals.some(
                    (s) => s.id === 'no-doc' || s.id === 'undocumented-decision'
                  );
                  return (
                    <tr key={r.key} style={{ borderBottom: '1px solid #EBECF0' }}>
                      <td style={{ padding: 8 }}>
                        <a href="#" onClick={(e) => {
                          e.preventDefault();
                          router.navigate(`/browse/${r.key}`);
                        }}>{r.key}</a>
                      </td>
                      <td style={{ padding: 8 }}>{r.summary}</td>
                      <td style={{ padding: 8, whiteSpace: 'nowrap' }}>
                        <strong style={{ color: levelFor(r.score).accent }}>{r.score}</strong>{' '}
                        <Lozenge score={r.score} />
                      </td>
                      <td style={{ padding: 8 }}>{r.signals[0] ? r.signals[0].label : '-'}</td>
                      <td style={{ padding: 8 }}>
                        {fixable ? (
                          <button style={secondaryButton}
                                  disabled={busyKey !== null}
                                  onClick={() => handleCreate(r)}>
                            {busyKey === r.key ? 'Creating…' : 'Create decision record'}
                          </button>
                        ) : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}