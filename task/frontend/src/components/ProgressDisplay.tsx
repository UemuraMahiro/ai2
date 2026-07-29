import type { ProgressDisplay as ProgressDisplayType } from "../services/types";

interface ProgressDisplayProps {
  progress: ProgressDisplayType | null;
}

const COLOR_STYLE: Record<ProgressDisplayType["color"], string> = {
  red: "red",
  green: "green",
  normal: "inherit",
};

export default function ProgressDisplay({ progress }: ProgressDisplayProps) {
  if (!progress) return null;
  return (
    <span style={{ color: COLOR_STYLE[progress.color] }} data-testid="progress-display">
      {progress.label}
    </span>
  );
}
