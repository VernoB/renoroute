import { useRef, useState } from 'react';

import { VoiceNoteCard } from './voice-note-card';
import { isVoiceTooLong, startVoiceSession, stopVoiceSession } from './voice-note-session';
import { isWebRecordingSupported, startWebRecorder, type WebRecorderSession } from './web-recorder';

export type VoiceNoteRecorderProps = {
  transcript: string;
  onTranscriptChange: (value: string) => void;
  onRecorded?: (input: { uri: string; durationSeconds: number }) => void;
};

/** Web implementation using MediaRecorder — no expo-audio import. */
export function VoiceNoteRecorder({
  transcript,
  onTranscriptChange,
  onRecorded,
}: VoiceNoteRecorderProps) {
  const sessionRef = useRef<WebRecorderSession | null>(null);
  const [recording, setRecording] = useState(false);
  const [tooLong, setTooLong] = useState(false);
  const [error, setError] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);

  return (
    <VoiceNoteCard
      error={error}
      onDelete={() => onTranscriptChange('')}
      onRecord={() => {
        void begin();
      }}
      onStop={() => {
        void finish();
      }}
      onTranscriptChange={onTranscriptChange}
      recording={recording}
      tooLong={tooLong}
      transcript={transcript}
    />
  );

  async function begin() {
    setError(false);
    setTooLong(false);
    if (!isWebRecordingSupported()) {
      setError(true);
      return;
    }
    try {
      const session = await startWebRecorder();
      if (!session) {
        setError(true);
        return;
      }
      sessionRef.current = session;
      setStartedAt(startVoiceSession(Date.now()).startedAt);
      setRecording(true);
    } catch {
      setError(true);
    }
  }

  async function finish() {
    const session = sessionRef.current;
    sessionRef.current = null;
    if (!session) {
      setRecording(false);
      setStartedAt(null);
      setError(true);
      return;
    }
    try {
      const result = await session.stop();
      const uri = URL.createObjectURL(result.blob);
      const stopped = stopVoiceSession(
        { recording: true, startedAt, durationSeconds: 0, uri: null },
        Date.now(),
        uri,
      );
      setRecording(false);
      setStartedAt(null);
      if (isVoiceTooLong(stopped.durationSeconds || result.durationSeconds)) {
        setTooLong(true);
        return;
      }
      onRecorded?.({
        uri,
        durationSeconds: stopped.durationSeconds || result.durationSeconds,
      });
    } catch {
      setRecording(false);
      setStartedAt(null);
      setError(true);
    }
  }
}
