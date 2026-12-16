import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Animated,
  Pressable,
  Alert,
  AlertButton,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { SpringPressable, hapticTap } from './AnimatedPrimitives';

interface DialogPayload {
  title: string;
  message?: string;
  buttons: AlertButton[];
}

type DialogListener = (payload: DialogPayload) => void;
let activeDialogListener: DialogListener | null = null;

export function registerDialogListener(listener: DialogListener | null) {
  activeDialogListener = listener;
}

/**
 * Drop-in replacement for React Native's ugly native Alert.alert().
 * Renders a sleek, theme-matched CARE glass dialog modal everywhere in the app.
 */
export function appAlert(title: string, message?: string, buttons?: AlertButton[]) {
  const normalized: AlertButton[] =
    buttons && buttons.length > 0 ? buttons : [{ text: '확인', style: 'default' }];

  if (activeDialogListener) {
    activeDialogListener({ title, message, buttons: normalized });
    return;
  }
  Alert.alert(title, message, normalized);
}

type DialogTone = 'danger' | 'success' | 'warning' | 'info';

function detectTone(title: string, buttons: AlertButton[]): DialogTone {
  const hasDestructive = buttons.some((b) => b.style === 'destructive');
  if (hasDestructive || /사망|삭제|로그아웃/.test(title)) return 'danger';
  if (/완료|성공|저장|확정/.test(title)) return 'success';
  if (/오류|실패|권한|입력/.test(title)) return 'warning';
  return 'info';
}

export default function AppDialogModal() {
  const { colors, isDark } = useTheme();
  const [queue, setQueue] = useState<DialogPayload[]>([]);
  const scaleAnim = useRef(new Animated.Value(0.92)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    registerDialogListener((payload) => {
      setQueue((prev) => [...prev, payload]);
    });
    return () => registerDialogListener(null);
  }, []);

  const current = queue[0] || null;

  useEffect(() => {
    if (current) {
      scaleAnim.setValue(0.92);
      opacityAnim.setValue(0);
      const tone = detectTone(current.title, current.buttons);
      hapticTap(tone === 'danger' || tone === 'warning' ? 'warning' : tone === 'success' ? 'success' : 'light');
      Animated.parallel([
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          speed: 28,
          bounciness: 6,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [current]);

  if (!current) return null;

  const tone = detectTone(current.title, current.buttons);
  const accentColor =
    tone === 'danger'
      ? '#f43f5e'
      : tone === 'success'
      ? '#14b8a6'
      : tone === 'warning'
      ? '#f59e0b'
      : colors.brandLight;

  const IconComp =
    tone === 'danger'
      ? AlertTriangle
      : tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
      ? XCircle
      : Info;

  const dismissAndRun = (btn?: AlertButton) => {
    Animated.parallel([
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 120,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 0.94,
        duration: 120,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setQueue((prev) => prev.slice(1));
      if (btn?.onPress) {
        setTimeout(() => btn.onPress?.(), 10);
      }
    });
  };

  const cancelBtn = current.buttons.find((b) => b.style === 'cancel');
  const isTwoButtons = current.buttons.length === 2;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => dismissAndRun(cancelBtn)}
    >
      <Animated.View style={[styles.backdrop, { opacity: opacityAnim }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (cancelBtn || current.buttons.length === 1) {
              dismissAndRun(cancelBtn);
            }
          }}
        />
        <Animated.View
          style={[
            styles.card,
            {
              backgroundColor: colors.bgElevated,
              borderColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(45,48,130,0.12)',
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <LinearGradient
            colors={[`${accentColor}30`, 'transparent']}
            style={styles.topGlow}
            pointerEvents="none"
          />

          <View style={[styles.iconWrap, { backgroundColor: `${accentColor}22`, borderColor: `${accentColor}44` }]}>
            <IconComp size={24} color={accentColor} />
          </View>

          <Text style={[styles.title, { color: colors.text }]}>{current.title}</Text>
          {current.message ? (
            <Text style={[styles.message, { color: colors.textMuted }]}>{current.message}</Text>
          ) : null}

          <View style={[styles.btnWrap, isTwoButtons ? styles.btnRow : styles.btnCol]}>
            {current.buttons.map((btn, idx) => {
              const isCancel = btn.style === 'cancel';
              const isDestructive = btn.style === 'destructive';
              const isPrimary =
                !isCancel &&
                (isDestructive ||
                  current.buttons.length === 1 ||
                  idx === current.buttons.length - 1);

              return (
                <SpringPressable
                  key={`${btn.text || idx}_${idx}`}
                  onPress={() => dismissAndRun(btn)}
                  haptic={isDestructive ? 'medium' : 'light'}
                  style={[
                    styles.btn,
                    isTwoButtons && { flex: 1 },
                    isCancel && {
                      backgroundColor: colors.surface2,
                      borderWidth: 1,
                      borderColor: colors.border,
                    },
                    isPrimary && {
                      backgroundColor: isDestructive
                        ? '#e11d48'
                        : tone === 'success'
                        ? '#0d9488'
                        : colors.brand,
                    },
                    !isCancel && !isPrimary && {
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.btnText,
                      { color: isPrimary ? '#ffffff' : isCancel ? colors.textMuted : colors.text },
                    ]}
                  >
                    {btn.text || '확인'}
                  </Text>
                </SpringPressable>
              );
            })}
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 9, 24, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 26,
    borderWidth: 1,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 20,
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.36,
    shadowRadius: 28,
    elevation: 24,
  },
  topGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 90,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  message: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 8,
  },
  btnWrap: {
    width: '100%',
    marginTop: 22,
    gap: 9,
  },
  btnRow: {
    flexDirection: 'row',
  },
  btnCol: {
    flexDirection: 'column',
  },
  btn: {
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  btnText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
