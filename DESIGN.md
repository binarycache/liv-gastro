# Design

<!-- impeccable:design-schema 1 -->

Incumbent visual system for LivGastro Diabetes Care web app. Brand authority also lives in `docs/design.md` and `docs/brand/` (scraped from the clinic marketing site). Prefer those assets over inventing a new look.

## Intent

Operate mode for admin/patient booking tools; Persuade lightly on public marketing pages. Clinical trust, Lucknow clinic identity, navy + teal signature.

## Tokens

| Token | Value | Use |
|-------|-------|-----|
| Navy | `#002C5D` | Headings, admin chrome, strong text (`brand-600`) |
| Teal | `#39CABB` | Primary CTAs, open slots, active nav (`teal-400`). On the website a label on teal is navy `#002C5D` (6.8:1); white on it is only 2.0:1, so never white text on this teal |
| Blue | `#3978BE` | Secondary brand / doctor accent (`brand-500`) |
| Body | `#616161` | Secondary copy |
| Surface | `#FFFFFF` / `#EEF4F8` | Cards / page wash |
| Type | Source Sans 3 | UI + display via `--font-source-sans` |
| Logo | `/brand/livgastro-logo.png` | Header mark; do not recolor |
| Teal dark (mobile) | `#1A7A6F` | Button fills, teal text, links, active tab in the mobile app; 5.2:1 with white (WCAG AA). Light Teal stays for tints and decoration |
| Blue dark (mobile) | `#3168A5` | Online consultation pill text on `#E8F0FB` |
| Placeholder (website) | `#6B7280` | Field placeholders and hints such as "(optional)" (`--lg-placeholder`); 4.8:1 on white |
| States (mobile) | warning `#8A5300` on `#FFF4DB`; danger `#B91C1C`; muted `#475569` on `#EEF2F6`; placeholder `#6B7280`; inactive tab `#616161` | All at least 4.5:1 |

## Patterns

- Admin: white header + teal active nav pill; availability chips teal when open, muted when booked.
- Patient booking: only open slots; fee shown in INR; Razorpay checkout for pay.
- Avoid purple SaaS gradients, Inter-as-default, nested card stacks, gray-on-color text.

## Surfaces

| Surface | Mode | Notes |
|---------|------|-------|
| `/admin/*` | Operate | Staff availability + ops |
| Public doctors / booking | Operate (+ light Persuade) | Reflect live slots |
| Subscriptions | Operate | Kept in v1 alongside booking |
