// app/page.tsx
import { Suspense } from "react";

import LoadingFallback from "@/components/ui/LoadingFallback";
import HomeGate from "./home-gate";

export default function HomePage() {
  return (
    <Suspense fallback={<LoadingFallback text="MEMUAT BERANDA..." />}>
      <HomeGate />
    </Suspense>
  );
}