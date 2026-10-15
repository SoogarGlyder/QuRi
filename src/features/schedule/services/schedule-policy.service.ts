import {
  canEditAdminData,
  canViewAdminArea,
  isSuperAdmin,
} from "@/features/auth/services/access-policy.service";
import {
  TEACHER_RANK,
  USER_ROLE,
  type TeacherRank,
  type UserRole,
} from "@/features/users/constants/users.const";

/**
 * Aturan akses jadwal dan jurnal (satu sumber untuk pembacaan DAN penulisan):
 *
 * | Peran                          | Kelola jadwal | Baca jurnal                     | Tulis jurnal          |
 * |--------------------------------|---------------|---------------------------------|-----------------------|
 * | Super admin                    | semua cabang  | semua                           | semua                 |
 * | Admin                          | cabangnya     | cabangnya                       | cabangnya             |
 * | Pengajar Academic Staff        | cabangnya     | cabangnya                       | cabangnya             |
 * | Pengajar Homeroom (Kakak Asuh) | tidak         | miliknya + kelas binaan         | miliknya              |
 * | Pengajar lain                  | tidak         | miliknya                        | miliknya              |
 *
 * Homeroom yang punya kelas binaan hanya melihat kelas binaannya; tanpa kelas binaan melihat semua.
 */
export interface ScheduleActor {
  readonly userId: string;
  readonly role: UserRole;
  readonly rank: TeacherRank | undefined;
  readonly branchCode: string;
  readonly assignedClasses: readonly string[];
}

export interface ScheduleOwnership {
  readonly branchCode: string;
  readonly teacherId: string;
  readonly targetClass: string;
}

function isBranchAllowed(actor: ScheduleActor, branchCode: string): boolean {
  return isSuperAdmin(actor) || actor.branchCode === branchCode;
}

function isOwner(actor: ScheduleActor, schedule: ScheduleOwnership): boolean {
  return schedule.teacherId === actor.userId;
}

/** `null` berarti semua kelas. */
export function resolveClassScope(actor: ScheduleActor): readonly string[] | null {
  const isHomeroomWithClasses =
    actor.role === USER_ROLE.TEACHER.id &&
    actor.rank === TEACHER_RANK.HOMEROOM &&
    actor.assignedClasses.length > 0;

  return isHomeroomWithClasses ? actor.assignedClasses : null;
}

export function canViewClass(actor: ScheduleActor, targetClass: string): boolean {
  const classScope = resolveClassScope(actor);

  return classScope === null || classScope.includes(targetClass);
}

export function canManageSchedule(actor: ScheduleActor, schedule: ScheduleOwnership): boolean {
  return canEditAdminData(actor) && isBranchAllowed(actor, schedule.branchCode);
}

export function canReadJournal(actor: ScheduleActor, schedule: ScheduleOwnership): boolean {
  if (!isBranchAllowed(actor, schedule.branchCode)) return false;

  return (
    isOwner(actor, schedule) ||
    (canViewAdminArea(actor) && canViewClass(actor, schedule.targetClass))
  );
}

export function canWriteJournal(actor: ScheduleActor, schedule: ScheduleOwnership): boolean {
  return (
    isBranchAllowed(actor, schedule.branchCode) &&
    (isOwner(actor, schedule) || canEditAdminData(actor))
  );
}

/** Menit tambahan konsultasi memengaruhi statistik belajar, jadi hanya editor admin yang boleh. */
export function canEditJournalExtras(actor: ScheduleActor): boolean {
  return canEditAdminData(actor);
}