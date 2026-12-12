// profile/index.tsx
"use client";

import LogoutSection from "@/components/student/profile/LogoutSection";
import ProfileCard from "@/components/student/profile/ProfileCard";
import PortalHeader from "@/components/ui/PortalHeader";
import type { UserLoginDTO } from "@/features/dashboard";

interface StudentProfileTabProps {
  readonly student: UserLoginDTO;
  readonly onClickLogout: () => void;
}

export default function StudentProfileTab({ student, onClickLogout }: StudentProfileTabProps) {
  return (
    <div className="overflow-y-auto pb-24">
      <PortalHeader title="Profilku" />
      <div className="flex flex-col">
        <ProfileCard student={student} />
        <LogoutSection onClickLogout={onClickLogout} />
      </div>
    </div>
  );
}