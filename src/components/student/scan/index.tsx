// components/student/scan/index.tsx
"use client";

import CameraArea from "@/components/student/scan/CameraArea";
import MessageArea from "@/components/student/scan/MessageArea";
import ModeSelector from "@/components/student/scan/ModeSelector";
import ScannerHeader from "@/components/student/scan/ScannerHeader";
import type { StudentScanner } from "@/components/student/scan/use-student-scanner";

interface StudentScanTabProps {
  readonly scanner: StudentScanner;
}

export default function StudentScanTab({ scanner }: StudentScanTabProps) {
  return (
    <div className="overflow-y-auto pb-24">
      <ScannerHeader />
      <div className="pt-6">
        <ModeSelector
          mode={scanner.mode}
          onModeChange={scanner.setMode}
          hasActiveClass={scanner.hasActiveClass}
          hasActiveConsultation={scanner.hasActiveConsultation}
          selectedSubject={scanner.selectedSubject}
          onSubjectChange={scanner.setSelectedSubject}
          selectedTeacher={scanner.selectedTeacher}
          onTeacherChange={scanner.setSelectedTeacher}
          teachers={scanner.teachers}
        />
        <CameraArea
          phase={scanner.phase}
          visual={scanner.visual}
          onBarcodeRead={scanner.onBarcodeRead}
          onCameraError={scanner.onCameraError}
        />
        <MessageArea phase={scanner.phase} message={scanner.message} isError={scanner.isError} onReset={scanner.reset} />
      </div>
    </div>
  );
}