/**
 * Camera support checks + friendly error messages.
 *
 * `getUserMedia` rejects with a DOMException whose `name` tells us what went
 * wrong. Those names are cryptic, so we translate them into a small set of
 * error kinds that the UI knows how to display.
 */

export type CameraErrorKind =
  | 'denied'
  | 'no-camera'
  | 'busy'
  | 'insecure'
  | 'unsupported'
  | 'unknown';

export interface CameraErrorInfo {
  kind: CameraErrorKind;
  title: string;
  message: string;
  tips: string[];
}

/** Returns an error if this browser/context cannot use the camera at all. */
export function cameraSupportIssue(): CameraErrorInfo | null {
  if (!window.isSecureContext) {
    return {
      kind: 'insecure',
      title: 'A secure connection is needed',
      message:
        'Browsers only allow camera access over HTTPS. Open PoseMatch with an https:// address (localhost works on a computer).',
      tips: [
        'On a computer: open http://localhost:5173 — localhost counts as secure.',
        'On a phone: use the HTTPS dev link (npm run dev:https) or an HTTPS tunnel.',
      ],
    };
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    return {
      kind: 'unsupported',
      title: "This browser can't open the camera",
      message: 'PoseMatch uses your browser’s built-in camera API. Try the latest Chrome on Android or Safari on iPhone.',
      tips: [],
    };
  }

  return null;
}

/** Shown when a running camera stream ends unexpectedly (unplugged, taken by the OS). */
export function cameraDisconnectedError(): CameraErrorInfo {
  return {
    kind: 'no-camera',
    title: 'Camera disconnected',
    message: 'The camera stopped while PoseMatch was using it. It may have been unplugged or taken by another app.',
    tips: ['Reconnect the camera or close other camera apps.', 'Then tap Try Again to reopen the preview.'],
  };
}

/** Turns whatever getUserMedia threw into a message a human can act on. */
export function describeCameraError(error: unknown): CameraErrorInfo {
  const name = error instanceof DOMException ? error.name : '';

  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return {
        kind: 'denied',
        title: 'Camera access is blocked',
        message: 'PoseMatch needs your camera to show the live preview. Nothing is recorded until you press the shutter.',
        tips: [
          'Android Chrome: tap the settings icon in the address bar → Permissions → Camera → Allow, then reload.',
          'iPhone Safari: tap the page menu in the address bar → Website Settings → Camera → Allow, then reload.',
          'Installed to your Home Screen: Settings → Privacy & Security → Camera → turn on PoseMatch.',
        ],
      };

    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return {
        kind: 'no-camera',
        title: 'No camera found',
        message: "We couldn't find a camera on this device. Try on your phone, or connect a webcam.",
        tips: [
          'Check that a privacy switch or physical cover is not blocking the camera.',
          'On a computer: plug in a webcam, then tap Try Again.',
        ],
      };

    case 'NotReadableError':
    case 'TrackStartError':
      return {
        kind: 'busy',
        title: 'Camera is already in use',
        message: 'Another app or browser tab is using the camera right now.',
        tips: [
          'Close video calls or other camera tabs, then tap Try Again.',
          'If nothing else is open, restart your browser.',
        ],
      };

    case 'AbortError':
      return {
        kind: 'unknown',
        title: 'The camera took too long to start',
        message: 'Tap Try Again — if it keeps happening, reload the page.',
        tips: [],
      };

    default:
      return {
        kind: 'unknown',
        title: "Camera couldn't start",
        message: 'Something got in the way. Tap Try Again — if it keeps happening, reload the page.',
        tips: [],
      };
  }
}
