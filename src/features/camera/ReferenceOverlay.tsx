import { useEffect, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { ReferenceImage } from '../../hooks/useReference';
import {
  dragTransform,
  overlayRect,
  pinchTransform,
  type OverlayTransform,
  type Point,
} from '../../lib/geometry';

interface ReferenceOverlayProps {
  image: ReferenceImage;
  /** Stage size in CSS pixels (measured by useElementSize). */
  stageWidth: number;
  stageHeight: number;
  transform: OverlayTransform;
  onTransformChange: (next: OverlayTransform) => void;
  /** 0.1 – 0.8 */
  opacity: number;
  visible: boolean;
}

interface DragGesture {
  kind: 'drag';
  pointerId: number;
  startPoint: Point;
  startTransform: OverlayTransform;
}

interface PinchGesture {
  kind: 'pinch';
  aId: number;
  bId: number;
  startA: Point;
  startB: Point;
  startTransform: OverlayTransform;
}

type Gesture = DragGesture | PinchGesture;

/**
 * The reference photo floating over the camera view.
 *
 * Structure:
 *   - a transparent layer covering the whole stage that listens for pointers,
 *     so one finger anywhere drags the overlay and two fingers anywhere pinch it
 *   - the image itself, positioned/sized from the transform (pointer-events off)
 *
 * Pointer Events give us mouse + touch + pen in one code path. Pointer capture
 * keeps a finger "connected" to the layer even if it slides off the stage.
 * All the math lives in lib/geometry.ts — this component only remembers where
 * each gesture started.
 */
export function ReferenceOverlay({
  image,
  stageWidth,
  stageHeight,
  transform,
  onTransformChange,
  opacity,
  visible,
}: ReferenceOverlayProps) {
  /** Where every finger currently down is, keyed by pointerId. */
  const pointers = useRef(new Map<number, Point>());
  /** Snapshot taken when the current gesture began. */
  const gesture = useRef<Gesture | null>(null);
  /** Always points at the newest committed transform, even if a render hasn't happened yet. */
  const transformRef = useRef(transform);
  useLayoutEffect(() => {
    transformRef.current = transform;
  }, [transform]);

  // If the overlay gets hidden mid-gesture, forget the fingers that were down.
  useEffect(() => {
    if (!visible) {
      pointers.current.clear();
      gesture.current = null;
    }
  }, [visible]);

  const beginGesture = () => {
    const entries = [...pointers.current.entries()];
    if (entries.length === 0) {
      gesture.current = null;
      return;
    }

    if (entries.length === 1) {
      const [pointerId, startPoint] = entries[0];
      gesture.current = {
        kind: 'drag',
        pointerId,
        startPoint,
        startTransform: transformRef.current,
      };
      return;
    }

    const [first, second] = entries;
    gesture.current = {
      kind: 'pinch',
      aId: first[0],
      bId: second[0],
      startA: first[1],
      startB: second[1],
      startTransform: transformRef.current,
    };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return; // left button only
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    beginGesture();
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    const current = gesture.current;
    if (!current) return;

    if (current.kind === 'drag') {
      if (current.pointerId !== event.pointerId) return;
      onTransformChange(
        dragTransform(
          current.startTransform,
          current.startPoint,
          { x: event.clientX, y: event.clientY },
          stageWidth,
          stageHeight,
        ),
      );
      return;
    }

    const a = pointers.current.get(current.aId);
    const b = pointers.current.get(current.bId);
    if (!a || !b) return;
    onTransformChange(
      pinchTransform(
        current.startTransform,
        { a: current.startA, b: current.startB },
        { a, b },
        stageWidth,
        stageHeight,
      ),
    );
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    // Re-anchor whatever is left: lifting one finger of a pinch continues as a drag.
    beginGesture();
  };

  if (!visible || stageWidth <= 0 || stageHeight <= 0) return null;

  const rect = overlayRect(transform, stageWidth, stageHeight, image.width, image.height);

  return (
    <div
      role="img"
      aria-label="Reference pose overlay. Drag to move it, pinch with two fingers to resize it, or use the overlay buttons below."
      className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={handlePointerEnd}
    >
      <div
        className="pointer-events-none absolute"
        style={{
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
          opacity,
          transform: transform.flipX ? 'scaleX(-1)' : undefined,
        }}
      >
        <img
          src={image.url}
          alt=""
          draggable={false}
          className="h-full w-full select-none"
          style={{ objectFit: 'fill' }}
        />
      </div>
    </div>
  );
}
