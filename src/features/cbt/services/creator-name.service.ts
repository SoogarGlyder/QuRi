import { USER_ROLE, type UserRole } from "@/features/users/constants/users.const";

export const ADMIN_CREATOR_NAME = "Admin Quantum";

/** Satu format untuk bank, kuis, dan sinkronisasi nama (agar awalan "Kak" tidak hilang setelah ganti nama). */
export function buildCreatorDisplayName(role: UserRole, name: string): string {
  return role === USER_ROLE.ADMIN.id ? ADMIN_CREATOR_NAME : `Kak ${name.trim()}`;
}