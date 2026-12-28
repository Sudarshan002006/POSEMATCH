import { describe, expect, it } from 'vitest';
import { cameraDisconnectedError, describeCameraError, type CameraErrorKind } from './cameraSupport';

const kindOf = (name: string): CameraErrorKind => describeCameraError(new DOMException('test', name)).kind;

describe('describeCameraError', () => {
  it('maps permission errors to a denied message with actionable tips', () => {
    const info = describeCameraError(new DOMException('denied', 'NotAllowedError'));
    expect(info.kind).toBe('denied');
    expect(info.tips.length).toBeGreaterThan(0);
    expect(kindOf('PermissionDeniedError')).toBe('denied');
    expect(kindOf('SecurityError')).toBe('denied');
  });

  it('maps missing / overconstrained cameras, busy cameras and odd failures', () => {
    expect(kindOf('NotFoundError')).toBe('no-camera');
    expect(kindOf('DevicesNotFoundError')).toBe('no-camera');
    expect(kindOf('OverconstrainedError')).toBe('no-camera');
    expect(kindOf('NotReadableError')).toBe('busy');
    expect(kindOf('TrackStartError')).toBe('busy');
    expect(kindOf('AbortError')).toBe('unknown');
    expect(kindOf('SomethingElse')).toBe('unknown');
    expect(describeCameraError(new Error('plain error')).kind).toBe('unknown');
  });

  it('describes an unexpectedly disconnected camera as retryable', () => {
    const info = cameraDisconnectedError();
    expect(info.kind).toBe('no-camera');
    expect(info.title).toBe('Camera disconnected');
    expect(info.tips.length).toBeGreaterThan(0);
  });
});
