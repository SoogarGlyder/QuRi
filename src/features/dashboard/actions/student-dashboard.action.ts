"use server";

import { responseUtil, type ApiResponse } from "@/core/api/response.util";
import { denyAccess, runAction } from "@/features/auth/services/action-support.service";
import { authorizeStudent } from "@/features/auth/services/guard.service";
import { DASHBOARD_MESSAGE } from "@/features/dashboard/constants/dashboard.const";
import { loadStudentDashboard } from "@/features/dashboard/services/student-dashboard.service";
import type { StudentDashboardDataDTO } from "@/features/dashboard/types/dashboard.type";

export type { StudentDashboardDataDTO };

export async function getStudentDashboardData(): Promise<ApiResponse<StudentDashboardDataDTO | null>> {
  const student = await authorizeStudent();
  if (!student) return denyAccess();

  return runAction(
    "load the student dashboard",
    student.userId,
    DASHBOARD_MESSAGE.LOAD_FAILED,
    async (): Promise<ApiResponse<StudentDashboardDataDTO | null>> => {
      const outcome = await loadStudentDashboard(student);
      if (outcome.status === "not_found") return responseUtil.error(DASHBOARD_MESSAGE.STUDENT_NOT_FOUND);

      return responseUtil.success(DASHBOARD_MESSAGE.STUDENT_LOADED, outcome.data);
    },
  );
}