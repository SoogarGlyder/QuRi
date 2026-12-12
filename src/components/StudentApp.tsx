// components/StudentApp.tsx
"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import {
  StudentClassTab,
  StudentConsulTab,
  StudentHomeTab,
  StudentProfileTab,
  StudentScanTab,
} from "@/components/student";
import StudentBottomNav, { type TabType } from "@/components/student/StudentBottomNav";
import { useStudentScanner } from "@/components/student/scan/use-student-scanner";
import AppShell from "@/components/ui/AppShell";
import { ROUTE } from "@/core/config/routes.const";
import { logoutUser } from "@/features/auth/actions/auth.action";
import type {
  MaterialEntry,
  MissionEntry,
  ScheduleEntry,
  StudySessionEntry,
  UserLoginDTO,
} from "@/features/dashboard";

interface StudentAppProps {
  readonly student: UserLoginDTO;
  readonly history: readonly StudySessionEntry[];
  readonly schedule: readonly ScheduleEntry[];
  readonly todayMaterials: readonly MaterialEntry[];
  readonly missions: readonly MissionEntry[];
}

export default function StudentApp({ student, history, schedule, todayMaterials, missions }: StudentAppProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabType>("home");
  const scanner = useStudentScanner({ history, isScanTabActive: activeTab === "scan" });

  const handleLogout = async (): Promise<void> => {
    await logoutUser();
    router.replace(ROUTE.LOGIN);
  };

  const renderTab = () => {
    switch (activeTab) {
      case "home":
        return (
          <StudentHomeTab
            student={student}
            schedule={schedule}
            history={history}
            todayMaterials={todayMaterials}
            missions={missions}
            setTab={setActiveTab}
            setScanMode={scanner.setMode}
            resetScanner={scanner.reset}
          />
        );
      case "class":
        return <StudentClassTab student={student} schedule={schedule} history={history} />;
      case "scan":
        return (
          <StudentScanTab
            scanMode={scanner.mode}
            setScanMode={scanner.setMode}
            scanResult={scanner.scanResult}
            systemMessage={scanner.systemMessage}
            isError={scanner.isError}
            isLoading={scanner.isLoading}
            selectedSubject={scanner.selectedSubject}
            setSelectedSubject={scanner.setSelectedSubject}
            selectedTeacher={scanner.selectedTeacher}
            setSelectedTeacher={scanner.setSelectedTeacher}
            teacherList={scanner.teachers}
            hasActiveConsul={scanner.hasActiveConsultation}
            hasActiveClass={scanner.hasActiveClass}
            onBarcodeRead={scanner.onBarcodeRead}
            onCameraError={scanner.onCameraError}
            resetScanner={scanner.reset}
          />
        );
      case "consul":
        return <StudentConsulTab history={history} />;
      case "profile":
        return <StudentProfileTab student={student} onClickLogout={handleLogout} />;
    }
  };

  return (
    <AppShell navigation={<StudentBottomNav activeTab={activeTab} onTabChange={setActiveTab} />}>
      {renderTab()}
    </AppShell>
  );
}