# Design

<!-- impeccable:design-schema 1 -->

Incumbent visual system for LivGastro Diabetes Care web app. Brand authority also lives in `docs/design.md` and `docs/brand/` (scraped from the clinic marketing site). Prefer those assets over inventing a new look.

## Intent

Operate mode for admin/patient booking tools; Persuade lightly on public marketing pages. Clinical trust, Lucknow clinic identity, navy + teal signature.

## Tokens

| Token | Value | Use |
|-------|-------|-----|
| Navy | `#002C5D` | Headings, admin chrome, strong text (`brand-600`) |
| Teal | `#39CABB` | Primary CTAs, open slots, active nav (`teal-400`) |
| Blue | `#3978BE` | Secondary brand / doctor accent (`brand-500`) |
| Body | `#616161` | Secondary copy |
| Surface | `#FFFFFF` / `#EEF4F8` | Cards / page wash |
| Type | Source Sans 3 | UI + display via `--font-source-sans` |
| Logo | `/brand/livgastro-logo.png` | Header mark; do not recolor |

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
