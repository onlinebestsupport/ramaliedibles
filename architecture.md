# Oil Ledger architecture

React 19 + Vite + Tailwind v4 frontend, wouter routes, shadcn components, Recharts; Express + tRPC + Zod backend with Drizzle/MySQL. Manus OAuth session cookie webdev_app_session with SameSite=None; Secure. Browser APIs and assets use relative URLs. Managed database is shared by development and production; business transactions require atomic stock and money updates. Permission checks are applied to server procedures as well as navigation.

## Golden Press Ledger

Shop-ledger aesthetic: warm cream paper, deep olive navigation and headings, amber actions. Merriweather headings with Source Sans 3 for compact forms and tables. Clear section rules, numbered ledger lines and tabular currency create hierarchy; cards serve totals, not a generic decorative grid. Mobile uses an accessible navigation drawer and horizontally scrollable tables, with full-width form controls and responsive line cards. Modest hover/focus feedback; no distracting animation. The drop-shaped mark and serif wordmark express careful pressing and accounting. Voice is plain, helpful and specific: “Every litre accounted for”; “Record a purchase bill”. Brand is dependable, grounded and precise.

## Recovery

The prior uncommitted implementation was lost during a sandbox reset in December 2026. Rebuild source from approved requirements while inspecting existing managed tables before any schema change. Do not wipe existing business data to resolve code/schema mismatches. Commit source and tests at delivery to make it recoverable.
