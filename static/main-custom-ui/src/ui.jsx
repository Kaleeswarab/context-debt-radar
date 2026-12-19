import React from 'react';

export const FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

export const EXPLAINER =
  'Context debt is the missing documentation, owners and recorded decisions ' +
  'that slow a team down. Lower is better.';

// Turns a 0-100 score into a level with Atlassian-style colours.
export function levelFor(score) {
  if (score >= 60) return { label: 'High', bg: '#FFECEB', fg: '#AE2E24', accent: '#C9372C' };
  if (score >= 30) return { label: 'Medium', bg: '#FFF7D6', fg: '#7F5F01', accent: '#B38600' };
  return { label: 'Low', bg: '#DCFFF1', fg: '#216E4E', accent: '#1F845A' };
}

// A small coloured badge, like Jira's own status lozenges.
export function Lozenge({ score }) {
  const l = levelFor(score);
  return (
    <span style={{
      background: l.bg, color: l.fg, fontSize: 11, fontWeight: 700,
      padding: '2px 6px', borderRadius: 3, textTransform: 'uppercase',
      letterSpacing: 0.3,
    }}>
      {l.label}
    </span>
  );
}

// Shared button styles.
export const primaryButton = {
  background: '#0C66E4', color: '#fff', border: 'none', borderRadius: 3,
  padding: '6px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
};
export const secondaryButton = {
  background: '#F1F2F4', color: '#172B4D', border: 'none', borderRadius: 3,
  padding: '6px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
};