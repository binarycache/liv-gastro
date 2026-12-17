import { ImageSourcePropType } from "react-native";

const BY_SLUG: Record<string, ImageSourcePropType> = {
  "dr-shivam-bajpai": require("../../assets/doctors/shivam.jpg"),
  "dr-akanksha-gupta-bajpai": require("../../assets/doctors/akanksha.jpg"),
};

export function doctorImageSource(doctor: {
  slug?: string | null;
  name?: string;
}): ImageSourcePropType | null {
  if (doctor.slug && BY_SLUG[doctor.slug]) return BY_SLUG[doctor.slug];
  const name = (doctor.name || "").toLowerCase();
  if (name.includes("shivam")) return BY_SLUG["dr-shivam-bajpai"];
  if (name.includes("akanksha")) return BY_SLUG["dr-akanksha-gupta-bajpai"];
  return null;
}
