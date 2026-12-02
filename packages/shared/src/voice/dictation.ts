export type DictationPhase =
  | 'idle'
  | 'asking_permission'
  | 'recording'
  | 'uploading'
  | 'transcribing'
  | 'done'
  | 'error'
  | 'denied'
  | 'too_long'
  | 'too_short';

export type DictationEvent =
  | { type: 'ask' }
  | { type: 'allow' }
  | { type: 'deny' }
  | { type: 'tick'; seconds: number }
  | { type: 'stop'; seconds: number }
  | { type: 'uploaded' }
  | { type: 'transcript' }
  | { type: 'fail' }
  | { type: 'reset' };

export function reduceDictation(phase: DictationPhase, event: DictationEvent): DictationPhase {
  if (event.type === 'reset') {
    return 'idle';
  }
  if (event.type === 'ask' && phase === 'idle') {
    return 'asking_permission';
  }
  if (event.type === 'deny') {
    return 'denied';
  }
  if (event.type === 'allow' && phase === 'asking_permission') {
    return 'recording';
  }
  if (event.type === 'tick' && phase === 'recording' && event.seconds >= 120) {
    return 'too_long';
  }
  if (event.type === 'stop' && phase === 'recording') {
    return event.seconds < 1 ? 'too_short' : 'uploading';
  }
  if (event.type === 'uploaded' && phase === 'uploading') {
    return 'transcribing';
  }
  if (event.type === 'transcript' && phase === 'transcribing') {
    return 'done';
  }
  if (event.type === 'fail') {
    return 'error';
  }
  return phase;
}

export function appendTranscript(current: string, addition: string): string {
  const next = addition.trim();
  if (next.length === 0) {
    return current;
  }
  return current.trim().length === 0 ? next : `${current.trim()} ${next}`;
}

export function resolveVoiceLocale(
  preference: 'auto' | 'fr' | 'en',
  appLocale: 'fr' | 'en',
): 'fr' | 'en' {
  return preference === 'auto' ? appLocale : preference;
}
