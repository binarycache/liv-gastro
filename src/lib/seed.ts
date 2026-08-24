import type {
  Doctor,
  ScheduleSlot,
  Appointment,
  Subscription,
  Plan,
} from "./types";

const PLANS: Plan[] = [
  {
    id: "health-checkup",
    name: "Yearly Health Checkup",
    description:
      "Comprehensive annual health screening with lab tests and specialist consultations.",
    price: 299,
    durationMonths: 12,
    features: [
      "Full body health screening",
      "Blood panel & lab tests (40+ parameters)",
      "ECG & blood pressure monitoring",
      "2 specialist consultations",
      "Personalized health report",
      "Priority appointment booking",
    ],
    highlights: ["Annual", "Most Popular"],
  },
  {
    id: "vaccination",
    name: "Yearly Vaccination Plan",
    description:
      "Stay protected all year with scheduled vaccinations for the whole family.",
    price: 149,
    durationMonths: 12,
    features: [
      "Seasonal flu vaccination",
      "Travel & booster vaccinations",
      "Vaccination reminders & tracking",
      "Family coverage (up to 4 members)",
      "Digital vaccination certificate",
      "Home vaccination on request",
    ],
    highlights: ["Annual", "Family Plan"],
  },
];

const DOCTORS: Doctor[] = [
  {
    id: "doc-1",
    name: "Dr. Sarah Mitchell",
    specialty: "General Physician",
    bio: "Family medicine specialist focused on preventive care and chronic disease management.",
    experienceYears: 12,
    qualifications: "MBBS, MD - Family Medicine",
    fee: 60,
    imageColor: "#338cff",
  },
  {
    id: "doc-2",
    name: "Dr. James Carter",
    specialty: "Cardiologist",
    bio: "Interventional cardiologist with expertise in heart disease prevention and treatment.",
    experienceYears: 18,
    qualifications: "MBBS, MD, DM - Cardiology",
    fee: 120,
    imageColor: "#11a887",
  },
  {
    id: "doc-3",
    name: "Dr. Emily Rodriguez",
    specialty: "Pediatrician",
    bio: "Pediatrician dedicated to child health, growth monitoring, and immunization.",
    experienceYears: 9,
    qualifications: "MBBS, MD - Pediatrics",
    fee: 70,
    imageColor: "#f59e0b",
  },
  {
    id: "doc-4",
    name: "Dr. Michael Chen",
    specialty: "Dermatologist",
    bio: "Dermatologist treating skin, hair, and nail conditions with modern therapies.",
    experienceYears: 11,
    qualifications: "MBBS, MD - Dermatology",
    fee: 85,
    imageColor: "#8b5cf6",
  },
  {
    id: "doc-5",
    name: "Dr. Anita Patel",
    specialty: "Gastroenterologist",
    bio: "Gastroenterologist specializing in digestive health and endoscopic procedures.",
    experienceYears: 15,
    qualifications: "MBBS, MD, DM - Gastroenterology",
    fee: 110,
    imageColor: "#ef4444",
  },
  {
    id: "doc-6",
    name: "Dr. Robert Kim",
    specialty: "Orthopedic",
    bio: "Orthopedic surgeon treating bone, joint, and sports injuries.",
    experienceYears: 14,
    qualifications: "MBBS, MS - Orthopedics",
    fee: 95,
    imageColor: "#0ea5e9",
  },
];

function nextDates(count: number): string[] {
  const dates: string[] = [];
  const today = new Date();
  for (let i = 1; i <= count; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

function buildSeedSlots(): ScheduleSlot[] {
  const slots: ScheduleSlot[] = [];
  const times = ["09:00", "10:30", "12:00", "14:00", "15:30", "17:00"];
  const dates = nextDates(5);
  DOCTORS.forEach((doc) => {
    dates.forEach((date) => {
      times.forEach((time) => {
        slots.push({
          id: `slot-${doc.id}-${date}-${time}`.replace(/[: ]/g, ""),
          doctorId: doc.id,
          date,
          time,
          booked: false,
        });
      });
    });
  });
  return slots;
}

const APPOINTMENTS: Appointment[] = [
  {
    id: "appt-1",
    doctorId: "doc-1",
    slotId: "",
    patientName: "John Smith",
    patientEmail: "john@example.com",
    patientPhone: "+1 555 0100",
    reason: "Annual health checkup",
    status: "confirmed",
    createdAt: new Date().toISOString(),
  },
];

const SUBSCRIPTIONS: Subscription[] = [
  {
    id: "sub-1",
    planId: "health-checkup",
    planName: "Yearly Health Checkup",
    patientName: "John Smith",
    patientEmail: "john@example.com",
    patientPhone: "+1 555 0100",
    price: 299,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(
      new Date().setFullYear(new Date().getFullYear() + 1)
    )
      .toISOString()
      .slice(0, 10),
    status: "active",
    createdAt: new Date().toISOString(),
  },
];

export function seed() {
  return {
    plans: PLANS,
    doctors: DOCTORS,
    slots: buildSeedSlots(),
    appointments: APPOINTMENTS,
    subscriptions: SUBSCRIPTIONS,
  };
}
