export type AppRole = "PATIENT" | "ADMIN" | "DOCTOR";

export function isStaff(role?: string | null): boolean {
  return role === "ADMIN" || role === "DOCTOR";
}

export function canManageDoctor(
  role: string | undefined | null,
  userDoctorId: string | undefined | null,
  targetDoctorId: string
): boolean {
  if (role === "ADMIN") return true;
  if (role === "DOCTOR" && userDoctorId && userDoctorId === targetDoctorId) {
    return true;
  }
  return false;
}
