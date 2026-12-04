// shared/utils/latex-segments.util.ts (murni, bisa diuji tanpa DOM)
export type TextSegment =
  | { readonly kind: "text"; readonly value: string }
  | { readonly kind: "formula"; readonly value: string };

const FORMULA_PATTERN = /\$([^$]+)\$/g;

/** Memecah teks menjadi potongan teks biasa dan rumus ($...$), sesuai urutan. */
export function splitFormulaSegments(text: string): readonly TextSegment[] {
  const matches = [...text.matchAll(FORMULA_PATTERN)];

  const { segments, cursor } = matches.reduce<{ segments: readonly TextSegment[]; cursor: number }>(
    (state, match) => {
      const start = match.index ?? 0;
      const leading: readonly TextSegment[] =
        start > state.cursor ? [{ kind: "text", value: text.slice(state.cursor, start) }] : [];

      return {
        segments: [...state.segments, ...leading, { kind: "formula", value: match[1] ?? "" }],
        cursor: start + match[0].length,
      };
    },
    { segments: [], cursor: 0 },
  );

  return cursor < text.length ? [...segments, { kind: "text", value: text.slice(cursor) }] : segments;
}