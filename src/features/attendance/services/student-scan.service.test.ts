import { beforeEach, describe, expect, it, vi } from "vitest";

import { SESSION_NOTE } from "@/features/attendance/constants/attendance-message.const";
import {
  ATTENDANCE_CONFIG,
  SESSION_STATUS,
  SESSION_TYPE,
} from "@/features/attendance/constants/attendance.const";
import {
  INDEPENDENT_COMPANION,
  type ScanInput,
} from "@/features/attendance/schemas/attendance.schema";
import { processAttendanceScan } from "@/features/attendance/services/student-scan.service";
import type { AuthContext } from "@/features/auth/services/guard.service";
import { GAMIFICATION } from "@/features/gamification/constants/gamification.const";
import { BRANCH_ID } from "@/features/users/constants/branch.const";
import { USER_ROLE } from "@/features/users/constants/users.const";

const mocks = vi.hoisted(() => ({
  closeStaleOngoingSessions: vi.fn(),
  countDistinctConsultationSubjectsOfDay: vi.fn(),
  findClassSession: vi.fn(),
  createClassSession: vi.fn(),
  findOngoingConsultation: vi.fn(),
  createConsultationSession: vi.fn(),
  transitionOngoingSession: vi.fn(),
  sumConsultationExpOfDay: vi.fn(),
  verifyClassQr: vi.fn(),
  verifyAttendanceLocation: vi.fn(),
  awardExperience: vi.fn(),
  recordMissionEvent: vi.fn(),
  findScheduleForAttendance: vi.fn(),
  findStudentProfileById: vi.fn(),
  findActiveTeacherInBranch: vi.fn(),
}));

vi.mock("@/core/observability/logger", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));
vi.mock("@/features/attendance/repositories/study-session.repository", () => ({
  closeStaleOngoingSessions: mocks.closeStaleOngoingSessions,
  countDistinctConsultationSubjectsOfDay: mocks.countDistinctConsultationSubjectsOfDay,
  findClassSession: mocks.findClassSession,
  createClassSession: mocks.createClassSession,
  findOngoingConsultation: mocks.findOngoingConsultation,
  createConsultationSession: mocks.createConsultationSession,
  transitionOngoingSession: mocks.transitionOngoingSession,
  sumConsultationExpOfDay: mocks.sumConsultationExpOfDay,
}));
vi.mock("@/features/attendance/services/qr-token.service", () => ({
  verifyClassQr: mocks.verifyClassQr,
}));
vi.mock("@/features/attendance/services/location-verification.service", () => ({
  verifyAttendanceLocation: mocks.verifyAttendanceLocation,
}));
vi.mock("@/features/gamification", () => ({
  awardExperience: mocks.awardExperience,
  recordMissionEvent: mocks.recordMissionEvent,
}));
vi.mock("@/features/schedule", () => ({
  findScheduleForAttendance: mocks.findScheduleForAttendance,
}));
vi.mock("@/features/users", () => ({
  findStudentProfileById: mocks.findStudentProfileById,
  findActiveTeacherInBranch: mocks.findActiveTeacherInBranch,
}));

const BRANCH = BRANCH_ID.CPT;
const SCHEDULE_ID = "507f1f77bcf86cd799439022";
const COMPANION_ID = "507f1f77bcf86cd799439033";
const TODAY_KEY = "2026-10-05";
const NOW = new Date("2026-10-05T07:35:00.000Z"); // 14:35 WIB, 5 menit setelah kelas mulai
const START_OF_TODAY = new Date("2026-10-04T17:00:00.000Z"); // 00:00 WIB

const STUDENT: AuthContext = {
  userId: "507f1f77bcf86cd799439011",
  role: USER_ROLE.STUDENT.id,
  rank: undefined,
  branchCode: BRANCH,
  assignedClasses: [],
};

const SCHEDULE = {
  id: SCHEDULE_ID,
  branchCode: BRANCH,
  teacherId: "teacher-1",
  date: new Date("2026-10-05T00:00:00.000+07:00"),
  targetClass: "10-1",
  subjectName: "Matematika",
  startTime: "14:30",
  endTime: "16:00",
};

function classInput(overrides: Partial<ScanInput> = {}): ScanInput {
  return {
    qrText: `QR-KLS-${SCHEDULE_ID}.1.signature`,
    selectedSubject: undefined,
    selectedTeacher: undefined,
    location: undefined,
    ...overrides,
  };
}

function consultationInput(overrides: Partial<ScanInput> = {}): ScanInput {
  return classInput({ qrText: "QR-KONSUL", ...overrides });
}

function storedSession(
  overrides: Partial<{ sessionType: string; status: string; startTime: Date }> = {},
) {
  return {
    id: "session-1",
    studentId: STUDENT.userId,
    sessionType: SESSION_TYPE.CLASS,
    status: SESSION_STATUS.ONGOING.id,
    startTime: NOW,
    ...overrides,
  };
}

function minutesAfter(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

function missionCall(event: unknown) {
  return { studentId: STUDENT.userId, branchCode: BRANCH, dateKey: TODAY_KEY, event };
}

describe("processAttendanceScan", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.closeStaleOngoingSessions.mockResolvedValue(0);
    mocks.countDistinctConsultationSubjectsOfDay.mockResolvedValue(1);
    mocks.findStudentProfileById.mockResolvedValue({ name: "Budi", studentClass: "10-1" });
    mocks.verifyClassQr.mockReturnValue({ status: "valid", scheduleId: SCHEDULE_ID });
    mocks.verifyAttendanceLocation.mockReturnValue({ ok: true });
    mocks.findClassSession.mockResolvedValue(null);
    mocks.findScheduleForAttendance.mockResolvedValue(SCHEDULE);
    mocks.createClassSession.mockResolvedValue({ status: "created", id: "session-1" });
    mocks.findOngoingConsultation.mockResolvedValue(null);
    mocks.createConsultationSession.mockResolvedValue({ status: "created", id: "session-2" });
    mocks.transitionOngoingSession.mockResolvedValue(true);
    mocks.sumConsultationExpOfDay.mockResolvedValue(0);
    mocks.awardExperience.mockResolvedValue(true);
    mocks.recordMissionEvent.mockResolvedValue(0);
  });

  describe("entry checks", () => {
    it("rejects an unrecognized qr before touching the database", async () => {
      const outcome = await processAttendanceScan(STUDENT, classInput({ qrText: "HELLO" }), NOW);

      expect(outcome).toMatchObject({ status: "rejected", reason: "QR_UNRECOGNIZED" });
      expect(mocks.closeStaleOngoingSessions).not.toHaveBeenCalled();
    });

    it("closes yesterday's forgotten sessions at the start of every scan", async () => {
      await processAttendanceScan(STUDENT, classInput(), NOW);

      expect(mocks.closeStaleOngoingSessions).toHaveBeenCalledWith(
        expect.objectContaining({
          studentId: STUDENT.userId,
          before: START_OF_TODAY,
          branchCodes: [BRANCH, BRANCH_ID.CENTER],
          note: SESSION_NOTE.STALE_AUTO_CLOSED,
        }),
      );
    });

    it("rejects the scan when the student profile is missing", async () => {
      mocks.findStudentProfileById.mockResolvedValue(null);

      const outcome = await processAttendanceScan(STUDENT, classInput(), NOW);

      expect(outcome).toMatchObject({ status: "rejected", reason: "PROFILE_MISSING" });
      expect(mocks.findClassSession).not.toHaveBeenCalled();
    });

    it.each([
      ["forged", "QR_INVALID"],
      ["malformed", "QR_INVALID"],
      ["expired", "QR_EXPIRED"],
    ] as const)("maps a %s class token to %s without creating a session", async (status, reason) => {
      mocks.verifyClassQr.mockReturnValue({ status });

      const outcome = await processAttendanceScan(STUDENT, classInput(), NOW);

      expect(outcome).toMatchObject({ status: "rejected", reason });
      expect(mocks.createClassSession).not.toHaveBeenCalled();
    });
  });

  describe("class check-in", () => {
    it("records the late minutes, the student's branch, and the arrival mission", async () => {
      const outcome = await processAttendanceScan(STUDENT, classInput(), NOW);

      expect(outcome).toEqual({ status: "class_checked_in", lateMinutes: 5 });
      expect(mocks.createClassSession).toHaveBeenCalledWith({
        branchCode: BRANCH,
        studentId: STUDENT.userId,
        studentName: "Budi",
        scheduleId: SCHEDULE_ID,
        subjectName: "Matematika",
        lateMinutes: 5,
        startTime: NOW,
      });
      expect(mocks.recordMissionEvent).toHaveBeenCalledWith(
        missionCall({ kind: "arrived", at: NOW }),
      );
    });

    it("rejects an unknown schedule", async () => {
      mocks.findScheduleForAttendance.mockResolvedValue(null);

      expect(await processAttendanceScan(STUDENT, classInput(), NOW)).toMatchObject({
        status: "rejected",
        reason: "SCHEDULE_NOT_FOUND",
      });
    });

    it.each([
      {
        label: "a schedule of another branch",
        schedule: { branchCode: BRANCH_ID.KBY },
        reason: "BRANCH_MISMATCH",
      },
      {
        label: "a schedule of another day",
        schedule: { date: new Date("2026-10-04T00:00:00.000+07:00") },
        reason: "SCHEDULE_NOT_TODAY",
      },
      {
        label: "a schedule with an invalid start time",
        schedule: { startTime: "8:00" },
        reason: "SCHEDULE_INVALID_TIME",
      },
    ])("rejects $label without creating a session", async ({ schedule, reason }) => {
      mocks.findScheduleForAttendance.mockResolvedValue({ ...SCHEDULE, ...schedule });

      expect(await processAttendanceScan(STUDENT, classInput(), NOW)).toMatchObject({
        status: "rejected",
        reason,
      });
      expect(mocks.createClassSession).not.toHaveBeenCalled();
    });

    it("rejects a schedule meant for another class and names the right one", async () => {
      mocks.findStudentProfileById.mockResolvedValue({ name: "Budi", studentClass: "10-2" });

      expect(await processAttendanceScan(STUDENT, classInput(), NOW)).toEqual({
        status: "rejected",
        reason: "WRONG_CLASS",
        detail: "10-1",
      });
    });

    it.each([
      ["2026-10-05T06:59:59.000Z", "TOO_EARLY", String(ATTENDANCE_CONFIG.WINDOW_SCAN_IN_MINUTES)],
      ["2026-10-05T09:00:01.000Z", "CLASS_ENDED", ""],
    ])("rejects a scan at %s (%s)", async (isoTime, reason, detail) => {
      const outcome = await processAttendanceScan(STUDENT, classInput(), new Date(isoTime));

      expect(outcome).toEqual({ status: "rejected", reason, detail });
      expect(mocks.createClassSession).not.toHaveBeenCalled();
    });

    it("rejects a failed location check without creating a session", async () => {
      mocks.verifyAttendanceLocation.mockReturnValue({
        ok: false,
        reason: "LOCATION_OUTSIDE",
        detail: "230",
      });
      const location = { lat: -6.2, lng: 106.8, accuracyMeters: 20, capturedAtMs: NOW.getTime() };

      const outcome = await processAttendanceScan(STUDENT, classInput({ location }), NOW);

      expect(outcome).toEqual({ status: "rejected", reason: "LOCATION_OUTSIDE", detail: "230" });
      expect(mocks.verifyAttendanceLocation).toHaveBeenCalledWith({
        branchCode: BRANCH,
        location,
        now: NOW,
      });
      expect(mocks.createClassSession).not.toHaveBeenCalled();
    });

    it("treats a duplicate insert (double tap, two devices) as already checked in", async () => {
      mocks.createClassSession.mockResolvedValue({ status: "duplicate" });

      expect(await processAttendanceScan(STUDENT, classInput(), NOW)).toMatchObject({
        status: "rejected",
        reason: "ALREADY_CHECKED_IN",
      });
      expect(mocks.recordMissionEvent).not.toHaveBeenCalled();
    });
  });

  describe("class check-out", () => {
    const CHECKOUT_AT = minutesAfter(NOW, 25);

    beforeEach(() => {
      mocks.findClassSession.mockResolvedValue(storedSession());
    });

    it("completes the session, grants experience once, and records the attendance mission", async () => {
      const outcome = await processAttendanceScan(STUDENT, classInput(), CHECKOUT_AT);

      expect(outcome).toEqual({
        status: "class_checked_out",
        earnedExp: GAMIFICATION.EXP.CLASS_ATTENDANCE,
      });
      expect(mocks.transitionOngoingSession).toHaveBeenCalledWith("session-1", STUDENT.userId, {
        status: SESSION_STATUS.COMPLETED.id,
        endTime: CHECKOUT_AT,
        earnedExp: GAMIFICATION.EXP.CLASS_ATTENDANCE,
      });
      expect(mocks.awardExperience).toHaveBeenCalledTimes(1);
      expect(mocks.awardExperience).toHaveBeenCalledWith({
        userId: STUDENT.userId,
        amount: GAMIFICATION.EXP.CLASS_ATTENDANCE,
        sessionId: "session-1",
      });
      expect(mocks.recordMissionEvent).toHaveBeenCalledWith(
        missionCall({ kind: "class_attended" }),
      );
    });

    it("requires the minimum study time, to the minute", async () => {
      const tooEarly = await processAttendanceScan(
        STUDENT,
        classInput(),
        minutesAfter(NOW, ATTENDANCE_CONFIG.MIN_VALID_STUDY_MINUTES - 1),
      );
      expect(tooEarly).toEqual({
        status: "rejected",
        reason: "TOO_SHORT",
        detail: String(ATTENDANCE_CONFIG.MIN_VALID_STUDY_MINUTES),
      });
      expect(mocks.transitionOngoingSession).not.toHaveBeenCalled();

      const onTime = await processAttendanceScan(
        STUDENT,
        classInput(),
        minutesAfter(NOW, ATTENDANCE_CONFIG.MIN_VALID_STUDY_MINUTES),
      );
      expect(onTime.status).toBe("class_checked_out");
    });

    it("grants no experience when another request already won the transition", async () => {
      mocks.transitionOngoingSession.mockResolvedValue(false);

      const outcome = await processAttendanceScan(STUDENT, classInput(), CHECKOUT_AT);

      expect(outcome).toMatchObject({ status: "rejected", reason: "ALREADY_COMPLETED" });
      expect(mocks.awardExperience).not.toHaveBeenCalled();
      expect(mocks.recordMissionEvent).not.toHaveBeenCalled();
    });

    it("does not touch a session that is already finished", async () => {
      mocks.findClassSession.mockResolvedValue(
        storedSession({ status: SESSION_STATUS.COMPLETED.id }),
      );

      const outcome = await processAttendanceScan(STUDENT, classInput(), CHECKOUT_AT);

      expect(outcome).toMatchObject({ status: "rejected", reason: "ALREADY_COMPLETED" });
      expect(mocks.transitionOngoingSession).not.toHaveBeenCalled();
      expect(mocks.awardExperience).not.toHaveBeenCalled();
    });
  });

  describe("consultation start", () => {
    it("starts an independent consultation without a companion", async () => {
      const outcome = await processAttendanceScan(
        STUDENT,
        consultationInput({
          selectedSubject: "Matematika",
          selectedTeacher: INDEPENDENT_COMPANION,
        }),
        NOW,
      );

      expect(outcome).toEqual({ status: "consultation_started", subjectName: "Matematika" });
      expect(mocks.findActiveTeacherInBranch).not.toHaveBeenCalled();
      expect(mocks.createConsultationSession).toHaveBeenCalledWith({
        branchCode: BRANCH,
        studentId: STUDENT.userId,
        studentName: "Budi",
        subjectName: "Matematika",
        companionTeacherId: null,
        companionTeacherName: null,
        startTime: NOW,
      });
      expect(mocks.recordMissionEvent).toHaveBeenCalledWith(
        missionCall({ kind: "arrived", at: NOW }),
      );
    });

    it("asks for the subject first, then for the companion", async () => {
      expect(await processAttendanceScan(STUDENT, consultationInput(), NOW)).toMatchObject({
        status: "rejected",
        reason: "SUBJECT_REQUIRED",
      });
      expect(
        await processAttendanceScan(
          STUDENT,
          consultationInput({ selectedSubject: "Matematika" }),
          NOW,
        ),
      ).toMatchObject({ status: "rejected", reason: "TEACHER_REQUIRED" });
      expect(mocks.createConsultationSession).not.toHaveBeenCalled();
    });

    it("stores a validated companion from the same branch", async () => {
      mocks.findActiveTeacherInBranch.mockResolvedValue({ id: COMPANION_ID, name: "Bu Sari" });

      await processAttendanceScan(
        STUDENT,
        consultationInput({ selectedSubject: "Matematika", selectedTeacher: COMPANION_ID }),
        NOW,
      );

      expect(mocks.findActiveTeacherInBranch).toHaveBeenCalledWith(COMPANION_ID, BRANCH);
      expect(mocks.createConsultationSession).toHaveBeenCalledWith(
        expect.objectContaining({
          companionTeacherId: COMPANION_ID,
          companionTeacherName: "Bu Sari",
        }),
      );
    });

    it("rejects a companion that is not an active teacher of the branch", async () => {
      mocks.findActiveTeacherInBranch.mockResolvedValue(null);

      const outcome = await processAttendanceScan(
        STUDENT,
        consultationInput({ selectedSubject: "Matematika", selectedTeacher: COMPANION_ID }),
        NOW,
      );

      expect(outcome).toMatchObject({ status: "rejected", reason: "COMPANION_INVALID" });
      expect(mocks.createConsultationSession).not.toHaveBeenCalled();
    });

    it("rejects a second running consultation (unique index race)", async () => {
      mocks.createConsultationSession.mockResolvedValue({ status: "duplicate" });

      const outcome = await processAttendanceScan(
        STUDENT,
        consultationInput({
          selectedSubject: "Matematika",
          selectedTeacher: INDEPENDENT_COMPANION,
        }),
        NOW,
      );

      expect(outcome).toMatchObject({ status: "rejected", reason: "CONSULTATION_ONGOING" });
      expect(mocks.recordMissionEvent).not.toHaveBeenCalled();
    });
  });

  describe("consultation finish", () => {
    beforeEach(() => {
      mocks.findOngoingConsultation.mockResolvedValue(
        storedSession({ sessionType: SESSION_TYPE.CONSULTATION }),
      );
    });

    it("credits the elapsed time and grants the matching experience", async () => {
      mocks.countDistinctConsultationSubjectsOfDay.mockResolvedValue(2);
      const finishedAt = minutesAfter(NOW, 45);

      const outcome = await processAttendanceScan(STUDENT, consultationInput(), finishedAt);

      expect(outcome).toEqual({ status: "consultation_finished", earnedExp: 30, wasExpCapped: false });
      expect(mocks.transitionOngoingSession).toHaveBeenCalledWith(
        "session-1",
        STUDENT.userId,
        expect.objectContaining({
          status: SESSION_STATUS.COMPLETED.id,
          endTime: finishedAt,
          earnedExp: 30,
        }),
      );
      expect(mocks.awardExperience).toHaveBeenCalledWith({
        userId: STUDENT.userId,
        amount: 30,
        sessionId: "session-1",
      });
      expect(mocks.recordMissionEvent).toHaveBeenCalledWith(
        missionCall({
          kind: "consultation_finished",
          durationMinutes: 45,
          endedAt: finishedAt,
          distinctSubjectCount: 2,
        }),
      );
    });

    it("caps an abnormally long session and says so in the notes", async () => {
      const outcome = await processAttendanceScan(STUDENT, consultationInput(), minutesAfter(NOW, 300));

      expect(outcome).toEqual({ status: "consultation_finished", earnedExp: 130, wasExpCapped: false });
      expect(mocks.transitionOngoingSession).toHaveBeenCalledWith(
        "session-1",
        STUDENT.userId,
        expect.objectContaining({
          endTime: minutesAfter(NOW, ATTENDANCE_CONFIG.MAX_CONSULTATION_MINUTES),
          earnedExp: 130,
          notes: SESSION_NOTE.DURATION_CAPPED(ATTENDANCE_CONFIG.MAX_CONSULTATION_MINUTES),
        }),
      );
    });

    it("limits the grant to what is left of the daily experience cap", async () => {
      mocks.sumConsultationExpOfDay.mockResolvedValue(180);

      const outcome = await processAttendanceScan(STUDENT, consultationInput(), minutesAfter(NOW, 90));

      expect(outcome).toEqual({ status: "consultation_finished", earnedExp: 20, wasExpCapped: true });
      expect(mocks.transitionOngoingSession).toHaveBeenCalledWith(
        "session-1",
        STUDENT.userId,
        expect.objectContaining({ earnedExp: 20, notes: SESSION_NOTE.DAILY_EXP_CAP_REACHED }),
      );
      expect(mocks.awardExperience).toHaveBeenCalledWith(expect.objectContaining({ amount: 20 }));
    });

    it("keeps a too-short consultation as an absence with a reason, instead of deleting it", async () => {
      const cancelledAt = minutesAfter(NOW, ATTENDANCE_CONFIG.MIN_VALID_CONSULTATION - 1);

      const outcome = await processAttendanceScan(STUDENT, consultationInput(), cancelledAt);

      expect(outcome).toEqual({
        status: "consultation_cancelled",
        minimumMinutes: ATTENDANCE_CONFIG.MIN_VALID_CONSULTATION,
      });
      expect(mocks.transitionOngoingSession).toHaveBeenCalledWith("session-1", STUDENT.userId, {
        status: SESSION_STATUS.ABSENT.id,
        endTime: cancelledAt,
        earnedExp: 0,
        notes: SESSION_NOTE.CONSULTATION_TOO_SHORT(ATTENDANCE_CONFIG.MIN_VALID_CONSULTATION),
      });
      expect(mocks.sumConsultationExpOfDay).not.toHaveBeenCalled();
      expect(mocks.awardExperience).not.toHaveBeenCalled();
    });

    it("grants nothing when another request already closed the session", async () => {
      mocks.transitionOngoingSession.mockResolvedValue(false);

      const outcome = await processAttendanceScan(STUDENT, consultationInput(), minutesAfter(NOW, 45));

      expect(outcome).toMatchObject({ status: "rejected", reason: "ALREADY_COMPLETED" });
      expect(mocks.awardExperience).not.toHaveBeenCalled();
      expect(mocks.recordMissionEvent).not.toHaveBeenCalled();
    });
  });
});