// app/home-gate.tsx
import { redirect } from "next/navigation";

import StudentApp from "@/components/StudentApp";
import TeacherApp from "@/components/TeacherApp";
import { ROUTE, SESSION_CLEARED_PATH } from "@/core/config/routes.const";
import { authorizeUser } from "@/features/auth/services/guard.service";
import { getSession } from "@/features/auth/services/session.service";
import { toUserLoginDto } from "@/features/dashboard";
import { loadStudentDashboard, loadTeacherDashboard } from "@/features/dashboard/server";
import { findCurrentUserProfile } from "@/features/users";
import { USER_ROLE } from "@/features/users/constants/users.const";

export default async function HomeGate() {
  if (!(await getSession())) redirect(ROUTE.LOGIN);

  // Peran dan status akun dibaca dari database, bukan dari token.
  const viewer = await authorizeUser();
  if (!viewer) redirect(SESSION_CLEARED_PATH);
  if (viewer.role === USER_ROLE.ADMIN.id) redirect(USER_ROLE.ADMIN.home);

  const profile = await findCurrentUserProfile(viewer.userId);
  if (!profile) redirect(SESSION_CLEARED_PATH);
  const user = toUserLoginDto(profile);

  if (viewer.role === USER_ROLE.TEACHER.id) {
    return <TeacherApp teacher={user} {...(await loadTeacherDashboard(viewer))} />;
  }

  const outcome = await loadStudentDashboard(viewer);
  if (outcome.status === "not_found") redirect(SESSION_CLEARED_PATH);

  return <StudentApp student={user} {...outcome.data} />;
}