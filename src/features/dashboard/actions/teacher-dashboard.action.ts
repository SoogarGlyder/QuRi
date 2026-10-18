"use server";

import { responseUtil, type ApiResponse } from "@/core/api/response.util";
import { denyAccess, runAction } from "@/features/auth/services/action-support.service";
import { authorizeTeacher } from "@/features/auth/services/guard.service";
import { DASHBOARD_MESSAGE } from "@/features/dashboard/constants/dashboard.const";
import { loadTeacherDashboard } from "@/features/dashboard/services/teacher-dashboard.service";
import type { TeacherDashboardDataDTO } from "@/features/dashboard/types/dashboard.type";

export type { TeacherDashboardDataDTO };

export async function getTeacherDashboardData(): Promise<ApiResponse<TeacherDashboardDataDTO | null>> {
  const teacher = await authorizeTeacher();
  if (!teacher) return denyAccess();

  return runAction(
    "load the teacher dashboard",
    teacher.userId,
    DASHBOARD_MESSAGE.LOAD_FAILED,
    async (): Promise<ApiResponse<TeacherDashboardDataDTO | null>> =>
      responseUtil.success(DASHBOARD_MESSAGE.TEACHER_LOADED, await loadTeacherDashboard(teacher)),
  );
}