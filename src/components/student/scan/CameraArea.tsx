"use client";

import { Scanner } from "@yudiel/react-qr-scanner";
import { Ban, CircleCheck, CircleX } from "lucide-react";
import { memo } from "react";

import type { ScanPhase } from "@/components/student/scan/use-student-scanner";
import { createLogger } from "@/core/observability/logger";
import { describeCameraError, readErrorName } from "@/features/attendance/utils/camera-error.util";
import type { ScanVisual, ScanVisualTone } from "@/features/attendance/utils/describe-scan-outcome.util";

const logger = createLogger("camera-area");

interface CameraAreaProps {
  readonly phase: ScanPhase;
  readonly visual: ScanVisual | null;
  readonly onBarcodeRead: (text: string) => void;
  readonly onCameraError: (message: string) => void;
}

const TONE_STYLE: Readonly<Record<ScanVisualTone, { readonly panel: string; readonly title: string; readonly icon: React.ReactNode }>> = {
  success: { panel: "bg-blue-100", title: "text-brutal-black", icon: <CircleCheck size={60} className="text-brutal-blue" aria-hidden="true" /> },
  finished: { panel: "bg-green-100", title: "text-brutal-black", icon: <CircleCheck size={60} className="text-green-500" aria-hidden="true" /> },
  cancelled: { panel: "bg-yellow-100", title: "text-brutal-black", icon: <Ban size={60} className="text-yellow-600" aria-hidden="true" /> },
  error: { panel: "bg-red-200", title: "text-brutal-red", icon: <CircleX size={60} className="text-brutal-red" aria-hidden="true" /> },
};

const CameraArea = memo(function CameraArea({ phase, visual, onBarcodeRead, onCameraError }: CameraAreaProps) {
  if (phase === "result" && visual !== null) {
    const style = TONE_STYLE[visual.tone];

    return (
      <div className="relative z-10 mx-4 rounded-[20px] border-[3px] border-brutal-black bg-brutal-yellow p-4 shadow-brutal-lg">
        <div className={`flex aspect-square flex-col items-center justify-center rounded-2xl border-4 border-brutal-black p-6 text-center ${style.panel}`}>
          <div className="mb-5 animate-slide-up rounded-full border-4 border-brutal-black bg-white p-6 shadow-brutal-lg">{style.icon}</div>
          <h2 className={`m-0 text-3xl font-black uppercase tracking-tight ${style.title}`}>{visual.title}</h2>
        </div>
      </div>
    );
  }

  return (
    <div className="relative z-10 mx-4 rounded-[20px] border-[3px] border-brutal-black bg-brutal-yellow p-4 shadow-brutal-lg">
      <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-xl border-[3px] border-brutal-black bg-black">
        <Scanner
          paused={phase === "busy"}
          formats={["qr_code"]}
          constraints={{ facingMode: "environment" }}
          onScan={(codes: readonly { readonly rawValue: string }[]) => {
            const first = codes[0];
            if (first?.rawValue) onBarcodeRead(first.rawValue);
          }}
          onError={(error: unknown) => {
            logger.warn("Camera error.", { name: readErrorName(error) });
            onCameraError(describeCameraError(error));
          }}
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 border-[40px] border-black/60" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-16 rounded-2xl border-4 border-dashed border-brutal-yellow" />
        {phase === "busy" ? (
          <div aria-hidden="true" className="absolute inset-0 bg-black/50 motion-safe:animate-pulse" />
        ) : null}
      </div>
    </div>
  );
});

export default CameraArea;