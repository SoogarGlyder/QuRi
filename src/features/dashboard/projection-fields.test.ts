import { describe, expect, it, vi } from "vitest";

import {
  CLASS_SESSION_FIELDS,
  SESSION_ROW_FIELDS,
  STAFF_ROW_FIELDS,
} from "@/features/attendance/repositories/activity-report.repository";
import StudySession from "@/features/attendance/study-session.model";
import TeacherAttendance from "@/features/attendance/teacher-attendance.model";
import { SCHEDULE_SUMMARY_FIELDS } from "@/features/schedule/repositories/schedule.repository";
import Schedule from "@/features/schedule/schedule.model";
import {
  DASHBOARD_STUDENT_FIELDS,
  PERSON_LABEL_FIELDS,
  STUDENT_REPORT_FIELDS,
  TEACHER_REPORT_FIELDS,
} from "@/features/users/repositories/user.repository";
import User from "@/features/users/models/user.model";
import { STAFF_ADMIN_FIELDS } from "@/features/attendance/repositories/staff-attendance-admin.repository";

vi.mock("@/core/infrastructure/database/mongodb", () => ({ connectToDatabase: vi.fn() }));

interface SchemaOwner {
  readonly schema: { path(path: string): unknown };
}

const CHECKS: readonly (readonly [string, string, SchemaOwner])[] = [
  ["dashboard students", DASHBOARD_STUDENT_FIELDS, User],
  ["person labels", PERSON_LABEL_FIELDS, User],
  ["student report profile", STUDENT_REPORT_FIELDS, User],
  ["teacher report profile", TEACHER_REPORT_FIELDS, User],
  ["session rows", SESSION_ROW_FIELDS, StudySession],
  ["class session rows", CLASS_SESSION_FIELDS, StudySession],
  ["staff attendance rows", STAFF_ROW_FIELDS, TeacherAttendance],
  ["staff attendance (admin)", STAFF_ADMIN_FIELDS, TeacherAttendance],
  ["schedule summaries", SCHEDULE_SUMMARY_FIELDS, Schedule],
];

describe("repository projections", () => {
  it.each(CHECKS)("%s select only fields that exist in the schema", (_label, fields, model) => {
    const unknownFields = fields.split(" ").filter((field) => field !== "" && model.schema.path(field) === undefined);

    expect(unknownFields).toEqual([]);
  });
});