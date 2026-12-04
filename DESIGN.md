# Treasury Guard — design system v1
An original risk-intelligence interface, not a copy of any financial platform. This document is a target standard, not a claim that the current UI conforms.

## Visual direction
Calm, analytical, precise; prioritize risk comprehension over spectacle. Dark-first with accessible light mode when implemented. Suggested tokens (validate contrast): canvas #10161B, surface #182128, border #34434C, primary text #F2F5F6, secondary #B4C0C8, accent #79D9CE, healthy #7CD6A1, warning #F4BD69, critical #FF8E8E. Use semantic labels and icons alongside color. Use licensed system sans and tabular numerals; avoid proprietary brand fonts. Spacing 4/8/12/16/24/32/48px; radius 8–12px; minimal elevation.
## Hierarchy
Lead with payroll coverage and alert severity, then holdings, policy thresholds, evidence, and explanations. Show timestamps, units, sources, missing/unpriced values and simulation labels adjacent to numbers. Never imply forecasts, custody, or enforced transfers. Clear distinction between fictional demo and authenticated live mode.
## Components
Reusable metric cards, accessible status badges, tables, scenario selectors, chart legends, alerts, loading/empty/error states, and explicit confirmation for policy changes. Mobile: stack cards, preserve readable labels, provide table scrolling only within the table. Keyboard navigation, visible focus, 4.5:1 normal text contrast target, reduced-motion support.
## Acceptance
Check 320/768/1440px, keyboard flow, contrast, loading and provider failures, stale data, both demo and protected preview. Capture before/after images; preserve existing behavior. No visual redesign without a scoped change and review.
