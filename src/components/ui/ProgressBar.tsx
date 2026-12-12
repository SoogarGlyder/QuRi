// components/ui/ProgressBar.tsx
type Tone = "green" | "yellow" | "slate";
type Size = "sm" | "md" | "lg";

const BASE =
  "block w-full appearance-none overflow-hidden rounded-md border-2 border-brutal-black bg-slate-200 [&::-webkit-progress-bar]:bg-slate-200 [&::-webkit-progress-value]:transition-all [&::-webkit-progress-value]:duration-500 [&::-moz-progress-bar]:transition-all";
const TONE_CLASS: Readonly<Record<Tone, string>> = {
  green: "[&::-webkit-progress-value]:bg-green-400 [&::-moz-progress-bar]:bg-green-400",
  yellow: "[&::-webkit-progress-value]:bg-brutal-yellow [&::-moz-progress-bar]:bg-brutal-yellow",
  slate: "[&::-webkit-progress-value]:bg-slate-400 [&::-moz-progress-bar]:bg-slate-400",
};
const SIZE_CLASS: Readonly<Record<Size, string>> = { sm: "h-2.5", md: "h-3", lg: "h-4" };

interface ProgressBarProps {
  readonly value: number;
  readonly max: number;
  readonly label: string;
  readonly tone?: Tone;
  readonly size?: Size;
}

/** Elemen <progress> asli: semantik dan tanpa gaya inline. */
export default function ProgressBar({ value, max, label, tone = "green", size = "md" }: ProgressBarProps) {
  return (
    <progress
      value={Math.min(Math.max(0, value), max)}
      max={max}
      aria-label={label}
      className={`${BASE} ${TONE_CLASS[tone]} ${SIZE_CLASS[size]}`}
    />
  );
}