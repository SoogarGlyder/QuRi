"use client";

import { CheckCheck, Presentation } from "lucide-react";
import { useEffect, useState } from "react";

import ClassFilter from "@/components/student/class/ClassFilter";
import ClassHistoryList, { type ClassHistoryRow } from "@/components/student/class/ClassHistoryList";
import GalleryModal, { type GalleryDataDTO } from "@/components/student/class/GalleryModal";
import QuizHistoryList, { type QuizHistoryDataDTO } from "@/components/student/class/QuizHistoryList";
import ExamReview from "@/components/student/home/ExamReview";
import PortalHeader from "@/components/ui/PortalHeader";
import SegmentedTabs, { panelId, tabId, type TabDefinition } from "@/components/ui/SegmentedTabs";
import { categorizeStudentSchedules } from "@/features/attendance/services/attendance-calculator.service";
import {
  getQuizExplanation,
  getStudentQuizHistory,
  type QuizExplanationDTO,
} from "@/features/cbt/actions/quiz-execution.action";
import type { ScheduleEntry, StudySessionEntry, UserLoginDTO } from "@/features/dashboard";
import { ACADEMIC_PERIOD } from "@/features/learning/constants/academic.const";
import { DATA_LIMIT } from "@/shared/constants/ui.const";
import { formatFullDate } from "@/shared/utils/display-date.util";
import { paginateData } from "@/shared/utils/format.util";
import { matchesKeywords, parseKeywords } from "@/shared/utils/history-search.util";
import { timeUtil } from "@/shared/utils/time.util";

type ClassTab = "class" | "quiz";

const TABS: readonly TabDefinition<ClassTab>[] = [
  { value: "class", label: "Kelas", icon: <Presentation size={16} aria-hidden="true" /> },
  { value: "quiz", label: "Kuis", icon: <CheckCheck size={16} aria-hidden="true" /> },
];
const TAB_PREFIX = "class-tabs";
const QUIZ_HISTORY_FAILED = "Riwayat kuis gagal dimuat.";
const REVIEW_FAILED = "Pembahasan gagal dimuat";
const NETWORK_ERROR = "Terjadi kesalahan jaringan.";

interface StudentClassTabProps {
  readonly student: UserLoginDTO;
  readonly schedule: readonly ScheduleEntry[];
  readonly history: readonly StudySessionEntry[];
  readonly generatedAt: string;
}

interface ReviewState {
  readonly title: string;
  readonly explanation: QuizExplanationDTO;
}

export default function StudentClassTab({ schedule, history, generatedAt }: StudentClassTabProps) {
  const [activeTab, setActiveTab] = useState<ClassTab>("class");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [gallery, setGallery] = useState<GalleryDataDTO | null>(null);
  const [quizHistory, setQuizHistory] = useState<readonly QuizHistoryDataDTO[]>([]);
  const [quizHistoryError, setQuizHistoryError] = useState<string | null>(null);
  const [review, setReview] = useState<ReviewState | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Riwayat kuis dimuat sekali saat tab ini dibuka.
  useEffect(() => {
    let isCancelled = false;

    void getStudentQuizHistory()
      .then((response) => {
        if (isCancelled) return;

        if (response.ok && response.data) setQuizHistory(response.data);
        else setQuizHistoryError(response.message || QUIZ_HISTORY_FAILED);
      })
      .catch(() => {
        if (!isCancelled) setQuizHistoryError(QUIZ_HISTORY_FAILED);
      });

    return () => {
      isCancelled = true;
    };
  }, []);

  const now = new Date(generatedAt);
  const scheduleById = new Map(schedule.map((entry) => [entry._id, entry] as const));
  const keywords = parseKeywords(query);

  const classRows: readonly ClassHistoryRow[] = categorizeStudentSchedules(schedule, history, ACADEMIC_PERIOD.START, ACADEMIC_PERIOD.END, now)
    .completedSchedules.flatMap(({ item, relatedSession }) => {
      const entry = scheduleById.get(String(item._id));

      return entry === undefined ? [] : [{ item: entry, relatedSession }];
    })
    .filter(({ item }) =>
      matchesKeywords([item.subjectName, item.chapter, item.subChapter, item.teacherName, item.teacherCode, formatFullDate(item.date)], keywords),
    )
    .sort((first, second) => timeUtil.getJakartaDateString(second.item.date).localeCompare(timeUtil.getJakartaDateString(first.item.date)));

  const quizRows = quizHistory.filter((quiz) => matchesKeywords([quiz.subjectName, quiz.chapter, formatFullDate(quiz.date)], keywords));

  const classPage = paginateData(classRows, page, DATA_LIMIT.CLASS_PAGINATION);
  const quizPage = paginateData(quizRows, page, DATA_LIMIT.CLASS_PAGINATION);

  const handleSearchChange = (value: string): void => {
    setQuery(value);
    setPage(1);
  };

  const handleTabChange = (tab: ClassTab): void => {
    setActiveTab(tab);
    setPage(1);
  };

  const handleOpenNotes = (item: ScheduleEntry): void => {
    setGallery({
      subjectName: item.subjectName,
      date: item.date,
      photos: item.boardGallery ?? [],
      chapter: item.chapter ?? undefined,
      subChapter: item.subChapter ?? undefined,
    });
  };

  const handleOpenDiscussion = async (quizId: string): Promise<void> => {
    setReviewError(null);

    try {
      const response = await getQuizExplanation(quizId);

      if (response.ok && response.data) {
        setReview({ title: quizHistory.find((quiz) => quiz.quizId === quizId)?.subjectName ?? "Kuis", explanation: response.data });
      } else {
        setReviewError(`${REVIEW_FAILED}: ${response.message}`);
      }
    } catch {
      setReviewError(NETWORK_ERROR);
    }
  };

  return (
    <div className="overflow-y-auto pb-24">
      <PortalHeader title="Riwayat Kelas" />
      <SegmentedTabs tabs={TABS} value={activeTab} onChange={handleTabChange} label="Jenis riwayat" idPrefix={TAB_PREFIX} />
      <ClassFilter searchQuery={query} onSearchChange={handleSearchChange} />

      {reviewError !== null ? (
        <p role="alert" className="mx-4 mt-4 rounded-xl border-[3px] border-brutal-red bg-red-100 p-3 text-center text-sm font-black uppercase text-red-700 shadow-brutal-danger">{reviewError}</p>
      ) : null}

      <div role="tabpanel" id={panelId(TAB_PREFIX, "class")} aria-labelledby={tabId(TAB_PREFIX, "class")} hidden={activeTab !== "class"}>
        <ClassHistoryList rows={classPage.paginatedData} totalPages={classPage.totalPages} currentPage={page} onPageChange={setPage} onOpenNotes={handleOpenNotes} />
      </div>

      <div role="tabpanel" id={panelId(TAB_PREFIX, "quiz")} aria-labelledby={tabId(TAB_PREFIX, "quiz")} hidden={activeTab !== "quiz"}>
        {quizHistoryError !== null ? (
          <p role="alert" className="mx-4 mt-6 rounded-xl border-[3px] border-brutal-black bg-red-100 p-4 text-center text-sm font-black uppercase text-brutal-red">{quizHistoryError}</p>
        ) : (
          <QuizHistoryList rows={quizPage.paginatedData} totalPages={quizPage.totalPages} currentPage={page} onPageChange={setPage} onOpenDiscussion={(quizId) => void handleOpenDiscussion(quizId)} />
        )}
      </div>

      <GalleryModal activeGallery={gallery} onClose={() => setGallery(null)} />

      {review !== null ? (
        <ExamReview title={review.title} questions={review.explanation.questions} studentAnswers={review.explanation.studentAnswers} onClose={() => setReview(null)} />
      ) : null}
    </div>
  );
}