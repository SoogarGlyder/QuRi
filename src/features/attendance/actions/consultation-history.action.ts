"use server";

import { responseUtil, type ApiResponse } from "@/core/api/response.util";
import { ATTENDANCE_MESSAGE } from "@/features/attendance/constants/attendance-message.const";
import { ATTENDANCE_CONFIG } from "@/features/attendance/constants/attendance.const";
import { buildSessionBranchCodes } from "@/features/attendance/constants/legacy-data.const";
import { findConsultationHistoryPage } from "@/features/attendance/repositories/study-session.repository";
import { consultationHistoryInputSchema } from "@/features/attendance/schemas/attendance.schema";
import { authorizeTeacher } from "@/features/auth/services/guard.service";
import { findStudentSummaries } from "@/features/users";
import type { SessionStatusId } from "@/features/attendance/constants/attendance.const";
import { addDaysToDateKey } from "@/shared/utils/date-key.util";
import { timeUtil } from "@/shared/utils/time.util";
import {
  buildValidationResponse,
  denyAttendanceAccess,
  runAttendanceTask,
} from "./attendance-action-support";

export interface TeacherConsulSessionDTO {
  readonly _id: string;
  readonly status: SessionStatusId;
  readonly startTime: string;
  readonly endTime?: string | null;
  readonly subjectName?: string;
  /** Nama field dipertahankan agar UI tidak berubah; isinya ringkasan siswa, bukan id. */
  readonly studentId?: { readonly name: string; readonly studentClass: string } | null;
}

export interface ConsultationHistoryPage {
  readonly items: readonly TeacherConsulSessionDTO[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalCount: number;
  readonly totalPages: number;
}

/** Riwayat konsul milik guru yang login, dipaginasi dan dibatasi rentang tanggal (default 90 hari). */
export async function getTeacherConsultationHistory(
  input?: unknown,
): Promise<ApiResponse<ConsultationHistoryPage | null>> {
  const teacher = await authorizeTeacher();
  if (!teacher) return denyAttendanceAccess();

  const parsedInput = consultationHistoryInputSchema.safeParse(input ?? {});
  if (!parsedInput.success) return buildValidationResponse(parsedInput.error);

  return runAttendanceTask(
    "load the consultation history",
    teacher.userId,
    ATTENDANCE_MESSAGE.HISTORY_FAILED,
    async (): Promise<ApiResponse<ConsultationHistoryPage | null>> => {
      const page = parsedInput.data.page ?? 1;
      const pageSize =
        parsedInput.data.pageSize ?? ATTENDANCE_CONFIG.CONSULTATION_HISTORY_PAGE_SIZE;
      const toKey = parsedInput.data.to ?? timeUtil.getJakartaDateString();
      const fromKey =
        parsedInput.data.from ??
        addDaysToDateKey(toKey, -(ATTENDANCE_CONFIG.CONSULTATION_HISTORY_DEFAULT_DAYS - 1));

      const { rows, totalCount } = await findConsultationHistoryPage({
        teacherId: teacher.userId,
        branchCodes: buildSessionBranchCodes(teacher.branchCode),
        range: { start: timeUtil.getDayRange(fromKey).start, end: timeUtil.getDayRange(toKey).end },
        skip: (page - 1) * pageSize,
        limit: pageSize,
      });

      const students = await findStudentSummaries(rows.map((row) => row.studentId));

      return responseUtil.success(ATTENDANCE_MESSAGE.HISTORY_LOADED, {
        items: rows.map((row) => {
          const student = students.get(row.studentId);

          return {
            _id: row.id,
            status: row.status,
            startTime: row.startTime.toISOString(),
            endTime: row.endTime?.toISOString() ?? null,
            ...(row.subjectName !== null && { subjectName: row.subjectName }),
            studentId: {
              name: student?.name ?? (row.studentName || ATTENDANCE_MESSAGE.DELETED_STUDENT),
              studentClass: student?.studentClass ?? "-",
            },
          };
        }),
        page,
        pageSize,
        totalCount,
        totalPages: Math.ceil(totalCount / pageSize),
      });
    },
  );
}