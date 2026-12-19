# Privacy Policy: Context Debt Radar

_Last updated: December 20, 2026_

Context Debt Radar is an Atlassian Forge app that scores Jira issues for missing
context (missing descriptions, owners, linked documentation and undocumented
decisions).

## What the app accesses
When a user opens the app, it reads, through Atlassian's own APIs and with the
permissions of the signed-in user:

- Jira issue fields: summary, description, status, assignee and comments
- Links on Jira issues, to find linked Confluence pages
- Confluence page metadata (such as last-updated date) for linked pages

## What the app stores
The app stores one thing: a short score history for each project (average score,
number of issues scanned and a timestamp, up to 30 entries). It is saved as a
project property inside the customer's own Jira site. Nothing is copied to the
developer's systems.

## What the app writes
Only when a user clicks "Create decision record", the app creates a Confluence page
and adds a web link to the Jira issue. The page may quote a comment (including the
commenter's name and date) from that issue. It is created inside the customer's own
Confluence site.

## Data sharing
The app runs entirely on the Atlassian Forge platform. It does not send data to any
external server or third-party service, and it does not use analytics or tracking.
The optional Rovo agent answers questions inside Atlassian Rovo using the same
read-only checks; that processing happens within Atlassian's platform.

## Retention and deletion
The developer holds no customer data. The score history remains on the customer's
Jira project until a project administrator deletes it, and decision-record pages
remain in Confluence until deleted by the customer.

## Contact
Questions: https://github.com/Kaleeswarab/context-debt-radar/issues