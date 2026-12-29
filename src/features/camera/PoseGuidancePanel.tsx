/**
 * PoseGuidancePanel - UI for pose detection guidance.
 * Shows similarity score, feedback, and controls.
 */

import { Activity, Check, X } from 'lucide-react';
import { cn } from '../../lib/cn';

interface PoseGuidancePanelProps {
  enabled: boolean;
  onEnable: (enabled: boolean) => void;
  loading: boolean;
  error: string | null;
  score: number | null;
  feedback: { message: string; confidence: number; isMatched: boolean } | null;
  showSkeleton: boolean;
  onToggleSkeleton: () => void;
  disabled?: boolean;
}

export function PoseGuidancePanel({
  enabled,
  onEnable,
  loading,
  error,
  score,
  feedback,
  showSkeleton,
  onToggleSkeleton,
  disabled = false,
}: PoseGuidancePanelProps) {
  return (
    <div className="flex flex-col gap-3">
      {/* Pose Guidance toggle at top — always visible so it can be turned on */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="size-5 text-accent" aria-hidden="true" />
          <div className="flex flex-col">
            <span className="text-sm font-medium text-text">Pose Guidance</span>
            <span className="text-xs text-muted">Beta</span>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={() => onEnable(!enabled)}
          disabled={disabled}
          aria-label={enabled ? 'Disable pose guidance' : 'Enable pose guidance'}
          className={cn(
            'inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors',
            'hover:bg-raised disabled:pointer-events-none disabled:opacity-40',
            enabled ? 'bg-accent-soft text-accent' : 'text-muted',
          )}
        >
          {enabled ? <X className="size-4" /> : <Activity className="size-4" />}
        </button>
      </div>

      {!enabled ? (
        <p className="text-center text-[13px] leading-snug text-faint">
          Turn on Pose Guidance for live alignment feedback (Beta).
        </p>
      ) : (
        <>
          {/* Loading state */}
          {loading && (
            <div className="flex items-center gap-2 text-sm text-muted">
              <div className="size-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              <span>Loading pose model…</span>
            </div>
          )}

          {/* Error state */}
          {error && !loading && (
            <div className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {error}
            </div>
          )}

          {/* Score and feedback (only when not loading and no error) */}
          {!loading && !error && (
            <div className="space-y-2">
              {/* Similarity score */}
              <div className="flex items-center gap-2">
                <Activity className="size-4 text-muted" aria-hidden="true" />
                <span className="text-sm text-muted">Alignment:</span>
                <span className={cn(
                  'text-sm font-medium',
                  score === null && 'text-muted',
                  score !== null && score >= 85 && 'text-green-600',
                  score !== null && score >= 70 && 'text-amber-500',
                  score !== null && score < 70 && 'text-danger',
                )}>
                  {score === null ? '—' : `${score}%`}
                </span>
              </div>

              {/* Feedback message */}
              {feedback && (
                <div className="flex items-start gap-2 rounded-lg bg-surface px-3 py-2 text-sm">
                  {feedback.isMatched ? (
                    <Check className="mt-0.5 size-4 text-green-600" aria-hidden="true" />
                  ) : (
                    <div className="mt-0.5 size-4 rounded-full bg-amber-500" aria-hidden="true" />
                  )}
                  <span className="text-text">{feedback.message}</span>
                </div>
              )}
            </div>
          )}

          {/* Skeleton toggle (only when not loading) */}
          {!loading && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted">Show skeleton</span>
              <button
                type="button"
                role="switch"
                aria-checked={showSkeleton}
                onClick={onToggleSkeleton}
                disabled={disabled}
                aria-label={showSkeleton ? 'Hide skeleton' : 'Show skeleton'}
                className={cn(
                  'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
                  showSkeleton ? 'w-11 bg-accent' : 'bg-line-strong',
                  'disabled:pointer-events-none disabled:opacity-40',
                )}
              >
                <div
                  className={cn(
                    'absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform',
                    showSkeleton && 'translate-x-5',
                  )}
                />
                <span className="sr-only">{showSkeleton ? 'Hide skeleton' : 'Show skeleton'}</span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}