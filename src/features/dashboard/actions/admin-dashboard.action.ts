"use server";

import { responseUtil, type ApiResponse } from "@/core/api/response.util";
import { toFieldErrors } from "@/core/api/zod-error.util";
import { denyAccess, runAction } from "@/features/auth/services/action-support.service";
import { authorizeAdminViewer } from "@/features/auth/services/guard.service";
import { DASHBOARD_MESSAGE } from "@/features/dashboard/constants/dashboard.const";
import { dashboardRangeSchema } from "@/features/dashboard/schemas/dashboard.schema";
import { loadAdminDashboard } from "@/features/dashboard/services/admin-dashboard.service";
import type { AdminDashboardDataDTO } from "@/features/dashboard/types/dashboard.type";

/** Bawaan: seluruh tahun ajaran. `{ from, to }` ("YYYY-MM-DD") mempersempit rentang. */
export async function getAdminDashboardData(
  input?: unknown,
): Promise<ApiResponse<AdminDashboardDataDTO | null>> {
  const actor = await authorizeAdminViewer();
  if (!actor) return denyAccess();

  const parsedRange = dashboardRangeSchema.safeParse(input ?? {});
  if (!parsedRange.success) {
    return responseUtil.validationError(DASHBOARD_MESSAGE.INVALID_INPUT, toFieldErrors(parsedRange.error));
  }

  return runAction(
    "load the admin dashboard",
    actor.userId,
    DASHBOARD_MESSAGE.LOAD_FAILED,
    async (): Promise<ApiResponse<AdminDashboardDataDTO | null>> => {
      const data = await loadAdminDashboard(actor, parsedRange.data);

      return responseUtil.success(
        data.students.length === 0 ? DASHBOARD_MESSAGE.ADMIN_NO_STUDENTS : DASHBOARD_MESSAGE.ADMIN_LOADED,
        data,
      );
    },
  );
}