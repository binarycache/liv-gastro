# LivGastro Diabetes Care: business & site context

Source of truth scraped from the live marketing site on **2026-09-28**.
Primary URL: https://www.livgastrodiabetescare.in/

Use this file when building product copy, doctors, diseases, slots, fees, and contact data.
Visual tokens live in [`design.md`](./design.md). Brand files in [`brand/`](./brand/).

---

## 1. Organization

| Field | Value |
|-------|-------|
| Legal / brand name | LivGastro Diabetes Care |
| Tagline (site) | Your Trusted Healthcare Partner / A Center For Advance Diseases |
| Focus | Gastrointestinal, hepatology, diabetes, and general physician care |
| City | Lucknow, Uttar Pradesh, India |
| Clinic address | 5/322, In Front of Kotak Mahindra Bank, Jankipuram Extension, Lucknow-226031 |
| Email | livgastrodiabetescare@gmail.com |
| Phones | +91 8005075789, +91 8447791445 |
| Extra phone (contact page) | +91 7300722110 (shown as 917300722110) |
| Opening hours (header) | Mon–Sat, 08:30 AM – 09:00 PM |
| Schema.org priceRange | 500 (INR, online consult baseline in structured data) |
| Website vendor credit | Digital Navik Pvt Ltd (footer © 2024) |
| Social | Instagram: [@livgastrodiabetescare](https://www.instagram.com/livgastrodiabetescare/) · Facebook: [akshivambajpai](https://www.facebook.com/akshivambajpai) |
| WhatsApp deep links | `https://wa.me/918005075789` and `https://wa.me/918447791445` (prefill: visited website / have a query) |

**Also affiliated hospital (on doctor bios):** Regency Hospital Lucknow (both doctors list hospital OPD windows).

**Legacy / alternate domain (broken DNS as of scrape):** `livgastrodiabetescare.com` is linked from robots/sitemap and some image URLs; prefer `.in`.

---

## 2. Site map (pages scraped)

| Path | Role |
|------|------|
| `/` · `index.php` | Home: hero, intro, both doctors, stats, why-us, testimonials, CTAs |
| `about.php` | About clinic + expertise areas + condition lists |
| `disease.php` | Disease catalog by doctor + online treatment steps |
| `consultation.php` | Consultation schedules (30 min slots) + condition lists |
| `contact.php` | Address, phones, email |
| `dr-shivam-bajpai.php` | Full profile: experience, quals, interests, memberships, reg |
| `dr-akanksha-gupta-bajpai.php` | Full profile: experience, quals, interests, awards, reg |
| `online-form.php` | Online appointment booking form |
| `offline-form.php` | Offline / clinic appointment booking form |
| `best-diabetes-doctor-in-lucknow` | SEO landing (diabetes) |
| `best-gastrologist-in-lucknow` | SEO landing (gastro) |
| `best-liver-specialist-in-lucknow` | SEO landing (liver) |
| `best-physician-in-lucknow` | SEO landing (physician) |

**Nav labels:** Home · About · Disease · Consultation · Department (Gastroenterology, Diabetology, Hepatology, Physician) · Contact · BOOK APPOINTMENT.

**Department dropdown** points at the SEO landings above (robots.txt disallows those four PHP variants; clean URLs still serve HTML).

Raw page dumps: `docs/_scrape/` (HTML + text extracts).

---

## 3. Doctors

### 3.1 Dr. Shivam Bajpai

| Field | Value |
|-------|-------|
| Role | Consultant Hepatologist & Interventional Gastroenterologist |
| Degrees | MBBS, MD, DM (Hepatology) |
| Education | MBBS GSVM Medical College Kanpur (2013); MD LLRM Medical College Meerut (2017); DM Hepatology SCB Medical College Cuttack (2022) |
| Experience | ~6 years; Associate Consultant Gastro Apollo Hospital Bhubaneswar (Sep 2022 – Feb 2024); currently Consultant Gastroenterology, Regency Hospital Lucknow |
| Registration | UPMC-67421 · UP State Medical Council 2024 |
| Memberships | INASL, ISG |
| Clinical interests | UGI endoscopy, colonoscopy, ERCP, EVL, EUS, liver biopsy |
| Accomplishments | Paper presentation APICON-2015; research paper in International Journal of Research in Medical Sciences; assisted in POEM |
| Clinic timing (site) | Mon–Sat **08:30–09:30 AM** and **06:00–09:00 PM** |
| Regency Hospital timing (home copy) | Also lists **10:00 AM – 04:00 PM** at Regency |
| Online consult fee (QR) | **₹600** (`image/shivam_QR.jpeg` / `.webp`) |
| Photo assets | `brand/a.webp`, `brand/a.y.webp`, `brand/shivam-baj.jpg` |

**Conditions treated (site lists):** jaundice / hepatitis A,B,C,E; fatty liver; alcoholic liver disease; liver abscess; ascites; oesophageal varices; pancreatitis; gall stone / CBD stone; IBS, IBD, chronic diarrhea; gastritis; black stools / blood in stool; hematemesis; pain in abdomen; spleen enlargement; constipation; diarrhea; stomach ache; frequent hiccups or vomiting; burning chest / sour belching; vomiting blood; alimentary canal blockage; stomach TB; pus in liver; etc.

### 3.2 Dr. Akanksha Gupta Bajpai

| Field | Value |
|-------|-------|
| Role | Consulting Physician and Diabetologist |
| Degrees | MBBS, DNB, Fellowship in Diabetes (U.K.) |
| Education | MBBS GSVM Medical College Kanpur (2013); DNB Max Super Specialty Hospital Saket (2018); Fellowship in Diabetes Medversity (U.K.) (2022) |
| Experience | ~9 years; SR Max Saket (2018–2019); Apollo Bhubaneswar neurology SR (~3 years); Consultant Medicine Utkal Hospital (2022–2024); currently Regency Hospital Lucknow |
| Registration | DMC-72949 · Delhi Medical College |
| Memberships | American College of Cardiology; Life Member RSSDI |
| Clinical interests | Infectious disease (TB, dengue, malaria, typhoid); asthma/COPD/pneumonia; medical cardio (CHF, MI, pericarditis); neuro (CVA, seizures, Parkinsonism, migraine); rheumatology; anaemia; thyroid; acute poisoning; diabetes |
| Awards / certs | Advanced Clinical Diabetology (Harvard Medical School noted on site); Infection Disease Management 2016; ACP posters; APICON 2019 diabetes in pregnancy; COVID awareness 2020; RSSDI 2023; Type 2 DM API 2024; ECG course; HIV workshop; OESCON 2023; etc. |
| Clinic timing (site) | Mon–Sat **06:00–08:00 PM** |
| Regency Hospital timing (home copy) | Also lists **10:00 AM – 04:00 / 06:00 PM** at Regency |
| Online consult fee (QR) | **₹500** (`image/akanksha_QR.jpeg`; some CDN URLs broken) |
| Photo assets | `brand/dr_akanksha_bajpai.webp`, `brand/akanksha-gupta.jpg` |

**Conditions treated (site lists):** diabetes; blood pressure / cholesterol; thyroid disorder; dengue / typhoid / malaria; tuberculosis (incl. abdomen); asthma / pneumonia / COPD; adult vaccination; fever / cough / cold; anemia; knee / back / joint pain; irregular menstruation / weakness; etc.

---

## 4. Appointment & consultation product rules (from site)

### Modes
- **Online consultation**
- **Offline consultation** (clinic)

### Booking form fields (`online-form.php` / `offline-form.php` / global popup)
Posted to `admin/InsertReq2.php`.

| Field | Notes |
|-------|-------|
| `person_name` | Required |
| `email` | Required |
| `mobile` | Required; online form maxlength 10 |
| `doctor_name` | Dr. Shivam Bajpai \| Dr. akanksha Gupta Bajpai |
| `disease_shivam` / `disease_akanksha` | Doctor-specific disease select |
| `time_slot_shivam` / `time_slot_akanksha` | Doctor-specific slot select |
| `date` | Date input |
| `doctor_consultation` | Online \| Offline |
| `redirect_url` | Returns to form page |

### Slots (site selects)

**Dr. Shivam**
- Morning: 08:30–09:00, 09:00–09:30
- Evening: 06:00–06:30, 06:30–07:00, 07:00–07:30, 07:30–08:00, 08:00–08:30, 08:30–09:00

**Dr. Akanksha**
- Evening only: 06:00–06:30 … 08:30–09:00 (same 30‑min grid as Shivam evening)

Consultation cards advertise **30 MIN** sessions.

### Online payment
- Pay via UPI QR shown in booking modal.
- Akanksha: ₹500 · Shivam: ₹600.

### Online care journey (disease page, Hindi + EN intent)
1. Call 8005075789 / 8447791445 or book slot on website  
2. Receive video & audio consultation  
3. Pay online or cash on delivery  
4. Receive medicines at home address  

### Marketing stats on home
- 60,000+ cured patients  
- Online & at-clinic treatment  
- 47,000+ ratings · 4.6  
- Advanced diagnostic case study / PAN India online + medicine home delivery  

---

## 5. Disease catalog (canonical for app)

### Gastroenterology / hepatology (Dr. Shivam)
1. Jaundice (पीलिया)  
2. Hepatitis A, B, C, E  
3. Fatty liver  
4. Alcoholic liver disease  
5. Liver abscess (लिवर में मवाद)  
6. Ascites (पेट में पानी)  
7. Oesophageal varices (नसें फूलना)  
8. Pancreatitis (पैंक्रियाज में सूजन)  
9. Gall stone, CBD stone (पथरी)  
10. IBS, IBD, chronic diarrhea  
11. Gastritis (गैस और पेट में सूजन)  
12. Black stools / blood in stool  
13. Hematemesis (खून की उल्टी)  
14. Pain in abdomen (पेट दर्द)  
15. Spleen size increase (तिल्ली बढ़ी होना)  
16. Constipation (कब्ज़)  
17. Other  

### Physician / diabetes (Dr. Akanksha)
1. Diabetes (मधुमेह)  
2. Blood pressure / cholesterol  
3. Thyroid disorder  
4. Dengue / typhoid / malaria  
5. Tuberculosis abdomen / TB  
6. Asthma / pneumonia  
7. Adult vaccination  
8. Fever / cough / cold  
9. Anemia  
10. Knee / waist / joint pain  
11. Other  

---

## 6. Home messaging (key copy)

**Hero / trust line:** Your Trusted Healthcare Partner: LivGastro Diabetes Care.

**Welcome blurb:** dedicated to gastrointestinal and diabetes-related comprehensive treatment; individualized care from expert physicians; greatest treatment results.

**Why choose us (themes):**
1. Advanced treatment options and skilled gastroenterologists / diabetes specialists  
2. Comprehensive diabetes management + medication management  
3. Tailored whole-patient care; listen to patients; liver specialists; Lucknow trusted partner  

**CTA buttons (site spelling):** BOOK APPOINMENT · APPOINMENT FORM · LEARN MORE · BOOK NOW.

**Footer CTA:** Experience personalized care and embark on your journey to wellness today.

---

## 7. Testimonials (named on site)

| Name | Theme |
|------|-------|
| Abhay Yaduvanshi | Dr. Shivam; detailed diagnosis; recommends |
| Pooja Tiwari | Professional loyalty; effective treatment |
| Anshika Srivastava | Dr. Akanksha; approachable multi-specialty |
| Seema Varshney | Dr. Akanksha; treated mother successfully |
| Practo User | Dr. Akanksha; comforting, priority care |
| (unnamed) | Dr. Akanksha; treats like family |
| Abhinav Mishra | Dr. Shivam; anxiety/stress/depression since 2018 |
| Ashish Yadav | Dr. Shivam; allergies / sinus; polite listener |

Testimonial photos present for some names (`brand/abhay.webp`, `brand/abhinav.webp`).

---

## 8. Floating / UX chrome

- Sticky phone FAB → `tel:+91…`  
- Sticky WhatsApp FABs for both numbers  
- Global appointment modal on most pages (doctor → disease → slot → online/offline → BOOK NOW)  
- Font Awesome 4 icons; Owl Carousel / Slick for sliders  

---

## 9. Implications for the liv-gastro app

Mirror at minimum:
1. Two doctors with distinct specialties, slots, and online fees (₹500 / ₹600).  
2. Disease lists scoped per doctor (bilingual EN + Hindi labels where site has them).  
3. Online vs offline consultation modes.  
4. Clinic address, phones, email, Mon–Sat hours.  
5. Brand voice: trusted Lucknow GI + diabetes partner; Regency affiliation optional.  
6. Keep medical claims as **clinic-provided marketing**, not invent new clinical claims.

See [`design.md`](./design.md) for colors, logo, and typography to reuse in UI.
