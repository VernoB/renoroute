import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '@/theme/tokens';

const ease = Easing.bezier(0.22, 1, 0.36, 1);

/** Soft shapes shared with the welcome screen. Hidden from assistive tech. */
export function AuthBackdrop() {
  const reduceMotion = useReducedMotion();
  const drift = useSharedValue(0);
  const useNativeParallax = Platform.OS !== 'web' && !reduceMotion;

  useEffect(() => {
    if (!useNativeParallax) {
      drift.value = 0;
      return;
    }
    drift.value = withRepeat(withTiming(1, { duration: 8000, easing: ease }), -1, true);
  }, [drift, useNativeParallax]);

  const back = useAnimatedStyle(() => ({
    transform: [{ translateX: useNativeParallax ? drift.value * 12 : 0 }],
  }));
  const mid = useAnimatedStyle(() => ({
    transform: [{ translateX: useNativeParallax ? -drift.value * 8 : 0 }],
  }));

  return (
    <View
      accessibilityElementsHidden
      className="h-24 overflow-hidden rounded-xl bg-primary-50"
      importantForAccessibility="no-hide-descendants"
      style={styles.banner}
      testID={reduceMotion ? 'auth-motion-reduced' : 'auth-motion-full'}
    >
      {useNativeParallax ? (
        <>
          <Animated.View style={back}>
            <View style={styles.mint} />
          </Animated.View>
          <Animated.View style={mid}>
            <View style={styles.sand} />
          </Animated.View>
          <View style={styles.forest} />
        </>
      ) : (
        <>
          <View style={styles.mint} />
          <View style={styles.sand} />
          <View style={styles.forest} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    height: 96,
    overflow: 'hidden',
    borderRadius: 28,
    backgroundColor: colors.primary[50],
  },
  mint: {
    position: 'absolute',
    left: -16,
    top: 16,
    height: 64,
    width: 64,
    borderRadius: 9999,
    backgroundColor: colors.mint[200],
  },
  sand: {
    position: 'absolute',
    right: 24,
    top: 12,
    height: 48,
    width: 48,
    borderRadius: 16,
    backgroundColor: colors.accent[100],
  },
  forest: {
    position: 'absolute',
    bottom: 8,
    left: 64,
    height: 40,
    width: 64,
    borderRadius: 16,
    backgroundColor: colors.primary[700],
  },
});
