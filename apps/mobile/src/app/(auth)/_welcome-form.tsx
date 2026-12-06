import { useEffect, useRef, useState } from 'react';
import { BRAND } from '@renoroute/shared/config/brand';
import type { AppLocale } from '@renoroute/shared/i18n';
import {
  WEB_WELCOME_CTA_MAX_WIDTH,
  WEB_WELCOME_CTA_MIN_WIDTH,
} from '@renoroute/shared/layout/breakpoints';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutUp,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import {
  clampOnboardingStep,
  nextOnboardingStep,
  ONBOARDING_STEPS,
  onboardingEnterDelay,
  onboardingMotion,
  onboardingStepKeys,
} from '@/features/onboarding/onboarding';
import { useBreakpoint } from '@/lib/layout/use-breakpoint';
import { setAppLocale } from '@/lib/locale-preference';
import { colors } from '@/theme/tokens';

const locales = ['fr', 'en'] as const satisfies readonly AppLocale[];

const easeOut = Easing.bezier(0.22, 1, 0.36, 1);

export function WelcomeScreen({
  reduceMotion,
  voiceEnabled,
  onStart,
  onSkip,
  onToggleVoice,
  onStepChange,
  onPressFeedback,
}: {
  reduceMotion: boolean;
  voiceEnabled: boolean;
  onStart: () => void;
  onSkip: () => void;
  onToggleVoice: () => void;
  onStepChange?: (step: number) => void;
  onPressFeedback?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { useDesktopLayout, useWideLayout } = useBreakpoint();
  const current = i18n.resolvedLanguage === 'en' ? 'en' : 'fr';
  const motion = onboardingMotion(reduceMotion);
  const [step, setStep] = useState(0);
  const swipeX = useRef(0);
  const progress = useSharedValue(0);
  const press = useSharedValue(1);
  const nextPress = useSharedValue(1);
  const localeSlide = useSharedValue(current === 'en' ? 1 : 0);
  const voicePulse = useSharedValue(1);
  const keys = onboardingStepKeys(ONBOARDING_STEPS[step] ?? 'describe');

  useEffect(() => {
    progress.value = motion.premium
      ? withTiming(step, { duration: motion.durationMs, easing: easeOut })
      : step;
  }, [motion.durationMs, motion.premium, progress, step]);

  useEffect(() => {
    localeSlide.value = withTiming(current === 'en' ? 1 : 0, {
      duration: motion.durationMs,
      easing: easeOut,
    });
  }, [current, localeSlide, motion.durationMs]);

  useEffect(() => {
    voicePulse.value =
      voiceEnabled && motion.premium ? withSpring(1.06) : withTiming(1, { duration: 160 });
  }, [motion.premium, voiceEnabled, voicePulse]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        go(step + 1);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        go(step - 1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        go(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        go(ONBOARDING_STEPS.length - 1);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- go closes over step intentionally
  }, [step]);

  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: press.value }],
  }));
  const nextPressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: nextPress.value }],
  }));

  function scalePress(value: { value: number }, down: boolean) {
    value.value = motion.premium && down ? withSpring(0.96) : withSpring(1);
  }
  const localeIndicator = useAnimatedStyle(() => ({
    transform: [{ translateX: localeSlide.value * 104 }],
  }));
  const voiceStyle = useAnimatedStyle(() => ({
    transform: [{ scale: voicePulse.value }],
  }));

  function go(next: number) {
    const clamped = clampOnboardingStep(next);
    setStep(clamped);
    onStepChange?.(clamped);
    onPressFeedback?.();
  }

  function enter(index: number) {
    const delay = onboardingEnterDelay(reduceMotion, index);
    return motion.premium
      ? FadeInDown.duration(motion.durationMs).delay(delay).easing(easeOut)
      : FadeIn.duration(motion.durationMs);
  }

  const localeToggle = (
    <View className="relative h-12 w-[216px] flex-row rounded-full border border-neutral-400 bg-surface p-1">
      <Animated.View
        className="absolute top-1 h-10 w-[104px] rounded-full bg-primary-700"
        style={localeIndicator}
      />
      {locales.map((locale) => {
        const selected = current === locale;
        return (
          <Pressable
            accessibilityLabel={t(`locale.${locale}`)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            className="z-10 h-10 w-[104px] items-center justify-center"
            key={locale}
            onPress={() => {
              onPressFeedback?.();
              void setAppLocale(locale);
            }}
            testID={`locale-${locale}`}
          >
            <Text
              className={
                selected
                  ? 'font-inter-semibold text-button text-surface'
                  : 'font-inter-semibold text-button text-neutral-900'
              }
            >
              {t(`locale.${locale}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const voiceToggle = (
    <Animated.View style={voiceStyle}>
      <Pressable
        accessibilityLabel={voiceEnabled ? t('onboarding.voiceOff') : t('onboarding.voiceOn')}
        accessibilityRole="button"
        accessibilityState={{ selected: voiceEnabled }}
        className={`min-h-12 items-center justify-center self-start rounded-full px-4 ${
          voiceEnabled ? 'bg-primary-700' : 'border border-neutral-400 bg-surface'
        }`}
        onPress={() => {
          onPressFeedback?.();
          onToggleVoice();
        }}
        testID="onboarding-voice"
      >
        <Text
          className={
            voiceEnabled
              ? 'font-inter-semibold text-button text-surface'
              : 'font-inter-semibold text-button text-neutral-900'
          }
        >
          {voiceEnabled ? t('onboarding.voiceOff') : t('onboarding.voiceOn')}
        </Text>
      </Pressable>
    </Animated.View>
  );

  const skipLink = (
    <Pressable
      accessibilityLabel={t('onboarding.skip')}
      accessibilityRole="button"
      className="min-h-12 min-w-[44px] items-center justify-center px-3"
      onPress={onSkip}
      testID="onboarding-skip"
    >
      <Text className="font-inter-semibold text-button text-primary-700">
        {t('onboarding.skip')}
      </Text>
    </Pressable>
  );

  const accountLink = (
    <Pressable
      accessibilityLabel={t('auth.alreadyHaveAccount')}
      accessibilityRole="link"
      className="min-h-12 items-center justify-center px-3"
      onPress={onStart}
      testID="welcome-account-link"
    >
      <Text className="font-inter text-body text-primary-700">{t('auth.alreadyHaveAccount')}</Text>
    </Pressable>
  );

  const copyBlock = (
    <>
      <Animated.View entering={enter(1)}>
        <Text className="font-inter text-caption text-primary-700">{t('onboarding.eyebrow')}</Text>
        <Text accessibilityRole="header" className="font-display text-h1 text-neutral-900">
          {BRAND.name}
        </Text>
        <Text className="mt-1 font-display text-h2 text-neutral-900">
          {t('onboarding.heroTitle')}
        </Text>
      </Animated.View>
      <Animated.View entering={enter(2)}>
        <Text className="font-inter text-body text-neutral-900">
          {t('onboarding.valuePromise')}
        </Text>
      </Animated.View>
    </>
  );

  const stepBlock = (
    <View
      onTouchEnd={(event) => {
        const delta = event.nativeEvent.pageX - swipeX.current;
        if (delta < -48) {
          go(step + 1);
        } else if (delta > 48) {
          go(step - 1);
        }
      }}
      onTouchStart={(event) => {
        swipeX.current = event.nativeEvent.pageX;
      }}
    >
      {!useWideLayout ? (
        <OnboardingArt
          large={useDesktopLayout}
          progress={progress}
          reduceMotion={reduceMotion}
          step={step}
        />
      ) : null}
      <Animated.View
        entering={
          motion.premium
            ? FadeInDown.duration(motion.durationMs).easing(easeOut)
            : FadeIn.duration(motion.durationMs)
        }
        exiting={motion.premium ? FadeOutUp.duration(180) : FadeOut.duration(120)}
        key={step}
        testID={`onboarding-step-${step}`}
      >
        <Text className="mt-3 font-display text-h2 text-neutral-900">{t(keys.title)}</Text>
        <Text className="mt-2 font-inter text-body text-neutral-900">{t(keys.body)}</Text>
      </Animated.View>
    </View>
  );

  const dots = (
    <Animated.View
      accessibilityLabel={t('onboarding.stepLabel', {
        current: step + 1,
        total: ONBOARDING_STEPS.length,
      })}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 1, max: ONBOARDING_STEPS.length, now: step + 1 }}
      className="flex-row items-center gap-2"
      entering={enter(4)}
      testID="onboarding-dots"
    >
      {ONBOARDING_STEPS.map((id, index) => (
        <ProgressDot
          index={index}
          key={id}
          onSelect={() => go(index)}
          progress={progress}
          selected={index === step}
        />
      ))}
    </Animated.View>
  );

  const ctaWideStyle = useWideLayout
    ? {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: WEB_WELCOME_CTA_MIN_WIDTH,
        minWidth: WEB_WELCOME_CTA_MIN_WIDTH,
        maxWidth: WEB_WELCOME_CTA_MAX_WIDTH,
      }
    : undefined;

  const actions = (
    <View className={useWideLayout ? 'w-full flex-row flex-wrap gap-3' : 'gap-3'}>
      {nextOnboardingStep(step) !== 'done' ? (
        <Animated.View
          className={useWideLayout ? 'w-full' : undefined}
          entering={enter(5)}
          style={[nextPressStyle, ctaWideStyle]}
        >
          <Pressable
            accessibilityLabel={t('onboarding.next')}
            accessibilityRole="button"
            className="rr-btn-secondary min-h-12 w-full items-center justify-center rounded-lg border border-neutral-400 bg-surface px-4"
            onPress={() => go(step + 1)}
            onPressIn={() => scalePress(nextPress, true)}
            onPressOut={() => scalePress(nextPress, false)}
            testID="onboarding-next"
          >
            <Text className="font-inter-semibold text-button text-neutral-900">
              {t('onboarding.next')}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}
      <Animated.View
        className={useWideLayout ? 'w-full' : undefined}
        entering={enter(6)}
        style={[pressStyle, ctaWideStyle]}
      >
        <Pressable
          accessibilityLabel={t('auth.start')}
          accessibilityRole="button"
          className="rr-btn-primary min-h-14 w-full items-center justify-center rounded-lg bg-primary-700 px-4"
          onPress={onStart}
          onPressIn={() => scalePress(press, true)}
          onPressOut={() => scalePress(press, false)}
          testID="auth-start"
        >
          <Text className="font-inter-semibold text-button text-surface">{t('auth.start')}</Text>
        </Pressable>
      </Animated.View>
      {!useDesktopLayout ? (
        <Animated.View entering={enter(7)}>
          {accountLink}
          <Text className="text-center font-inter text-caption text-neutral-600">
            {t('legal.notAffiliatedNational')}
          </Text>
        </Animated.View>
      ) : null}
    </View>
  );

  const disclaimer = (
    <Text
      className={`font-inter text-caption text-neutral-600 ${useDesktopLayout ? 'text-center' : 'text-center'}`}
      testID="welcome-disclaimer"
    >
      {t('legal.notAffiliatedNational')}
    </Text>
  );

  if (useDesktopLayout) {
    return (
      <ScrollView
        className="flex-1 bg-background"
        contentContainerClassName="grow py-6"
        testID={reduceMotion ? 'onboarding-motion-reduced' : 'onboarding-motion-full'}
      >
        <View className="gap-8" testID="app-ready">
          <Animated.View
            className="flex-row flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4"
            entering={enter(0)}
            testID="welcome-desktop-nav"
          >
            <Text className="font-display text-h2 text-neutral-900">{BRAND.name}</Text>
            <View className="flex-row flex-wrap items-center gap-3">
              {localeToggle}
              {voiceToggle}
              {accountLink}
              {skipLink}
            </View>
          </Animated.View>

          {useWideLayout ? (
            <View className="flex-row items-start gap-10">
              <View className="min-w-[280px] max-w-xl flex-1 gap-4">
                {copyBlock}
                {stepBlock}
                {dots}
                {actions}
              </View>
              <View className="min-w-[320px] flex-1 pt-2">
                <OnboardingArt large progress={progress} reduceMotion={reduceMotion} step={step} />
              </View>
            </View>
          ) : (
            <View className="w-full max-w-[640px] gap-4 self-center">
              {copyBlock}
              {stepBlock}
              {dots}
              {actions}
            </View>
          )}

          {disclaimer}
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="flex-grow justify-between px-4 py-6"
      testID={reduceMotion ? 'onboarding-motion-reduced' : 'onboarding-motion-full'}
    >
      <View className="flex-1 justify-between" testID="app-ready">
        <View className="gap-4">
          <Animated.View className="gap-2" entering={enter(0)}>
            <View className="flex-row items-center justify-between">
              {localeToggle}
              {skipLink}
            </View>
            {voiceToggle}
          </Animated.View>
          {copyBlock}
          {stepBlock}
          {dots}
        </View>
        {actions}
      </View>
    </ScrollView>
  );
}

function ProgressDot({
  index,
  progress,
  selected,
  onSelect,
}: {
  index: number;
  progress: { value: number };
  selected: boolean;
  onSelect: () => void;
}) {
  const style = useAnimatedStyle(() => ({
    width: interpolate(progress.value, [index - 1, index, index + 1], [8, 32, 8], 'clamp'),
    opacity: interpolate(progress.value, [index - 1, index, index + 1], [0.35, 1, 0.35], 'clamp'),
  }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className="min-h-11 min-w-11 items-center justify-center"
      hitSlop={4}
      onPress={onSelect}
      testID={`onboarding-dot-${index}`}
    >
      <Animated.View className="h-2 rounded-full bg-primary-700" style={style} />
    </Pressable>
  );
}

function OnboardingArt({
  step,
  progress,
  reduceMotion,
  large = false,
}: {
  step: number;
  progress: { value: number };
  reduceMotion: boolean;
  large?: boolean;
}) {
  const motion = onboardingMotion(reduceMotion);
  const useNativeParallax = Platform.OS !== 'web' && motion.premium;
  const back = useAnimatedStyle(() => ({
    transform: useNativeParallax
      ? [{ translateX: interpolate(progress.value, [0, 3], [motion.parallax, -motion.parallax]) }]
      : [],
  }));
  const mid = useAnimatedStyle(() => ({
    transform: useNativeParallax
      ? [
          {
            translateX: interpolate(
              progress.value,
              [0, 3],
              [motion.parallax * 0.55, -motion.parallax * 0.55],
            ),
          },
        ]
      : [],
  }));
  const front = useAnimatedStyle(() => ({
    transform: useNativeParallax
      ? [
          {
            translateX: interpolate(
              progress.value,
              [0, 3],
              [motion.parallax * 0.2, -motion.parallax * 0.2],
            ),
          },
          {
            scale: interpolate(progress.value, [step - 1, step, step + 1], [0.92, 1, 0.92], 'clamp'),
          },
        ]
      : [],
  }));

  const mintPos = large ? artStyles.mintPosLarge : artStyles.mintPos;
  const sandPos = large ? artStyles.sandPosLarge : artStyles.sandPos;
  const forestPos = large ? artStyles.forestPosLarge : artStyles.forestPos;
  const mintFill = large ? artStyles.mintFillLarge : artStyles.mintFill;
  const sandFill = large ? artStyles.sandFillLarge : artStyles.sandFill;
  const forestFill = large ? artStyles.forestFillLarge : artStyles.forestFill;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[artStyles.frame, large ? artStyles.frameLarge : artStyles.frameCompact]}
      testID="onboarding-art"
    >
      {useNativeParallax ? (
        <>
          <Animated.View style={[mintPos, back]}>
            <View style={mintFill} />
          </Animated.View>
          <Animated.View style={[sandPos, mid]}>
            <View style={sandFill} />
          </Animated.View>
          <Animated.View style={[forestPos, front]}>
            <View style={forestFill} />
          </Animated.View>
        </>
      ) : (
        <>
          <View style={[mintPos, mintFill]} />
          <View style={[sandPos, sandFill]} />
          <View style={[forestPos, forestFill]} />
        </>
      )}
    </View>
  );
}

const artStyles = StyleSheet.create({
  frame: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: colors.primary[50],
  },
  frameCompact: { height: 128 },
  frameLarge: { height: 288 },
  mintPos: { position: 'absolute', left: -24, top: 24 },
  mintPosLarge: { position: 'absolute', left: -16, top: 40 },
  mintFill: {
    height: 96,
    width: 96,
    borderRadius: 9999,
    backgroundColor: colors.mint[200],
  },
  mintFillLarge: {
    height: 192,
    width: 192,
    borderRadius: 9999,
    backgroundColor: colors.mint[200],
  },
  sandPos: { position: 'absolute', right: 16, top: 16 },
  sandPosLarge: { position: 'absolute', right: 32, top: 32 },
  sandFill: {
    height: 64,
    width: 64,
    borderRadius: 16,
    backgroundColor: colors.accent[100],
  },
  sandFillLarge: {
    height: 128,
    width: 128,
    borderRadius: 16,
    backgroundColor: colors.accent[100],
  },
  forestPos: { position: 'absolute', bottom: 20, left: 40 },
  forestPosLarge: { position: 'absolute', bottom: 40, left: 64 },
  forestFill: {
    height: 56,
    width: 80,
    borderRadius: 16,
    backgroundColor: colors.primary[700],
  },
  forestFillLarge: {
    height: 112,
    width: 160,
    borderRadius: 16,
    backgroundColor: colors.primary[700],
  },
});
