import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Sparkles, ShieldAlert, Check } from 'lucide-react-native';

export type OrbState = 'idle' | 'thinking' | 'approval' | 'success';

interface AuroraOrbProps {
  state?: OrbState;
  size?: number;
}

const STATE_PALETTES: Record<OrbState, { outer: [string, string]; core: [string, string, string]; ring: string }> = {
  idle: {
    outer: ['rgba(34, 211, 238, 0.34)', 'rgba(99, 102, 241, 0.28)'],
    core: ['#06B6D4', '#4F46E5', '#2D3082'],
    ring: 'rgba(34, 211, 238, 0.5)',
  },
  thinking: {
    outer: ['rgba(34, 211, 238, 0.55)', 'rgba(167, 139, 250, 0.5)'],
    core: ['#22D3EE', '#818CF8', '#6366F1'],
    ring: 'rgba(167, 139, 250, 0.78)',
  },
  approval: {
    outer: ['rgba(245, 158, 11, 0.52)', 'rgba(251, 146, 60, 0.32)'],
    core: ['#FBBF24', '#F59E0B', '#D97706'],
    ring: 'rgba(245, 158, 11, 0.8)',
  },
  success: {
    outer: ['rgba(16, 185, 129, 0.5)', 'rgba(34, 211, 238, 0.35)'],
    core: ['#34D399', '#10B981', '#059669'],
    ring: 'rgba(52, 211, 153, 0.78)',
  },
};

export default function AuroraOrb({ state = 'idle', size = 86 }: AuroraOrbProps) {
  const pulse = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const duration = state === 'thinking' ? 900 : state === 'approval' ? 1200 : 2400;
    const pulseAnim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    pulseAnim.start();
    return () => pulseAnim.stop();
  }, [pulse, state]);

  useEffect(() => {
    const spinDuration = state === 'thinking' ? 2200 : 9000;
    spin.setValue(0);
    const spinAnim = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: spinDuration,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    spinAnim.start();
    return () => spinAnim.stop();
  }, [spin, state]);

  const palette = STATE_PALETTES[state];
  const outerScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.15] });
  const outerOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0.85] });
  const coreScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.04] });
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const coreSize = Math.round(size * 0.64);
  const iconSize = Math.max(16, Math.round(size * 0.28));

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      {/* Layer 1: Outer Bioluminescent Aura */}
      <Animated.View
        style={[
          styles.layer,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            transform: [{ scale: outerScale }],
            opacity: outerOpacity,
          },
        ]}
      >
        <LinearGradient
          colors={palette.outer}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
        />
      </Animated.View>

      {/* Layer 2: Rotating Orbital Ring */}
      <Animated.View
        style={[
          styles.layer,
          {
            width: Math.round(size * 0.84),
            height: Math.round(size * 0.84),
            borderRadius: size,
            borderWidth: 1.5,
            borderColor: 'transparent',
            borderTopColor: palette.ring,
            borderRightColor: palette.ring,
            transform: [{ rotate }],
          },
        ]}
      />

      {/* Layer 3: Living Neural Core */}
      <Animated.View
        style={[
          styles.coreShadow,
          {
            width: coreSize,
            height: coreSize,
            borderRadius: coreSize / 2,
            transform: [{ scale: coreScale }],
          },
        ]}
      >
        <LinearGradient
          colors={palette.core}
          start={{ x: 0.1, y: 0.1 }}
          end={{ x: 0.9, y: 0.9 }}
          style={[
            styles.core,
            {
              width: coreSize,
              height: coreSize,
              borderRadius: coreSize / 2,
            },
          ]}
        >
          {state === 'approval' ? (
            <ShieldAlert size={iconSize} color="#FFFFFF" strokeWidth={2.2} />
          ) : state === 'success' ? (
            <Check size={iconSize} color="#FFFFFF" strokeWidth={2.6} />
          ) : (
            <Sparkles size={iconSize} color="#FFFFFF" strokeWidth={2} />
          )}
        </LinearGradient>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  layer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coreShadow: {
    shadowColor: '#22D3EE',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 14,
    elevation: 10,
  },
  core: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
});
