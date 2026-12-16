import React, { useEffect } from 'react';
import { Pressable, StyleProp, ViewStyle, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

export function hapticTap(type: 'light' | 'medium' | 'success' | 'warning' = 'light') {
  try {
    if (type === 'success') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (type === 'warning') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } else if (type === 'medium') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Web / unsupported simulator
  }
}

const AnimatedPressableBase = Animated.createAnimatedComponent(Pressable);

interface SpringPressableProps {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  haptic?: 'light' | 'medium' | 'none';
  scaleTo?: number;
}

export function SpringPressable({
  children,
  onPress,
  disabled,
  style,
  haptic = 'light',
  scaleTo = 0.96,
}: SpringPressableProps) {
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressableBase
      disabled={disabled}
      onPressIn={() => {
        scale.value = withSpring(scaleTo, { damping: 16, stiffness: 320 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 14, stiffness: 280 });
      }}
      onPress={() => {
        if (haptic !== 'none') hapticTap(haptic);
        onPress?.();
      }}
      style={[animStyle, style]}
    >
      {children}
    </AnimatedPressableBase>
  );
}

export function FadeSlideIn({
  children,
  index = 0,
  style,
}: {
  children: React.ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const delay = Math.min(index * 55, 330);
  return (
    <Animated.View
      entering={FadeInDown.delay(delay).springify().damping(18).stiffness(160)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

export function PulseDot({ color = '#f43f5e', size = 8 }: { color?: string; size?: number }) {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(0.8);

  useEffect(() => {
    scale.value = withRepeat(
      withSequence(
        withTiming(1.9, { duration: 950, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 100 })
      ),
      -1,
      false
    );
    opacity.value = withRepeat(
      withSequence(
        withTiming(0, { duration: 950, easing: Easing.out(Easing.quad) }),
        withTiming(0.8, { duration: 100 })
      ),
      -1,
      false
    );
  }, []);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      <Animated.View
        style={[
          {
            position: 'absolute',
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
          },
          ringStyle,
        ]}
      />
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export function ShimmerBlock({
  width = '100%',
  height = 16,
  borderRadius = 10,
  isDark = true,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  borderRadius?: number;
  isDark?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const opacity = useSharedValue(0.35);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.75, { duration: 750, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.35, { duration: 750, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: isDark ? '#253064' : '#dde1f0',
        },
        animStyle,
        style,
      ]}
    />
  );
}

export function AmbientOrbs() {
  const orb1Y = useSharedValue(0);
  const orb2Y = useSharedValue(0);

  useEffect(() => {
    orb1Y.value = withRepeat(
      withSequence(
        withTiming(-18, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
        withTiming(18, { duration: 4200, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );
    orb2Y.value = withRepeat(
      withSequence(
        withTiming(22, { duration: 5200, easing: Easing.inOut(Easing.sin) }),
        withTiming(-22, { duration: 5200, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );
  }, []);

  const s1 = useAnimatedStyle(() => ({ transform: [{ translateY: orb1Y.value }] }));
  const s2 = useAnimatedStyle(() => ({ transform: [{ translateY: orb2Y.value }] }));

  return (
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: -80,
            right: -60,
            width: 260,
            height: 260,
            borderRadius: 130,
            backgroundColor: 'rgba(129, 140, 248, 0.24)',
          },
          s1,
        ]}
      />
      <Animated.View
        style={[
          {
            position: 'absolute',
            bottom: -90,
            left: -70,
            width: 280,
            height: 280,
            borderRadius: 140,
            backgroundColor: 'rgba(45, 212, 191, 0.16)',
          },
          s2,
        ]}
      />
    </View>
  );
}
