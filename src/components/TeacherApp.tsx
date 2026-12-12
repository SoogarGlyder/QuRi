// components/TeacherApp.tsx
"use client";

import { useState } from "react";

import {
  TeacherHomeTab,
  TeacherJournalTab,
  TeacherProfileTab,
  TeacherScanTab,
  TeacherTaskTab,
} from "@/components/teacher";
import TeacherBottomNav, { type TeacherTabType } from "@/components/teacher/TeacherBottomNav";
import AppShell from "@/components/ui/AppShell";
import type {
  BriefConsultationDTO,
  ConsultationStatsDTO,
  ScheduleEntry,
  TeacherAttendanceEntry,
  UserLoginDTO,
} from "@/features/dashboard";

interface TeacherAppProps {
  readonly teacher: UserLoginDTO;
  readonly schedules: readonly ScheduleEntry[];
  readonly attendance: readonly TeacherAttendanceEntry[];
  /** Rekaman hari kerja ini, ditentukan server (tanggal Jakarta). */
  readonly todayAttendance: TeacherAttendanceEntry | null;
  readonly consultationStats: ConsultationStatsDTO;
  readonly consultationHistory: readonly BriefConsultationDTO[];
}

export default function TeacherApp({
  teacher,
  schedules,
  attendance,
  todayAttendance,
  consultationStats,
  consultationHistory,
}: TeacherAppProps) {
  const [activeTab, setActiveTab] = useState<TeacherTabType>("home");

  const renderTab = () => {
    switch (activeTab) {
      case "home":
        return (
          <TeacherHomeTab
            teacher={teacher}
            schedules={schedules}
            attendance={attendance}
            todayAttendance={todayAttendance}
            consultationStats={consultationStats}
            consultationHistory={consultationHistory}
          />
        );
      case "journal":
        return <TeacherJournalTab schedules={schedules} />;
      case "scan":
        return <TeacherScanTab todayAttendance={todayAttendance} attendanceHistory={attendance} />;
      case "task":
        return <TeacherTaskTab teacherId={teacher._id} />;
      case "profile":
        return <TeacherProfileTab teacher={teacher} />;
    }
  };

  return (
    <AppShell navigation={<TeacherBottomNav activeTab={activeTab} onTabChange={setActiveTab} />}>
      {renderTab()}
    </AppShell>
  );
}