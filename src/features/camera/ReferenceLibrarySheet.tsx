import {
  Check,
  Image as ImageIcon,
  ImagePlus,
  Library,
  RefreshCw,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { IconButton } from '../../components/ui/IconButton';
import { Spinner } from '../../components/ui/Spinner';
import { buttonClassName } from '../../components/ui/buttonStyles';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import type { ReferenceLibraryStatus } from '../../hooks/useReferenceLibrary';
import { cn } from '../../lib/cn';
import type { StoredReference } from '../../lib/db';
import { referenceDisplayName } from '../../lib/referenceLibrary';

interface ReferenceLibrarySheetProps {
  status: ReferenceLibraryStatus;
  references: StoredReference[];
  /** Id of the saved reference currently on the camera overlay, if any. */
  activeId?: string;
  onRetry: () => void;
  onSelect: (reference: StoredReference) => void;
  /** Deletes one saved reference; rejects on failure so the sheet can explain it. */
  onDelete: (id: string) => Promise<void>;
  onPickFile: (event: ChangeEvent<HTMLInputElement>) => void;
  onClose: () => void;
}

/**
 * Saved reference library sheet: reuse a previously uploaded reference photo,
 * upload a new one, or delete saved references. Everything stays on-device.
 */
export function ReferenceLibrarySheet({
  status,
  references,
  activeId,
  onRetry,
  onSelect,
  onDelete,
  onPickFile,
  onClose,
}: ReferenceLibrarySheetProps) {
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const deleteButtonsRef = useRef(new Map<string, HTMLButtonElement>());

  const [urls, setUrls] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState<StoredReference | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Thumbnail object URLs: created when the library list changes, revoked on
  // every change and when the sheet closes (prevents blob URL leaks).
  useEffect(() => {
    const next: Record<string, string> = {};
    for (const reference of references) {
      try {
        next[reference.id] = URL.createObjectURL(reference.blob);
      } catch {
        // Leave this tile with a placeholder if its blob URL can't be created.
      }
    }
    // Blob URLs are an external resource synchronized with the references prop.
    // oxlint-disable-next-line react/set-state-in-effect
    setUrls(next);
    return () => {
      for (const url of Object.values(next)) URL.revokeObjectURL(url);
    };
  }, [references]);

  const cancelDelete = useCallback(() => {
    const targetId = confirming?.id ?? null;
    setConfirming(null);
    setDeleteError(null);
    if (targetId) {
      requestAnimationFrame(() => deleteButtonsRef.current.get(targetId)?.focus());
    }
  }, [confirming]);

  const handleEscape = useCallback(() => {
    if (deleting) return;
    if (confirming) {
      cancelDelete();
      return;
    }
    onClose();
  }, [cancelDelete, confirming, deleting, onClose]);

  useDialogFocus({ panelRef, initialFocusRef: closeRef, onEscape: handleEscape });

  const askDelete = (reference: StoredReference) => {
    setConfirming(reference);
    setDeleteError(null);
    setNotice(null);
  };

  const handleConfirmDelete = async () => {
    if (!confirming || deleting) return;
    const target = confirming;
    setDeleting(true);
    setDeleteError(null);
    setNotice(null);
    try {
      await onDelete(target.id);
      setConfirming(null);
      setNotice('Saved reference deleted.');
      requestAnimationFrame(() => closeRef.current?.focus());
    } catch {
      setDeleteError("Couldn't delete that saved reference. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  const subtitle =
    status === 'ready' && references.length > 0
      ? `${references.length} ${references.length === 1 ? 'reference' : 'references'} saved on this device`
      : 'Saved on this device';

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-end sm:justify-center sm:p-4">
      <button
        type="button"
        aria-label="Close reference library"
        tabIndex={-1}
        onClick={() => {
          if (!deleting) onClose();
        }}
        className="absolute inset-0 animate-fade-in bg-black/60"
      />

      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reference-library-title"
        className="relative flex max-h-[min(86dvh,680px)] w-full max-w-lg animate-fade-up flex-col overflow-hidden rounded-t-[28px] border-t border-line bg-surface shadow-2xl sm:rounded-[28px] sm:border"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 px-5 pt-4 pb-3">
          <div className="min-w-0">
            <h2
              id="reference-library-title"
              className="text-lg font-semibold tracking-[-0.01em] text-text"
            >
              Reference library
            </h2>
            <p className="truncate text-[13px] text-muted">{subtitle}</p>
          </div>
          <IconButton ref={closeRef} label="Close reference library" onClick={onClose} disabled={deleting}>
            <X className="size-5" aria-hidden="true" />
          </IconButton>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-4">
          {notice && (
            <p
              role="status"
              aria-live="polite"
              className="mb-3 rounded-full border border-line bg-raised px-3.5 py-1.5 text-center text-[13px] text-muted"
            >
              {notice}
            </p>
          )}

          {confirming ? (
            <div
              role="group"
              aria-labelledby="delete-reference-title"
              className="rounded-2xl border border-danger/25 bg-danger-soft p-4 text-left"
            >
              <div className="flex items-start gap-3">
                <span className="size-14 shrink-0 overflow-hidden rounded-xl border border-line bg-surface">
                  {urls[confirming.id] ? (
                    <img
                      src={urls[confirming.id]}
                      alt=""
                      className="h-full w-full object-cover"
                      draggable={false}
                    />
                  ) : null}
                </span>
                <div className="min-w-0">
                  <h3 id="delete-reference-title" className="text-base font-semibold text-text">
                    Delete saved reference?
                  </h3>
                  <p className="mt-1 text-[13px] leading-snug text-muted">
                    &ldquo;{referenceDisplayName(confirming)}&rdquo; will be removed from your library
                    on this device. If it&apos;s on the camera overlay right now, it stays until you
                    leave the camera.
                  </p>
                </div>
              </div>

              {deleteError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-danger/25 bg-surface px-3 py-2 text-sm text-text"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                  <p className="min-w-0 flex-1 leading-snug">{deleteError}</p>
                </div>
              )}

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={cancelDelete}
                  disabled={deleting}
                  autoFocus
                >
                  Keep it
                </Button>
                <Button
                  variant="danger"
                  className="w-full"
                  onClick={() => void handleConfirmDelete()}
                  disabled={deleting}
                >
                  {deleting ? (
                    <Spinner className="size-5" />
                  ) : (
                    <Trash2 className="size-4" aria-hidden="true" />
                  )}
                  {deleting ? 'Deleting…' : 'Delete reference'}
                </Button>
              </div>
            </div>
          ) : status === 'loading' ? (
            <div
              className="flex flex-col items-center justify-center gap-3 py-12 text-center text-sm text-muted"
              role="status"
              aria-live="polite"
            >
              <Spinner />
              <p>Loading your reference library…</p>
            </div>
          ) : status === 'error' ? (
            <div role="alert" className="flex flex-col items-center py-8 text-center">
              <span
                className="grid size-14 place-items-center rounded-full bg-danger-soft text-danger"
                aria-hidden="true"
              >
                <TriangleAlert className="size-6" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-text">
                Couldn&apos;t open your reference library
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                Your browser couldn&apos;t read the saved references on this device. You can still
                upload a new reference photo.
              </p>
              <Button variant="secondary" className="mt-4" onClick={onRetry}>
                <RefreshCw className="size-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          ) : references.length === 0 ? (
            <div className="flex flex-col items-center py-8 text-center">
              <span
                className="grid size-14 place-items-center rounded-full bg-raised text-muted"
                aria-hidden="true"
              >
                <Library className="size-6" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-text">No saved references yet</h3>
              <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted">
                Reference photos you upload are saved here automatically — only on this device.
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4" aria-label="Saved references">
              {references.map((reference) => {
                const name = referenceDisplayName(reference);
                const active = reference.id === activeId;
                const url = urls[reference.id];
                return (
                  <li key={reference.id} className="relative">
                    <button
                      type="button"
                      aria-label={`Use saved reference ${name}`}
                      aria-pressed={active}
                      onClick={() => onSelect(reference)}
                      className={cn(
                        'group block w-full overflow-hidden rounded-2xl border bg-raised text-left',
                        'transition-[transform,border-color] duration-150 active:scale-[0.98]',
                        active
                          ? 'border-accent/60 ring-1 ring-accent/40'
                          : 'border-line hover:border-line-strong',
                      )}
                    >
                      <span className="block aspect-square overflow-hidden bg-surface">
                        {url ? (
                          <img
                            src={url}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            draggable={false}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="grid h-full place-items-center text-faint">
                            <ImageIcon className="size-5" aria-hidden="true" />
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-1 px-2 py-1.5">
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-text">
                          {name}
                        </span>
                        {active && (
                          <Check className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
                        )}
                      </span>
                    </button>

                    {/* Sibling button (never nested) with a full 44 px touch target. */}
                    <button
                      ref={(node) => {
                        if (node) deleteButtonsRef.current.set(reference.id, node);
                        else deleteButtonsRef.current.delete(reference.id);
                      }}
                      type="button"
                      aria-label={`Delete saved reference ${name}`}
                      onClick={() => askDelete(reference)}
                      disabled={deleting}
                      className="absolute top-0 right-0 grid size-11 place-items-center rounded-2xl disabled:pointer-events-none disabled:opacity-40"
                    >
                      <span className="grid size-8 place-items-center rounded-full bg-black/65 text-white shadow-sm transition-colors hover:bg-black/75">
                        <Trash2 className="size-4" aria-hidden="true" />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {!confirming && (
          <div className="shrink-0 border-t border-line px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] sm:pb-4">
            <label
              className={buttonClassName({
                variant: 'secondary',
                className: cn(
                  'w-full cursor-pointer',
                  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                ),
              })}
            >
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={onPickFile}
                disabled={deleting}
              />
              <ImagePlus className="size-5" aria-hidden="true" />
              Upload new photo
            </label>
          </div>
        )}
      </section>
    </div>
  );
}
