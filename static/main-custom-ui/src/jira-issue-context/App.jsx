import React, { useEffect, useState } from 'react';
import { view,router } from '@forge/bridge';
import { scoreIssue } from '../scoring';
import { createDecisionRecord } from '../decision';
import { FONT, EXPLAINER, levelFor, Lozenge, primaryButton } from '../ui';

export default function App() {
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);        // fatal: could not score
  const [actionError, setActionError] = useState(null); // button failed
  const [creating, setCreating] = useState(false);
  const [createdUrl, setCreatedUrl] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        // Ask Forge which issue this panel is open on.
        const context = await view.getContext();
        setResult(await scoreIssue(context.extension.issue.key));
      } catch (e) {
        console.error(e);
        setError(e.message || 'Could not calculate the score');
      }
    }
    load();
  }, []);

  // Creates the Confluence page, links it, then re-scores (debt should drop).
  async function handleCreate() {
    setCreating(true);
    setActionError(null);
    try {
      const url = await createDecisionRecord(result.key, result.summary);
      setCreatedUrl(url);
      //await createDecisionRecord(result.key, result.summary);
      setResult(await scoreIssue(result.key));
    } catch (e) {
      console.error(e);
      setActionError(e.message || 'Could not create the decision record');
    }
    setCreating(false);
  }

  if (error) return <p style={{ fontFamily: FONT }}>Error: {error}</p>;
  if (!result) return <p style={{ fontFamily: FONT }}>Scanning for missing context…</p>;

  const level = levelFor(result.score);
  const fixable = result.signals.some(
    (s) => s.id === 'no-doc' || s.id === 'undocumented-decision'
  );

  return (
    <div style={{ fontFamily: FONT, color: '#172B4D' }}>
      <div style={{ fontSize: 13, color: '#626F86' }}>Context debt</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 36, fontWeight: 700, color: level.accent }}>
          {result.score}
        </span>
        <span style={{ fontSize: 14, color: '#626F86' }}>/ 100</span>
        <Lozenge score={result.score} />
      </div>
      <div style={{ fontSize: 12, color: '#626F86', margin: '4px 0 8px' }}>{EXPLAINER}</div>

      {result.signals.length === 0 ? (
        <p>No missing context found. Nice work.</p>
      ) : (
        <ul style={{ paddingLeft: 18 }}>
          {result.signals.map((s) => (
            <li key={s.id} style={{ marginBottom: 8 }}>
              <strong>{s.label}</strong> (+{s.points})
              <div style={{ fontSize: 12, color: '#626F86' }}>{s.fix}</div>
            </li>
          ))}
        </ul>
      )}

      {actionError && (
        <div style={{ background: '#FFECEB', color: '#AE2E24', padding: 8,
                      borderRadius: 4, margin: '8px 0', fontSize: 13 }}>
          {actionError}
        </div>
      )}

      {createdUrl && (
      <p style={{ fontSize: 13 }}>
          Decision record created.{' '}
          <a href="#" onClick={(e) => { e.preventDefault(); router.open(createdUrl); }}>
            Open it in Confluence
         </a>
      </p>
    )}

      {fixable && (
        <button style={primaryButton} onClick={handleCreate} disabled={creating}>
          {creating ? 'Creating…' : 'Create decision record'}
        </button>
      )}
    </div>
  );
}