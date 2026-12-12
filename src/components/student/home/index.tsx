"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import ActiveExamSession from "@/components/student/home/ActiveExamSession";
import CbtExamModal from "@/components/student/home/CbtExamModal";
import DailyMissionArena from "@/components/student/home/DailyMissionArena";
import LeaderboardModal, { type LeaderboardViewItem } from "@/components/student/home/LeaderboardModal";
import MaterialIframeModal from "@/components/student/home/MaterialIframeModal";
import MonthlyMissionArena from "@/components/student/home/MonthlyMissionArena";
import StudentHeader from "@/components/student/home/StudentHeader";
import TodayMaterials from "@/components/student/home/TodayMaterials";
import TodayQuizzes, { type QuizItemDTO } from "@/components/student/home/TodayQuizzes";
import TodaySchedule from "@/components/student/home/TodaySchedule";
import { useTodayQuizzes, type TodayQuiz } from "@/components/student/home/use-today-quizzes";
import type { TabType } from "@/components/student/StudentBottomNav";
import { SCAN_MODE, type ScanMode } from "@/features/attendance/constants/attendance.const";
import { categorizeStudentSchedules } from "@/features/attendance/services/attendance-calculator.service";
import { getQuizQuestions, type QuizQuestionsDTO } from "@/features/cbt/actions/quiz-execution.action";
import { QUIZ_CARD_STATUS } from "@/features/cbt/constants/exam-ui.const";
import { HOME_UI_MESSAGE } from "@/features/dashboard/constants/home-ui-message.const";
import { selectSchedulesOfDay } from "@/features/dashboard/utils/today-schedule.util";
import type { MaterialEntry, MissionEntry, ScheduleEntry, StudySessionEntry, UserLoginDTO } from "@/features/dashboard";
import { claimMissionReward } from "@/features/gamification/actions/student-mission.action";
import { getMonthlyLeaderboard, type LeaderboardEntryDTO } from "@/features/gamification/actions/leaderboard.action";
import { buildTargetProgress, calculateMonthlyStats, MONTHLY_TARGET_LADDER } from "@/features/gamification/utils/student-stats.util";
import { ACADEMIC_PERIOD, IMPORTANT_EVENTS } from "@/features/learning/constants/academic.const";
import { daysUntilEvent, isUtbkCandidate } from "@/features/learning/utils/utbk.util";
import { useTransientMessage } from "@/shared/hooks/use-transient-message";
import { timeUtil } from "@/shared/utils/time.util";

const MESSAGE_VISIBLE_MS = 3_000;

interface StudentHomeTabProps {
  readonly student: UserLoginDTO;
  readonly schedule: readonly ScheduleEntry[];
  readonly history: readonly StudySessionEntry[];
  readonly todayMaterials: readonly MaterialEntry[];
  readonly missions: readonly MissionEntry[];
  readonly generatedAt: string;
  readonly streakDays: number;
  readonly setTab: (tab: TabType) => void;
  readonly setScanMode: (mode: ScanMode) => void;
  readonly resetScanner: () => void;
}

function toLeaderboardItem(entry: LeaderboardEntryDTO): LeaderboardViewItem {
  return {
    id: entry.studentId,
    rank: entry.rank,
    name: entry.name,
    studentClass: entry.studentClass,
    minutes: entry.totalMinutes,
    isCurrentUser: entry.isCurrentUser,
  };
}

export default function StudentHomeTab({
  student, schedule, history, todayMaterials, missions, generatedAt, streakDays, setTab, setScanMode, resetScanner,
}: StudentHomeTabProps) {
  const router = useRouter();
  // Semua perhitungan "hari ini" memakai jam SERVER, bukan jam perangkat.
  const now = new Date(generatedAt);
  const todayKey = timeUtil.getJakartaDateString(now);

  const scheduleById = new Map(schedule.map((entry) => [entry._id, entry] as const));
  const { activeSchedules } = categorizeStudentSchedules(schedule, history, ACADEMIC_PERIOD.START, ACADEMIC_PERIOD.END, now);
  const activeToday = selectSchedulesOfDay(
    activeSchedules.flatMap(({ item }) => scheduleById.get(String(item._id)) ?? []),
    todayKey,
  );
  const allToday = selectSchedulesOfDay(schedule, todayKey);

  const stats = calculateMonthlyStats({ history, schedule, studentClass: student.studentClass, now });
  const utbkDaysLeft = isUtbkCandidate(student.studentClass) ? daysUntilEvent(IMPORTANT_EVENTS.UTBK_DATE, now) : null;

  // --- kuis ---
  const quizState = useTodayQuizzes(allToday.map((entry) => entry._id));
  const subjectBySchedule = new Map(allToday.map((entry) => [entry._id, entry.subjectName] as const));
  const quizItems: readonly QuizItemDTO[] = quizState.quizzes.map((quiz) => ({
    id: quiz.quizId,
    title: quiz.title,
    subjectName: subjectBySchedule.get(quiz.scheduleId) ?? quiz.title,
    durationMinutes: quiz.durationMinutes,
    status: quiz.hasSubmitted ? QUIZ_CARD_STATUS.COMPLETED : QUIZ_CARD_STATUS.AVAILABLE,
    ...(quiz.score !== null && { score: quiz.score }),
    questionCount: quiz.questionCount,
  }));

  const [pendingQuiz, setPendingQuiz] = useState<TodayQuiz | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [activeExam, setActiveExam] = useState<QuizQuestionsDTO | null>(null);

  const handleStartExam = async (): Promise<void> => {
    if (pendingQuiz === null || isStarting) return;

    setIsStarting(true);
    setStartError(null);
    try {
      // Memuat soal MEMULAI waktu ujian di server.
      const response = await getQuizQuestions(pendingQuiz.quizId);

      if (response.ok && response.data) {
        setActiveExam(response.data);
        setPendingQuiz(null);
      } else {
        setStartError(response.message);
      }
    } catch {
      setStartError(HOME_UI_MESSAGE.NETWORK);
    } finally {
      setIsStarting(false);
    }
  };

  const handleCloseExam = (): void => {
    setActiveExam(null);
    quizState.reload();
    router.refresh();
  };

  // --- misi ---
  const claimFeedback = useTransientMessage(MESSAGE_VISIBLE_MS);
  const [claimedCodes, setClaimedCodes] = useState<readonly string[]>([]);
  const [claimingCode, setClaimingCode] = useState<string | null>(null);
  const displayedMissions = missions.map((mission) => (claimedCodes.includes(mission._id) ? { ...mission, isClaimed: true } : mission));

  const handleClaim = async (missionCode: string): Promise<void> => {
    if (claimingCode !== null) return;

    setClaimingCode(missionCode);
    try {
      const response = await claimMissionReward(missionCode);

      claimFeedback.show(response.message, !response.ok);
      if (response.ok) {
        setClaimedCodes((codes) => [...codes, missionCode]);
        router.refresh(); // EXP di header ikut diperbarui
      }
    } catch {
      claimFeedback.show(HOME_UI_MESSAGE.NETWORK, true);
    } finally {
      setClaimingCode(null);
    }
  };

  // --- klasemen dan materi ---
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [leaderboard, setLeaderboard] = useState<readonly LeaderboardViewItem[]>([]);
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [activeMaterial, setActiveMaterial] = useState<{ readonly url: string; readonly title: string } | null>(null);

  const handleOpenLeaderboard = (): void => {
    setIsLeaderboardOpen(true);
    setIsLoadingLeaderboard(true);
    setLeaderboardError(null);

    void getMonthlyLeaderboard(student.studentClass ?? undefined)
      .then((response) => {
        if (response.ok && response.data) setLeaderboard(response.data.map(toLeaderboardItem));
        else setLeaderboardError(response.message);
      })
      .catch(() => setLeaderboardError(HOME_UI_MESSAGE.LEADERBOARD_FAILED))
      .finally(() => setIsLoadingLeaderboard(false));
  };

  const handleGoToScan = (): void => {
    setTab("scan");
    setScanMode(SCAN_MODE.CLASS);
    resetScanner();
  };

  return (
    <div className="flex flex-col gap-6 overflow-y-auto pb-24">
      <StudentHeader student={student} stats={stats} streakDays={streakDays} utbkDaysLeft={utbkDaysLeft} onOpenLeaderboard={handleOpenLeaderboard} />

      <MonthlyMissionArena
        counseling={buildTargetProgress(stats.counselingHours, MONTHLY_TARGET_LADDER.COUNSELING_HOURS)}
        streak={buildTargetProgress(streakDays, MONTHLY_TARGET_LADDER.STREAK_DAYS)}
      />
      <DailyMissionArena
        missions={displayedMissions}
        claimingCode={claimingCode}
        onClaim={(code) => void handleClaim(code)}
        message={claimFeedback.message === "" ? null : { text: claimFeedback.message, isError: claimFeedback.isError }}
      />
      <TodaySchedule schedule={activeToday} onGoToScan={handleGoToScan} />

      {quizItems.length > 0 || quizState.error !== null ? (
        <TodayQuizzes
          quizList={quizItems}
          systemMessage={quizState.error}
          onStartQuiz={(quizId) => {
            setStartError(null);
            setPendingQuiz(quizState.quizzes.find((quiz) => quiz.quizId === quizId) ?? null);
          }}
        />
      ) : null}

      <TodayMaterials materials={todayMaterials} onOpenMaterial={(url, title) => setActiveMaterial({ url, title })} />

      <LeaderboardModal
        isOpen={isLeaderboardOpen}
        onClose={() => setIsLeaderboardOpen(false)}
        entries={leaderboard}
        isLoading={isLoadingLeaderboard}
        error={leaderboardError}
      />

      {activeMaterial !== null ? (
        <MaterialIframeModal isOpen materialUrl={activeMaterial.url} materialTitle={activeMaterial.title} onClose={() => setActiveMaterial(null)} />
      ) : null}

      <CbtExamModal
        isOpen={pendingQuiz !== null}
        onClose={() => setPendingQuiz(null)}
        onStart={() => void handleStartExam()}
        isStarting={isStarting}
        startError={startError}
        examData={
          pendingQuiz === null
            ? null
            : {
                id: pendingQuiz.quizId,
                title: pendingQuiz.title,
                subjectName: subjectBySchedule.get(pendingQuiz.scheduleId) ?? pendingQuiz.title,
                durationMinutes: pendingQuiz.durationMinutes,
                questionCount: pendingQuiz.questionCount,
              }
        }
      />

      {activeExam !== null ? <ActiveExamSession quiz={activeExam} student={student} onClose={handleCloseExam} /> : null}
    </div>
  );
}