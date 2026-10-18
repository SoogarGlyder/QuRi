"use server";

import { ERROR_CODE, responseUtil, type ApiResponse } from "@/core/api/response.util";
import { createLogger } from "@/core/observability/logger";
import { denyAccess, runAction } from "@/features/auth/services/action-support.service";
import { authorizeAdminViewer } from "@/features/auth/services/guard.service";
import { REPORT_MESSAGE } from "@/features/report/constants/report.const";
import { reportIdSchema, reportPeriodSchema } from "@/features/report/schemas/report.schema";
import { loadStudentReport } from "@/features/report/services/student-report.service";
import { loadTeacherReport } from "@/features/report/services/teacher-report.service";
import type { StudentReportDTO, TeacherReportDTO } from "@/features/report/types/report.type";
import { SYSTEM_MESSAGE } from "@/shared/constants/ui.const";

const logger = createLogger("report.action");

export type { StudentReportDTO, TeacherReportDTO };

export async function getStudentMonthlyReport(
  studentId: string,
  month: number,
  year: number,
): Promise<ApiResponse<StudentReportDTO | null>> {
  const actor = await authorizeAdminViewer();
  if (!actor) return denyAccess();

  const parsedId = reportIdSchema.safeParse(studentId);
  if (!parsedId.success) {
    return responseUtil.error(REPORT_MESSAGE.INVALID_STUDENT_ID, null, ERROR_CODE.VALIDATION_FAILED);
  }
  const parsedPeriod = reportPeriodSchema.safeParse({ month, year });
  if (!parsedPeriod.success) {
    return responseUtil.error(REPORT_MESSAGE.INVALID_PERIOD, null, ERROR_CODE.VALIDATION_FAILED);
  }

  return runAction(
    "load a student report",
    actor.userId,
    REPORT_MESSAGE.STUDENT_FAILED,
    async (): Promise<ApiResponse<StudentReportDTO | null>> => {
      const outcome = await loadStudentReport(actor, { id: parsedId.data, ...parsedPeriod.data });

      if (outcome.status === "not_found") return responseUtil.error(REPORT_MESSAGE.STUDENT_NOT_FOUND);
      if (outcome.status === "denied") {
        logger.warn("Student report denied.", { actorId: actor.userId, studentId: parsedId.data });
        return responseUtil.error(SYSTEM_MESSAGE.ACCESS_DENIED, null, ERROR_CODE.FORBIDDEN);
      }

      return responseUtil.success(REPORT_MESSAGE.STUDENT_LOADED, outcome.report);
    },
  );
}

/** Rekap penggajian: hanya peran Admin. Setiap akses dicatat. */
export async function getTeacherMonthlyReport(
  teacherId: string,
  month: number,
  year: number,
): Promise<ApiResponse<TeacherReportDTO | null>> {
  const actor = await authorizeAdminViewer();
  if (!actor) return denyAccess();

  const parsedId = reportIdSchema.safeParse(teacherId);
  if (!parsedId.success) {
    return responseUtil.error(REPORT_MESSAGE.INVALID_TEACHER_ID, null, ERROR_CODE.VALIDATION_FAILED);
  }
  const parsedPeriod = reportPeriodSchema.safeParse({ month, year });
  if (!parsedPeriod.success) {
    return responseUtil.error(REPORT_MESSAGE.INVALID_PERIOD, null, ERROR_CODE.VALIDATION_FAILED);
  }

  return runAction(
    "load a teacher report",
    actor.userId,
    REPORT_MESSAGE.TEACHER_FAILED,
    async (): Promise<ApiResponse<TeacherReportDTO | null>> => {
      const outcome = await loadTeacherReport(actor, { id: parsedId.data, ...parsedPeriod.data });

      if (outcome.status === "not_found") return responseUtil.error(REPORT_MESSAGE.TEACHER_NOT_FOUND);
      if (outcome.status === "denied") {
        logger.warn("Payroll report denied.", { actorId: actor.userId, teacherId: parsedId.data });
        return responseUtil.error(SYSTEM_MESSAGE.ACCESS_DENIED, null, ERROR_CODE.FORBIDDEN);
      }

      logger.info("Payroll report viewed.", {
        actorId: actor.userId,
        teacherId: parsedId.data,
        month: parsedPeriod.data.month,
        year: parsedPeriod.data.year,
        skippedScheduleCount: outcome.report.skippedSchedules.length,
      });

      return responseUtil.success(REPORT_MESSAGE.TEACHER_LOADED, outcome.report);
    },
  );
}