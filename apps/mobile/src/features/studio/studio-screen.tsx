import {
  advanceToQuestions,
  chooseRoom,
  initialStudioMachine,
  setBrief,
  setImageCount,
  showResults,
  skipQuestions,
  type GenerationSound,
} from '@renoroute/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import {
  pollStudioUntilDone,
  type StudioClient,
  type StudioImage,
  type StudioQuestion,
} from '@/features/studio/studio-client';
import { playGenerationSound, unlockGenerationAudio } from '@/features/sound/play-generation-sound';

const ROOMS = ['kitchen', 'bathroom', 'living_room', 'bedroom', 'exterior', 'other'] as const;

export type { StudioClient };

export function StudioScreen({
  photos,
  locale,
  client,
  voiceEnabled = false,
  generationSound = 'tone_1',
  onBuyCredits,
  onDictation,
  readAloudSlot,
  autoRead = false,
  onToggleAutoRead,
}: {
  photos: { id: string; label: string }[];
  locale: 'fr' | 'en';
  client: StudioClient;
  voiceEnabled?: boolean;
  generationSound?: GenerationSound;
  onBuyCredits?: () => void;
  onDictation?: (onTranscript: (text: string) => void) => ReactNode;
  readAloudSlot?: (questionId: string, text: string, isFirst?: boolean) => ReactNode;
  autoRead?: boolean;
  onToggleAutoRead?: () => void;
}) {
  const { t } = useTranslation();
  const [state, setState] = useState(initialStudioMachine());
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState('');
  const [questions, setQuestions] = useState<StudioQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [images, setImages] = useState<StudioImage[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const abortRef = useRef({ aborted: false });
  const roomKey = {
    kitchen: 'studio.rooms.kitchen',
    bathroom: 'studio.rooms.bathroom',
    living_room: 'studio.rooms.livingRoom',
    bedroom: 'studio.rooms.bedroom',
    exterior: 'studio.rooms.exterior',
    other: 'studio.rooms.other',
  } as const;

  useEffect(() => {
    const signal = abortRef.current;
    return () => {
      signal.aborted = true;
    };
  }, []);

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-4 px-4 pb-8 pt-6"
      testID="studio-screen"
    >
      <Text accessibilityRole="header" className="font-display-semibold text-h2 text-neutral-900">
        {t('studio.title')}
      </Text>
      {balance !== null ? (
        <Text className="font-inter text-body text-neutral-700">
          {t('studio.balance', { count: balance })}
        </Text>
      ) : null}
      {state.phase === 'room' ? (
        <View className="gap-3">
          <Text className="font-inter text-body text-neutral-900">{t('studio.room')}</Text>
          {ROOMS.map((room) => (
            <Pressable
              accessibilityRole="button"
              className="min-h-12 justify-center rounded-lg bg-surface px-4"
              key={room}
              onPress={() => setState((current) => ({ ...current, room }))}
              testID={`studio-room-${room}`}
            >
              <Text className="font-inter text-body text-neutral-900">{t(roomKey[room])}</Text>
            </Pressable>
          ))}
          <Text className="font-inter text-body text-neutral-700">{t('studio.photos')}</Text>
          {photos.map((photo) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: selectedPhotoId === photo.id }}
              className={`min-h-12 justify-center rounded-lg border px-4 ${
                selectedPhotoId === photo.id
                  ? 'border-primary-700 bg-primary-50'
                  : 'border-neutral-300'
              }`}
              key={photo.id}
              testID={`studio-photo-${photo.id}`}
              onPress={() => setSelectedPhotoId(photo.id)}
            >
              <Text className="font-inter text-body text-neutral-900">{photo.label}</Text>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            className="min-h-12 items-center justify-center rounded-lg bg-primary-700 px-4"
            onPress={() => {
              if (!selectedPhotoId) {
                return;
              }
              setState((current) => chooseRoom(current, current.room ?? '', [selectedPhotoId]));
            }}
            testID="studio-continue"
          >
            <Text className="font-inter-semibold text-button text-surface">
              {t('studio.continue')}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {state.phase === 'describe' ? (
        <View className="gap-3">
          <Text className="font-inter text-body text-neutral-900">{t('studio.describeTitle')}</Text>
          <TextInput
            accessibilityLabel={t('studio.describeTitle')}
            className="min-h-12 rounded-lg border border-neutral-300 px-3 font-inter text-body text-neutral-900"
            onChangeText={(value) => setState((current) => setBrief(current, value))}
            placeholder={t('studio.describePlaceholder')}
            value={state.brief}
            testID="studio-brief"
          />
          {voiceEnabled && onDictation
            ? onDictation((text) =>
                setState((current) => setBrief(current, `${current.brief} ${text}`.trim())),
              )
            : null}
          <Pressable
            accessibilityRole="button"
            className="min-h-12 items-center justify-center rounded-lg bg-primary-700 px-4"
            onPress={() => {
              void client
                .start({
                  room: state.room ?? '',
                  photoIds: state.photoIds,
                  brief: state.brief,
                  locale,
                  homeId: '',
                })
                .then((result) => {
                  if (!result.ok) {
                    setReason(result.reason);
                    return;
                  }
                  setSessionId(result.sessionId);
                  setQuestions(result.questions);
                  setState((current) => advanceToQuestions(current));
                });
            }}
            testID="studio-ask"
          >
            <Text className="font-inter-semibold text-button text-surface">
              {t('studio.continue')}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {state.phase === 'questions' ? (
        <View className="gap-3">
          <Text className="font-inter text-body text-neutral-900">
            {t('studio.questionsTitle')}
          </Text>
          {voiceEnabled && onToggleAutoRead ? (
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: autoRead }}
              className="min-h-12 justify-center rounded-lg bg-surface px-4"
              onPress={onToggleAutoRead}
              testID="studio-auto-read"
            >
              <Text className="font-inter text-body text-neutral-900">{t('voice.autoRead')}</Text>
            </Pressable>
          ) : null}
          {questions.map((question, index) => (
            <View className="gap-2" key={question.id}>
              <Text className="font-inter text-body text-neutral-900">{question.text}</Text>
              {voiceEnabled && readAloudSlot
                ? readAloudSlot(question.id, question.text, index === 0)
                : null}
              <View className="flex-row flex-wrap gap-2">
                {(question.options ?? []).map((option) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: answers[question.id] === option }}
                    className={`min-h-11 items-center justify-center rounded-lg px-3 ${
                      answers[question.id] === option ? 'bg-primary-700' : 'bg-surface'
                    }`}
                    key={option}
                    onPress={() => setAnswers((current) => ({ ...current, [question.id]: option }))}
                    testID={`studio-option-${question.id}-${option}`}
                  >
                    <Text
                      className={`font-inter text-body ${
                        answers[question.id] === option ? 'text-white' : 'text-neutral-900'
                      }`}
                    >
                      {option}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                accessibilityLabel={t('studio.freeAnswer')}
                className="min-h-12 rounded-lg border border-neutral-300 px-3 font-inter text-body text-neutral-900"
                maxLength={140}
                onChangeText={(value) =>
                  setAnswers((current) => ({ ...current, [question.id]: value.slice(0, 140) }))
                }
                placeholder={t('studio.freeAnswer')}
                testID={`studio-answer-${question.id}`}
                value={
                  (question.options ?? []).includes(answers[question.id] ?? '')
                    ? ''
                    : (answers[question.id] ?? '')
                }
              />
              {voiceEnabled && onDictation
                ? onDictation((text) =>
                    setAnswers((current) => ({
                      ...current,
                      [question.id]: `${current[question.id] ?? ''} ${text}`.trim().slice(0, 140),
                    })),
                  )
                : null}
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            className="min-h-12 items-center justify-center rounded-lg bg-surface px-4"
            onPress={() => setState((current) => skipQuestions(current))}
            testID="studio-skip"
          >
            <Text className="font-inter text-body text-neutral-900">{t('studio.skip')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            className="min-h-12 items-center justify-center rounded-lg bg-primary-700 px-4"
            onPress={() => {
              unlockGenerationAudio();
              const id = requestId ?? `${Date.now()}`;
              setRequestId(id);
              const photoId = selectedPhotoId ?? state.photoIds[0] ?? '';
              void (async () => {
                const answerPayload = Object.entries(answers)
                  .filter(([, value]) => value.trim().length > 0)
                  .map(([questionId, value]) => ({
                    questionId,
                    value: value.trim().slice(0, 140),
                  }));
                if (answerPayload.length > 0) {
                  const answered = await client.answer({ sessionId, answers: answerPayload });
                  if (!answered.ok) {
                    setReason(answered.reason);
                    return;
                  }
                }
                const result = await client.generate({
                  sessionId,
                  imageCount: state.imageCount,
                  clientRequestId: id,
                  photoId,
                });
                if (!result.ok) {
                  setReason(result.reason);
                  if (result.reason === 'insufficient_credits') {
                    setBalance(0);
                  }
                  return;
                }
                setImages(result.images);
                setBalance(result.balance);
                setState((current) => showResults(current));
                abortRef.current.aborted = false;
                const done = await pollStudioUntilDone(client, sessionId, {
                  signal: abortRef.current,
                  onUpdate: (nextImages, nextBalance) => {
                    setImages(nextImages);
                    setBalance(nextBalance);
                  },
                });
                if (done) {
                  setImages(done.images);
                  setBalance(done.balance);
                  if (done.images.some((image) => image.status === 'succeeded')) {
                    void playGenerationSound(generationSound, {
                      unlocked: true,
                      locale,
                    });
                  }
                }
              })();
            }}
            testID="studio-generate"
          >
            <Text className="font-inter-semibold text-button text-surface">
              {t('studio.generate')}
            </Text>
          </Pressable>
          <View className="flex-row gap-2">
            {[1, 2, 3].map((count) => (
              <Pressable
                accessibilityRole="button"
                className="min-h-12 min-w-12 items-center justify-center rounded-lg bg-surface"
                key={count}
                onPress={() => setState((current) => setImageCount(current, count))}
              >
                <Text className="font-inter text-body text-neutral-900">{count}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {state.phase === 'results' ? (
        <View className="gap-3">
          {images.map((image) => (
            <View
              className="gap-2 rounded-lg bg-surface p-4"
              key={image.id}
              testID={`studio-image-${image.id}`}
            >
              <Text className="font-inter text-caption text-neutral-700">
                {t('studio.inspirationCaption')}
              </Text>
              {image.status === 'succeeded' && image.signedUrl ? (
                <Image
                  accessibilityIgnoresInvertColors
                  className="h-48 w-full rounded-lg"
                  resizeMode="cover"
                  source={{ uri: image.signedUrl }}
                  testID={`studio-image-uri-${image.id}`}
                />
              ) : (
                <Text className="font-inter text-body text-neutral-900">
                  {image.status === 'refunded'
                    ? t('studio.noCreditUsed')
                    : image.status === 'failed'
                      ? t('studio.failed')
                      : t('studio.loading')}
                </Text>
              )}
              {image.status === 'succeeded' ? (
                <Pressable
                  accessibilityRole="button"
                  className="min-h-12 justify-center"
                  onPress={() => {
                    void client.select(sessionId, image.id);
                  }}
                  testID={`studio-select-${image.id}`}
                >
                  <Text className="font-inter-semibold text-body text-primary-700">
                    {t('studio.select')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            className="min-h-12 items-center justify-center rounded-lg bg-primary-700 px-4"
            onPress={() => onBuyCredits?.()}
            testID="studio-buy"
          >
            <Text className="font-inter-semibold text-button text-surface">
              {t('studio.generateMore')}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {reason ? (
        <Text className="font-inter text-body text-neutral-900" testID="studio-reason">
          {t(`studio.reasons.${reason}`, { defaultValue: t('studio.reasons.error') })}
        </Text>
      ) : null}
    </ScrollView>
  );
}
