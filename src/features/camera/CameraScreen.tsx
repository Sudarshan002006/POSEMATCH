import { ImagePlus, Library, Ratio, SwitchCamera, TriangleAlert, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { buttonClassName } from '../../components/ui/buttonStyles';
import { IconButton } from '../../components/ui/IconButton';
import { Spinner } from '../../components/ui/Spinner';
import { useCamera } from '../../hooks/useCamera';
import { useCountdown } from '../../hooks/useCountdown';
import { useElementSize } from '../../hooks/useElementSize';
import { useReference, type ReferenceImage } from '../../hooks/useReference';
import { useReferenceLibrary } from '../../hooks/useReferenceLibrary';
import { aspectValue, DEFAULT_ASPECT, type AspectRatio } from '../../lib/aspect';
import { cn } from '../../lib/cn';
import { CaptureError, capturePhoto } from '../../lib/capture';
import type { StoredReference } from '../../lib/db';
import { referenceSaveMessage } from '../../lib/referenceLibrary';
import { primeCaptureAudio, triggerCaptureFeedback } from '../../lib/feedback';
import {
  DEFAULT_TRANSFORM,
  OVERLAY_SCALE_STEP,
  isAtMaxScale,
  isAtMinScale,
  isDefaultTransform,
  scaleBy,
  toggleFlip,
  type OverlayTransform,
} from '../../lib/geometry';
import { DEFAULT_OVERLAY_OPACITY } from '../../lib/overlay';
import { useSettings } from '../../lib/settings';
import { PoseGuidancePanel } from './PoseGuidancePanel';
import { PoseSkeleton } from './PoseSkeleton';
import { AspectSheet } from './AspectSheet';
import { CameraError } from './CameraError';
import { CameraStage } from './CameraStage';
import { CaptureBar } from './CaptureBar';
import { CountdownBadge } from './CountdownBadge';
import { OverlayPanel } from './OverlayPanel';
import { ReferenceLibrarySheet } from './ReferenceLibrarySheet';
import { ReferenceOverlay } from './ReferenceOverlay';
import { ResultView, type CapturedPhoto } from './ResultView';
import { extractLandmarksFromImage, usePoseDetection } from '../../hooks/usePoseDetection';
import { comparePoses, generateFeedback } from '../../lib/poseMatching';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

/** Self-timer choices, in the order the Timer chip cycles through them. */
const TIMER_CHOICES = [0, 3, 10] as const;
type TimerChoice = (typeof TIMER_CHOICES)[number];

/**
 * The camera screen: live preview + optional reference overlay + shutter.
 *
 * State owned here (plain useState — nothing to persist except saved photos):
 *   transform       where/size/flip of the overlay (see lib/geometry.ts)
 *   opacityPercent  overlay transparency, 10–80
 *   overlayVisible  the eye button on/off
 *   showGrid        rule-of-thirds guide on/off
 *   timerSeconds    0 / 3 / 10 — self-timer delay
 *   photo           the freshly captured photo shown in ResultView (null = live camera)
 *
 * Pose Guidance state:
 *   poseGuidanceEnabled   whether pose guidance is active (off by default)
 *   showSkeleton          whether skeleton overlay is visible
 */
export function CameraScreen() {
  const navigate = useNavigate();
  const settings = useSettings();
  const {
    videoRef,
    status,
    error,
    facing,
    hasMultipleCameras,
    torchSupported,
    torchOn,
    retry,
    switchCamera,
    toggleTorch,
  } = useCamera();
  const {
    reference,
    isProcessing,
    error: referenceError,
    loadReference,
    loadStoredReference,
    dismissError,
  } = useReference();
  const {
    references: savedReferences,
    status: libraryStatus,
    refresh: refreshLibrary,
    add: addReference,
    remove: removeReference,
  } = useReferenceLibrary();
  const countdown = useCountdown();

  /** Live size of the stage in CSS pixels — the overlay math needs it. */
  const stage = useElementSize<HTMLDivElement>();

  const [transform, setTransform] = useState<OverlayTransform>(DEFAULT_TRANSFORM);
  const [opacityPercent, setOpacityPercent] = useState(DEFAULT_OVERLAY_OPACITY);
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState<TimerChoice>(0);
  /** Shape of the preview, overlay area and saved photo (3:4 default). */
  const [aspect, setAspect] = useState<AspectRatio>(DEFAULT_ASPECT);
  const [shapeOpen, setShapeOpen] = useState(false);

  const [photo, setPhoto] = useState<CapturedPhoto | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  /** Object URL of the photo in the preview; kept in a ref so cleanup can free it. */
  const photoUrlRef = useRef<string | null>(null);

  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryNote, setLibraryNote] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(
    null,
  );
  /** Id of the saved library reference on the overlay (set once its auto-save finishes). */
  const [activeLibraryId, setActiveLibraryId] = useState<string | undefined>(undefined);
  /** Auto-save requests get a number so an older, slower save can't overwrite a newer note. */
  const librarySaveRequestRef = useRef(0);

  // Pose Guidance state (off by default)
  const [poseGuidanceEnabled, setPoseGuidanceEnabled] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(true);

  // Pose detection hook (lazy; only loads the model when guidance is enabled)
  const poseDetection = usePoseDetection(videoRef);
  const { setActive: setPoseDetectionActive, stop: stopPoseDetection } = poseDetection;

  // Reference landmarks are tagged with the reference URL they were extracted from,
  // so switching references immediately ignores landmarks from the previous image.
  const [referenceLandmarks, setReferenceLandmarks] = useState<{
    url: string;
    landmarks: NormalizedLandmark[];
  } | null>(null);

  useEffect(() => {
    // Only extract reference landmarks once the model is loaded
    if (!reference || !poseDetection.loaded) {
      return;
    }

    let cancelled = false;
    const url = reference.url;
    const img = new Image();
    img.onload = () => {
      void extractLandmarksFromImage(img).then((landmarks) => {
        if (cancelled) return;
        setReferenceLandmarks(landmarks ? { url, landmarks } : null);
      });
    };
    img.onerror = () => {
      if (!cancelled) setReferenceLandmarks(null);
    };
    img.src = url;

    return () => {
      cancelled = true;
    };
  }, [reference, poseDetection.loaded]);

  const activeReferenceLandmarks =
    reference && referenceLandmarks && referenceLandmarks.url === reference.url
      ? referenceLandmarks.landmarks
      : null;

  // Derived during render: no score is shown when guidance is off, when the
  // live pose is missing/unreliable, or when reference landmarks are not ready.
  const poseResult = useMemo(() => {
    const liveLandmarks = poseDetection.pose?.landmarks;
    if (!poseGuidanceEnabled || !liveLandmarks || !activeReferenceLandmarks) {
      return { score: null as number | null, feedback: null };
    }

    const options = {
      liveAspectRatio: poseDetection.pose?.aspectRatio,
      referenceAspectRatio:
        reference && reference.height > 0 ? reference.width / reference.height : undefined,
    };

    const comparison = comparePoses(liveLandmarks, activeReferenceLandmarks, options);
    return {
      score: comparison.score,
      feedback: generateFeedback(liveLandmarks, activeReferenceLandmarks, options),
    };
  }, [poseGuidanceEnabled, poseDetection.pose, activeReferenceLandmarks, reference]);

  // Free the preview URL when leaving the camera screen.
  useEffect(() => {
    return () => {
      if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
      photoUrlRef.current = null;
      librarySaveRequestRef.current += 1;
    };
  }, []);

  const goHome = () => navigate('/');

  /** Best-effort auto-save: a full or blocked library never blocks the overlay. */
  const rememberReference = async (image: ReferenceImage) => {
    const requestId = ++librarySaveRequestRef.current;
    setLibraryNote(null);
    const result = await addReference({
      blob: image.blob,
      width: image.width,
      height: image.height,
      createdAt: Date.now(),
      name: image.name,
    });
    if (requestId !== librarySaveRequestRef.current) return;
    setActiveLibraryId(result.status === 'saved' ? result.reference.id : undefined);
    const text = referenceSaveMessage(result.status);
    if (text) setLibraryNote({ tone: result.status === 'saved' ? 'ok' : 'warn', text });
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // so picking the same photo again still fires `change`
    if (!file) return;
    const loaded = await loadReference(file);
    if (!loaded) return; // the error message is already shown by useReference
    // A new reference starts centered and unflipped; opacity and grid stay as set.
    setTransform(DEFAULT_TRANSFORM);
    setOverlayVisible(true);
    // Its library id arrives only if the best-effort auto-save succeeds.
    setActiveLibraryId(undefined);
    void rememberReference(loaded);
  };

  /** Reuse a saved reference without re-encoding or saving a duplicate copy. */
  const handleSelectStoredReference = (stored: StoredReference) => {
    librarySaveRequestRef.current += 1;
    setLibraryOpen(false);
    const loaded = loadStoredReference(stored);
    if (!loaded) return;
    setTransform(DEFAULT_TRANSFORM);
    setOverlayVisible(true);
    setActiveLibraryId(stored.id);
    setLibraryNote(null);
  };

  /** Picking a new file from inside the library sheet: close the sheet, then load it. */
  const handleLibraryPickFile = (event: ChangeEvent<HTMLInputElement>) => {
    setLibraryOpen(false);
    void handleFileChange(event);
  };

  /** Copies the current camera frame into a JPEG of the chosen shape and opens the preview. */
  const takePhoto = async () => {
    const video = videoRef.current;
    if (!video) return;
    setCaptureError(null);
    setCapturing(true);
    try {
      const frame = await capturePhoto(video, { mirrored: facing === 'user', aspect: aspectValue(aspect) });
      const url = URL.createObjectURL(frame.blob);
      if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
      photoUrlRef.current = url;
      setPhoto({ ...frame, url, createdAt: Date.now() });
      triggerCaptureFeedback(settings);
    } catch (err) {
      setCaptureError(err instanceof CaptureError ? err.message : "Couldn't take the photo. Try again.");
    } finally {
      setCapturing(false);
    }
  };

  /** Retake: close the preview and return to the live camera with every setting intact. */
  const handleRetake = () => {
    countdown.cancel();
    if (photoUrlRef.current) {
      URL.revokeObjectURL(photoUrlRef.current);
      photoUrlRef.current = null;
    }
    setPhoto(null);
    setCaptureError(null);
  };

  const isLive = status === 'ready';

  // Start/stop pose detection when enabled, camera is live, and reference exists
  useEffect(() => {
    if (poseGuidanceEnabled && isLive && reference) {
      setPoseDetectionActive(true);
    } else {
      stopPoseDetection();
    }

    return () => {
      stopPoseDetection();
    };
  }, [poseGuidanceEnabled, isLive, reference, setPoseDetectionActive, stopPoseDetection]);

  // Stop detection when app goes to background, resume when visible
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopPoseDetection();
      } else if (poseGuidanceEnabled && isLive && reference) {
        setPoseDetectionActive(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [poseGuidanceEnabled, isLive, reference, setPoseDetectionActive, stopPoseDetection]);

  // If the camera can't open, explain why and offer a way forward.
  if (status === 'error' && error) {
    return <CameraError error={error} onRetry={retry} onBack={goHome} />;
  }

  const isFront = facing === 'user';
  const isCountingDown = countdown.remaining !== null;
  /** Controls that would disturb the shot are locked while the timer runs or a frame is being saved. */
  const isBusy = isCountingDown || capturing;
  const pickerDisabled = !isLive || isProcessing || isBusy;
  const errorMessage = captureError ?? referenceError;

  const dismissMessages = () => {
    dismissError();
    setCaptureError(null);
  };

  const cycleTimer = () => {
    setTimerSeconds((current) => {
      const nextIndex = (TIMER_CHOICES.indexOf(current) + 1) % TIMER_CHOICES.length;
      return TIMER_CHOICES[nextIndex];
    });
  };

  const handleShutter = () => {
    if (isCountingDown) {
      countdown.cancel(); // tapping the amber shutter cancels the countdown
      return;
    }
    // Unlock audio during this tap so the shutter click can still play after a timer.
    if (settings.captureSound) primeCaptureAudio();
    if (timerSeconds > 0) {
      countdown.start(timerSeconds, () => {
        void takePhoto();
      });
    } else {
      void takePhoto();
    }
  };

  return (
    <div className="relative flex h-dvh select-none flex-col overflow-hidden bg-bg">
      {/* While the photo preview is open, everything behind it is inert and hidden from assistive tech. */}
      <div
        className="flex min-h-0 flex-1 flex-col"
        inert={photo || shapeOpen || libraryOpen ? true : undefined}
        aria-hidden={photo || shapeOpen || libraryOpen ? true : undefined}
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-transparent pt-safe pr-safe pl-safe md:border-line">
          <div className="flex h-16 items-center pl-4">
            <IconButton label="Close camera and go back" onClick={goHome}>
              <X className="size-5" aria-hidden="true" />
            </IconButton>
          </div>

          {/* Camera status sits in the middle of the top bar so the bottom is free for pose controls. */}
          <div
            className="flex h-16 min-w-0 flex-1 items-center justify-center gap-2 text-sm text-muted"
            role="status"
            aria-live="polite"
          >
            <span
              className={cn('size-1.5 shrink-0 rounded-full', isLive ? 'bg-accent' : 'animate-pulse bg-faint')}
              aria-hidden="true"
            />
            <span className="truncate">
              {isLive ? (isFront ? 'Front camera' : 'Rear camera') : 'Starting camera…'}
            </span>
          </div>

          <div className="flex h-16 min-w-16 items-center justify-end gap-1.5 pr-4">
            {/* Current photo shape; tapping opens the shape picker. */}
            <button
              type="button"
              onClick={() => setShapeOpen(true)}
              disabled={!isLive || isBusy}
              aria-label={`Photo shape: ${aspect.name} ${aspect.label}. Tap to change.`}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-raised px-3 text-sm font-medium text-text transition-[transform,background-color] duration-150 hover:bg-raised-hover active:scale-95 disabled:pointer-events-none disabled:opacity-40"
            >
              <Ratio className="size-4 text-muted" aria-hidden="true" />
              <span className="tabular-nums">{aspect.label}</span>
            </button>
            {/* Only shown when the device really has a second camera. */}
            {hasMultipleCameras && (
              <IconButton
                label={`Switch to ${isFront ? 'rear' : 'front'} camera`}
                onClick={switchCamera}
                disabled={!isLive || isBusy}
              >
                <SwitchCamera className="size-5" aria-hidden="true" />
              </IconButton>
            )}
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* The `[container-type:size]` makes this <main> a size container so the
              stage inside can size itself from cqw/cqh units (see CameraStage). */}
          <main className="flex min-h-0 flex-1 items-center justify-center px-3 py-2 [container-type:size] md:px-6 md:py-5">
            <CameraStage
              stageRef={stage.ref}
              videoRef={videoRef}
              aspect={aspect}
              mirrored={isFront}
              loading={!isLive}
              showGrid={showGrid}
              hud={isCountingDown ? <CountdownBadge seconds={countdown.remaining ?? 0} onCancel={countdown.cancel} /> : null}
            >
              {showSkeleton && poseGuidanceEnabled && isLive && reference && (
                <PoseSkeleton
                  landmarks={poseDetection.pose?.landmarks ?? null}
                  width={stage.width}
                  height={stage.height}
                  mirrored={isFront}
                  visible={poseGuidanceEnabled}
                  videoAspectRatio={poseDetection.pose?.aspectRatio}
                />
              )}
              {reference && (
                <ReferenceOverlay
                  image={reference}
                  stageWidth={stage.width}
                  stageHeight={stage.height}
                  transform={transform}
                  onTransformChange={setTransform}
                  opacity={opacityPercent / 100}
                  visible={overlayVisible}
                />
              )}
            </CameraStage>
          </main>

          {/* Control deck: bottom sheet area on phones, side panel on wider screens. */}
          <aside className="shrink-0 px-4 pb-safe md:flex md:w-[340px] md:flex-col md:justify-center md:border-l md:border-line md:bg-surface/50 md:px-5 md:pt-5 md:pb-5 lg:w-[380px]">
            <div className="mx-auto flex w-full max-w-sm flex-col gap-2.5 pt-1 pb-3 md:mx-0 md:max-w-none md:pt-0 md:pb-0">
              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-2xl border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-text"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                  <p className="min-w-0 flex-1 py-0.5 leading-snug">{errorMessage}</p>
                  <button
                    type="button"
                    onClick={dismissMessages}
                    aria-label="Dismiss message"
                    className="-my-1 -mr-1 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-raised hover:text-text"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              {reference ? (
                <OverlayPanel
                  reference={reference}
                  opacityPercent={opacityPercent}
                  onOpacityChange={setOpacityPercent}
                  visible={overlayVisible}
                  onToggleVisible={() => setOverlayVisible((value) => !value)}
                  flipped={transform.flipX}
                  onFlip={() => setTransform((current) => toggleFlip(current))}
                  atMinScale={isAtMinScale(transform)}
                  atMaxScale={isAtMaxScale(transform)}
                  onSmaller={() => setTransform((current) => scaleBy(current, 1 / OVERLAY_SCALE_STEP))}
                  onBigger={() => setTransform((current) => scaleBy(current, OVERLAY_SCALE_STEP))}
                  canReset={!isDefaultTransform(transform)}
                  onReset={() => setTransform(DEFAULT_TRANSFORM)}
                  onPickFile={handleFileChange}
                  onOpenLibrary={() => setLibraryOpen(true)}
                  libraryCount={savedReferences.length}
                  disabled={isProcessing || isBusy}
                />
              ) : (
                <div className="flex flex-col items-center gap-2.5">
                  {/* <label> + hidden file input = native photo picker on every phone,
                      and a real keyboard-focusable control on a computer. */}
                  <label
                    className={buttonClassName({
                      size: 'lg',
                      className: cn(
                        'w-full cursor-pointer',
                        'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
                        pickerDisabled && 'pointer-events-none opacity-40',
                      ),
                    })}
                  >
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={handleFileChange}
                      disabled={pickerDisabled}
                    />
                    {isProcessing ? (
                      <Spinner className="size-5" />
                    ) : (
                      <ImagePlus className="size-5" aria-hidden="true" />
                    )}
                    {isProcessing ? 'Preparing photo…' : 'Add reference photo'}
                  </label>
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() => setLibraryOpen(true)}
                    disabled={pickerDisabled}
                  >
                    <Library className="size-5" aria-hidden="true" />
                    Reference library
                    {savedReferences.length > 0 ? ` (${savedReferences.length})` : ''}
                  </Button>
                  {/* The hint is hidden on very short screens so the camera view keeps its size. */}
                  <p className="text-center text-[13px] leading-snug text-faint [@media(max-height:620px)]:hidden">
                    Pick a pose you want to copy — it appears over the camera so you can line up with it.
                  </p>
                </div>
              )}

              {libraryNote && (
                <p
                  role="status"
                  aria-live="polite"
                  className={cn(
                    'text-center text-[13px] leading-snug',
                    libraryNote.tone === 'ok' ? 'text-faint' : 'text-danger',
                  )}
                >
                  {libraryNote.text}
                </p>
              )}

              {/* Pose Guidance Panel - shown when reference is selected */}
              {reference && (
                <PoseGuidancePanel
                  enabled={poseGuidanceEnabled}
                  onEnable={setPoseGuidanceEnabled}
                  loading={poseGuidanceEnabled && !poseDetection.loaded && !poseDetection.error}
                  error={poseDetection.error}
                  score={poseResult.score}
                  feedback={poseResult.feedback}
                  showSkeleton={showSkeleton}
                  onToggleSkeleton={() => setShowSkeleton((v) => !v)}
                  disabled={pickerDisabled}
                />
              )}

              <CaptureBar
                timerSeconds={timerSeconds}
                onCycleTimer={cycleTimer}
                showGrid={showGrid}
                onToggleGrid={() => setShowGrid((value) => !value)}
                torchSupported={torchSupported && isLive}
                torchOn={torchOn}
                onToggleTorch={toggleTorch}
                busy={!isLive || isProcessing || capturing}
                isCountingDown={isCountingDown}
                onShutter={handleShutter}
              />
            </div>
          </aside>
        </div>
      </div>

      {shapeOpen && !photo && (
        <AspectSheet
          value={aspect}
          onChange={(next) => {
            setAspect(next);
            setShapeOpen(false);
          }}
          onClose={() => setShapeOpen(false)}
        />
      )}

      {libraryOpen && !photo && !shapeOpen && (
        <ReferenceLibrarySheet
          status={libraryStatus}
          references={savedReferences}
          activeId={
            savedReferences.some((item) => item.id === activeLibraryId)
              ? activeLibraryId
              : undefined
          }
          onRetry={() => void refreshLibrary()}
          onSelect={handleSelectStoredReference}
          onDelete={removeReference}
          onPickFile={handleLibraryPickFile}
          onClose={() => setLibraryOpen(false)}
        />
      )}

      {photo && <ResultView photo={photo} onRetake={handleRetake} />}
    </div>
  );
}
