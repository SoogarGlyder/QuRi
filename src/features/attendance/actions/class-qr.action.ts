"use server";

import { responseUtil, type ApiResponse, ERROR_CODE } from "@/core/api/response.util";
import { ATTENDANCE_MESSAGE } from "@/features/attendance/constants/attendance-message.const";
import { objectIdSchema } from "@/features/attendance/schemas/attendance.schema";
import { generateClassQr } from "@/features/attendance/services/qr-token.service";
import {
  canViewAdminArea,
  isSuperAdmin,
} from "@/features/auth/services/access-policy.service";
import { authorizeTeacher } from "@/features/auth/services/guard.service";
import { findScheduleForAttendance } from "@/features/schedule";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";
import { timeUtil } from "@/shared/utils/time.util";
import { denyAttendanceAccess, runAttendanceTask } from "./attendance-action-support";

const MIN_REFRESH_DELAY_MS = 1_000;

export interface ClassQrData {
  readonly qrText: string;
  readonly expiresAt: string;
  /** Layar guru harus memanggil action ini lagi setelah selang waktu ini. */
  readonly refreshAfterMs: number;
}

/** Guru pemilik jadwal (atau admin viewer di cabangnya) menampilkan QR yang berganti tiap menit. */
export async function getClassAttendanceQr(
  scheduleId: string,
): Promise<ApiResponse<ClassQrData | null>> {
  const actor = await authorizeTeacher();
  if (!actor) return denyAttendanceAccess();

  const parsedId = objectIdSchema.safeParse(scheduleId);
  if (!parsedId.success) {
    return responseUtil.error(ATTENDANCE_MESSAGE.INVALID_INPUT, null, ERROR_CODE.VALIDATION_FAILED);
  }

  return runAttendanceTask(
    "issue a class attendance qr",
    actor.userId,
    ATTENDANCE_MESSAGE.QR_FAILED,
    async (): Promise<ApiResponse<ClassQrData | null>> => {
      const now = new Date();
      const schedule = await findScheduleForAttendance(parsedId.data);

      // Jadwal di luar cabang dijawab sama dengan jadwal yang tidak ada.
      if (schedule === null || (!isSuperAdmin(actor) && schedule.branchCode !== actor.branchCode)) {
        return responseUtil.error(ATTENDANCE_MESSAGE.SCHEDULE_NOT_FOUND);
      }
      if (schedule.teacherId !== actor.userId && !canViewAdminArea(actor)) {
        return responseUtil.error(SYSTEM_MESSAGE.ACCESS_DENIED, null, ERROR_CODE.FORBIDDEN);
      }
      if (timeUtil.getJakartaDateString(schedule.date) !== timeUtil.getJakartaDateString(now)) {
        return responseUtil.error(ATTENDANCE_MESSAGE.QR_SCHEDULE_NOT_TODAY);
      }

      const { qrText, expiresAt } = generateClassQr(schedule.id, now);

      return responseUtil.success(ATTENDANCE_MESSAGE.QR_ISSUED, {
        qrText,
        expiresAt: expiresAt.toISOString(),
        refreshAfterMs: Math.max(MIN_REFRESH_DELAY_MS, expiresAt.getTime() - now.getTime()),
      });
    },
  );
}