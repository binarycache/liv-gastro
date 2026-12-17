/** Clinic site portraits mapped by doctor slug. */
const BY_SLUG: Record<string, { src: string; alt: string }> = {
  "dr-shivam-bajpai": {
    // Profile portrait from livgastrodiabetescare.in/dr-shivam-bajpai.php
    src: "/brand/doctors/shivam.jpg",
    alt: "Dr. Shivam Bajpai",
  },
  "dr-akanksha-gupta-bajpai": {
    src: "/brand/doctors/akanksha.jpg",
    alt: "Dr. Akanksha Gupta Bajpai",
  },
};

export function doctorPortrait(slug?: string | null) {
  if (!slug) return null;
  return BY_SLUG[slug] ?? null;
}
