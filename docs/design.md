# LivGastro Diabetes Care: design system (from live site)

Scraped **2026-09-28** from https://www.livgastrodiabetescare.in/  
CSS primary file: `assets/css/style.css`. Brand files: [`brand/`](./brand/).

This documents **what the current marketing site uses**. Rebuilds can refine taste while keeping brand recognition.

---

## 1. Logo

| Asset | Path |
|-------|------|
| Primary (webp) | [`brand/LIVGASTRO Logo.webp`](./brand/LIVGASTRO%20Logo.webp) |
| Primary (png) | [`brand/LIVGASTRO Logo.png`](./brand/LIVGASTRO%20Logo.png) |
| Live URL | `https://www.livgastrodiabetescare.in/image/LIVGASTRO%20Logo.webp` |
| Intrinsic size | 1569 × 1569 |

**Composition:** circular badge.
- Outer thin blue ring + white name band.
- Wordmark arched on top: **LivGastro Diabetes Care** in bold red sans-serif.
- Bottom: three stars (center large **red**, flanking smaller **light blue**).
- Center disc (light/medium blue): white line-art hand + glucometer, red blood drop, red/white liver/GI organ motif, white EKG pulse, small sparkles.

**Usage:** top-left of every page header; treat as primary brand mark (not a wordmark-only logo).

---

## 2. Color palette

### Core brand (use these first)

| Token | Hex | RGB | Live usage |
|-------|-----|-----|------------|
| `--lg-navy` | `#002C5D` | `rgb(0, 44, 93)` | Headings (h1/h2), dark buttons, strong text |
| `--lg-teal` | `#39CABB` | `rgb(57, 202, 187)` | Primary CTA (“BOOK APPOINTMENT”), accents, icons, hover |
| `--lg-blue` | `#3978BE` | `rgb(57, 120, 190)` | Main nav bar (`.menu-box`), info strips |
| `--lg-white` | `#FFFFFF` | | Page background, nav link contrast |
| `--lg-body` | `#616161` | `rgb(97, 97, 97)` | Body copy |
| `--lg-logo-red` | `#C1282A` ≈ | (logo wordmark / blood / organ) | Logo only; sparse on UI |
| `--lg-logo-sky` | light blue (center disc) | | Logo fill |

### Supporting (from CSS frequency)

| Token | Hex | Notes |
|-------|-----|-------|
| `--lg-cyan` | `#02BFC6` | Secondary teal accent |
| `--lg-orange` | `#D1651A` | Occasional accent |
| `--lg-soft-gray` | `#E5E9EE` / `#F2F4F4` | Section / card washes |
| `--lg-muted` | `#898989` / `#727272` | Secondary labels |
| `--lg-ink` | `#232323` / `#111111` | Near-black text |
| `--lg-whatsapp` | `#25D366` (icon asset) | Floating WhatsApp |
| `--lg-call-fab` | purple phone pill (asset) | Floating call |

### Suggested CSS variables for the app

```css
:root {
  --lg-navy: #002c5d;
  --lg-teal: #39cabb;
  --lg-blue: #3978be;
  --lg-body: #616161;
  --lg-logo-red: #c1282a;
  --lg-surface: #ffffff;
  --lg-surface-muted: #e5e9ee;
  --lg-border: #e6e6e6;
}
```

**Do not** default the product UI to purple gradients or cream/terracotta AI-generic themes. Stay in navy + teal + white with red reserved for the logo.

---

## 3. Typography

### Loaded on site (Google Fonts)
```
Josefin Sans (100–700, italic)
Source Sans Pro (200–900, italic)
```

### Applied in CSS / computed styles
| Role | Family | Notes |
|------|--------|-------|
| Body | **Roboto**, sans-serif | `body` computed 16px / 400 / `#616161` |
| Headings | **Source Sans Pro** | h1 ~40px / 700 / `#002C5D`; h2 ~36px / 700 |
| Also referenced | Inter, Poppins, Kaushan Script | Minor / unused-heavy in CSS |

**App recommendation:** use **Source Sans Pro** (or a close geometric sans) for display headings and a clean sans (Roboto / Source Sans) for UI body. Keep medical tone: clear, high contrast, no decorative script for clinical UI.

---

## 4. Layout & chrome

| Region | Treatment |
|--------|-----------|
| Top utility bar | White; emergency phone, hours, location with teal icons |
| Main nav | Solid `#3978BE` bar; white link text; right teal CTA pill |
| Sticky nav | Darker navy variants / white dropdowns; teal hover |
| Hero | Full-bleed clinical photography (doctor / tech imagery) |
| Sections | Wide white canvas, centered content, generous spacing |
| Cards | Soft borders; circular doctor photos; star/icon bullets |
| Footer | Contact block + useful links + “Latest News” placeholders (dated 21 March 2024) |
| Floating FABs | Bottom-left stack: call + WhatsApp |

Buttons:
- Primary filled teal `#39CABB` (BOOK APPOINTMENT). The marketing site puts white text on it, which is only 2.0:1 and fails WCAG AA. The LivGastro website uses navy `#002C5D` text on teal (6.8:1). The mobile app fills its buttons with dark teal `#1A7A6F` and white text (5.2:1).
- Secondary navy `#002C5D` or outlined navy (APPOINTMENT FORM / LEARN MORE).
- Corners: modest radius (Bootstrap 4 era), not full pills everywhere.

---

## 5. Imagery inventory (saved under `docs/brand/`)

| File | Purpose |
|------|---------|
| `LIVGASTRO Logo.webp` / `.png` | Brand mark |
| `a.webp`, `a.y.webp`, `shivam-baj.jpg` | Dr. Shivam |
| `dr_akanksha_bajpai.webp`, `akanksha-gupta.jpg` | Dr. Akanksha |
| `shivam_QR.webp` | UPI QR ₹600 |
| `phone.webp`, `whatsapp-icon.webp` | FAB icons |
| `icon-step-1.webp` … `icon-step-4.webp` | Online care steps |
| `flat1.webp` … `flat3.webp` | Feature icons |
| `abhay.webp`, `abhinav.webp` | Testimonial faces |
| `Home-1-Recovered-Recovered-Recovered.png` | Hero-related asset (small on disk; hero also CSS bg) |

**Missing / broken CDN at scrape time:** some assets redirected to `livgastrodiabetescare.com` (DNS fail), including `akanksha_QR.webp` and `footer-image.webp`. Prefer hosting QR assets inside the app repo once clinic provides fresh files.

---

## 6. UI patterns to preserve in the product

1. **Navy headings + teal CTAs** as the signature pair.  
2. **Circular doctor portraits** next to credentials.  
3. **Clear slot grids** (30 minutes) rather than dense calendars first.  
4. **Dual fee messaging** for online consult (₹500 / ₹600) near payment.  
5. **Bilingual disease labels** (English + Hindi) where the clinic already uses them.  
6. Logo always readable: do not recolor the mark; place on white or light surfaces.

---

## 7. Tech notes from the marketing site (not requirements)

- Bootstrap 4.6 + jQuery + Font Awesome 4  
- Owl Carousel 2 / Slick  
- PHP forms posting to `admin/InsertReq2.php`  
- MeanMenu for mobile nav  

The Next.js app should **not** copy this stack; only brand and content.
