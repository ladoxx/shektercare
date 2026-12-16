import React, { useEffect, useRef } from 'react';
import {
  Pressable,
  StyleProp,
  ViewStyle,
  View,
  Animated,
  Easing,
} from 'react-native';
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

const NativeAnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface SpringPressableProps {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  haptic?: 'light' | 'medium' | 'none';
  scaleTo?: number;
}

/**
 * 60fps Native-Driver tactile pressable (single view so flex: 1 / row layouts always work cleanly)
 */
export function SpringPressable({
  children,
  onPress,
  disabled,
  style,
  haptic = 'light',
  scaleTo = 0.96,
}: SpringPressableProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: scaleTo,
      useNativeDriver: true,
      speed: 45,
      bounciness: 4,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 35,
      bounciness: 6,
    }).start();
  };

  return (
    <NativeAnimatedPressable
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={() => {
        if (haptic !== 'none') hapticTap(haptic);
        onPress?.();
      }}
      style={[style, { transform: [{ scale }] }]}
    >
      {children}
    </NativeAnimatedPressable>
  );
}

/**
 * Ultra-fast pressable for long FlatLists (zero Animated node allocation per row)
 */
export function FastRowPressable({
  children,
  onPress,
  disabled,
  style,
  haptic = 'light',
}: {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  haptic?: 'light' | 'medium' | 'none';
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={() => {
        if (haptic !== 'none') hapticTap(haptic);
        onPress?.();
      }}
      style={({ pressed }) => [
        style,
        pressed && { opacity: 0.84, transform: [{ scale: 0.985 }] },
      ]}
    >
      {children}
    </Pressable>
  );
}

/**
 * GPU-only entrance animation for hero & section cards (useNativeDriver: true)
 */
export function FadeSlideIn({
  children,
  index = 0,
  style,
}: {
  children: React.ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    const delay = Math.min(index * 45, 220);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 280,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 320,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  return (
    <Animated.View style={[{ opacity, transform: [{ translateY }] }, style]}>
      {children}
    </Animated.View>
  );
}

/**
 * Lightweight glowing status dot (native driver pulse)
 */
export function PulseDot({ color = '#f43f5e', size = 8 }: { color?: string; size?: number }) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(anim, {
        toValue: 1,
        duration: 1400,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, []);

  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [1, 2.0] });
  const opacity = anim.interpolate({ inputRange: [0, 0.75, 1], outputRange: [0.75, 0.15, 0] });

  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      <Animated.View
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          transform: [{ scale }],
          opacity,
        }}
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
  const opacity = useRef(new Animated.Value(0.38)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.78,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.38,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: isDark ? '#253064' : '#dde1f0',
          opacity,
        },
        style,
      ]}
    />
  );
}

/**
 * Smooth GPU-composited floating ambient orbs for hero headers
 */
export function AmbientOrbs() {
  const orb1 = useRef(new Animated.Value(0)).current;
  const orb2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const l1 = Animated.loop(
      Animated.sequence([
        Animated.timing(orb1, { toValue: 1, duration: 4200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(orb1, { toValue: 0, duration: 4200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    const l2 = Animated.loop(
      Animated.sequence([
        Animated.timing(orb2, { toValue: 1, duration: 5400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(orb2, { toValue: 0, duration: 5400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    l1.start();
    l2.start();
    return () => {
      l1.stop();
      l2.stop();
    };
  }, []);

  const y1 = orb1.interpolate({ inputRange: [0, 1], outputRange: [-14, 14] });
  const y2 = orb2.interpolate({ inputRange: [0, 1], outputRange: [16, -16] });

  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
      <Animated.View
        style={{
          position: 'absolute',
          top: -75,
          right: -55,
          width: 240,
          height: 240,
          borderRadius: 120,
          backgroundColor: 'rgba(129, 140, 248, 0.24)',
          transform: [{ translateY: y1 }],
        }}
      />
      <Animated.View
        style={{
          position: 'absolute',
          bottom: -85,
          left: -65,
          width: 250,
          height: 250,
          borderRadius: 125,
          backgroundColor: 'rgba(45, 212, 191, 0.16)',
          transform: [{ translateY: y2 }],
        }}
      />
    </View>
  );
}
