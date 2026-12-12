// components/ui/RichContent.tsx
"use client";

import { memo, useMemo } from "react";

import { renderLaTeX } from "@/shared/utils/latex.util";

interface RichContentProps {
  readonly html: string | null | undefined;
  readonly id?: string;
  readonly className?: string;
}

/** HTML editor + rumus, disanitasi. Konversi (mahal) hanya diulang bila teksnya berubah. */
const RichContent = memo(function RichContent({ html, id, className }: RichContentProps) {
  const safeHtml = useMemo(() => renderLaTeX(html), [html]);

  return <div id={id} className={`rich-content ${className ?? ""}`} dangerouslySetInnerHTML={safeHtml} />;
});

export default RichContent;