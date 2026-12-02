export type WebRecording = {
  blob: Blob;
  mimeType: string;
  extension: string;
  durationSeconds: number;
};

const CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'] as const;

export function isWebRecordingSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  if (!window.isSecureContext) {
    return false;
  }
  return Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';
}

export function pickWebMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') {
    return null;
  }
  for (const candidate of CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return '';
}

export type WebRecorderSession = {
  stop: () => Promise<WebRecording>;
};

export async function startWebRecorder(): Promise<WebRecorderSession | null> {
  if (!isWebRecordingSupported()) {
    return null;
  }
  const mimeType = pickWebMimeType();
  if (mimeType === null) {
    return null;
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const chunks: BlobPart[] = [];
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  const started = Date.now();
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) {
      chunks.push(event.data);
    }
  };
  recorder.start(250);
  return {
    async stop() {
      const blob = await new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
        };
        if (recorder.state === 'recording') {
          recorder.stop();
        } else {
          resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
        }
      });
      stream.getTracks().forEach((track) => track.stop());
      const type = (recorder.mimeType || blob.type || 'audio/webm').split(';')[0] ?? 'audio/webm';
      return {
        blob,
        mimeType: type,
        extension: type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm',
        durationSeconds: Math.max(0, Math.round((Date.now() - started) / 1000)),
      };
    },
  };
}
