import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Linking,
  AppState,
  Animated,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Download, Sparkles, ArrowRight } from 'lucide-react-native';
import client from '../../api/client';
import { APP_VERSION } from '../../constants/appVersion';
import { useTheme } from '../../contexts/ThemeContext';
import { SpringPressable } from './AnimatedPrimitives';

interface RemoteVersionInfo {
  version: string;
  releaseNotes: string;
  downloadUrl: string;
  forceUpdate: boolean;
}

function isNewerVersion(remote: string, current: string): boolean {
  const r = remote.split('.').map((n) => parseInt(n, 10) || 0);
  const c = current.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((r[i] || 0) > (c[i] || 0)) return true;
    if ((r[i] || 0) < (c[i] || 0)) return false;
  }
  return false;
}

export default function AppUpdateModal() {
  const { colors, isDark } = useTheme();
  const [updateInfo, setUpdateInfo] = useState<RemoteVersionInfo | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const scaleAnim = useRef(new Animated.Value(0.92)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const checkingRef = useRef(false);

  const checkVersion = async () => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    try {
      const { data } = await client.get<RemoteVersionInfo>('/system/mobile-version', {
        timeout: 8000,
      });
      if (data?.version && data?.downloadUrl && isNewerVersion(data.version, APP_VERSION)) {
        setUpdateInfo(data);
      } else {
        setUpdateInfo(null);
      }
    } catch {
      // 오프라인 또는 구버전 서버일 때는 조용히 무시
    } finally {
      checkingRef.current = false;
    }
  };

  useEffect(() => {
    checkVersion();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        checkVersion();
      }
    });
    return () => sub.remove();
  }, []);

  const visible = Boolean(
    updateInfo && (updateInfo.forceUpdate || dismissedVersion !== updateInfo.version)
  );

  useEffect(() => {
    if (visible) {
      scaleAnim.setValue(0.92);
      opacityAnim.setValue(0);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Animated.parallel([
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          damping: 18,
          stiffness: 220,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  if (!visible || !updateInfo) return null;

  const handleDownload = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      await Linking.openURL(updateInfo.downloadUrl);
    } catch {
      // ignore
    }
  };

  const handleLater = () => {
    if (updateInfo.forceUpdate) return;
    setDismissedVersion(updateInfo.version);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleLater}
    >
      <Animated.View style={[styles.backdrop, { opacity: opacityAnim }]}>
        <Animated.View
          style={[
            styles.card,
            {
              backgroundColor: colors.bgElevated,
              borderColor: colors.glassBorder,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <LinearGradient
            colors={['#23266d', '#3b42b8', '#14b8a6']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.banner}
          >
            <View style={styles.iconCircle}>
              <Sparkles size={26} color="#ffffff" />
            </View>
            <Text style={styles.bannerEyebrow}>CARE MOBILE UPDATE</Text>
            <Text style={styles.bannerTitle}>새 버전이 출시되었습니다</Text>
            <View style={styles.versionRow}>
              <View style={styles.versionPillMuted}>
                <Text style={styles.versionPillText}>v{APP_VERSION}</Text>
              </View>
              <ArrowRight size={14} color="rgba(255,255,255,0.8)" />
              <View style={styles.versionPillNew}>
                <Text style={styles.versionPillNewText}>v{updateInfo.version}</Text>
              </View>
            </View>
          </LinearGradient>

          <View style={styles.body}>
            {updateInfo.releaseNotes ? (
              <View
                style={[
                  styles.notesBox,
                  {
                    backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#f4f6fc',
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text style={[styles.notesLabel, { color: colors.textMuted }]}>업데이트 내용</Text>
                <Text style={[styles.notesText, { color: colors.text }]}>
                  {updateInfo.releaseNotes}
                </Text>
              </View>
            ) : null}

            <Text style={[styles.helperText, { color: colors.textMuted }]}>
              버튼을 누르면 최신 설치 파일(APK)을 다운로드하여 바로 덮어쓰기 업데이트할 수 있습니다.
            </Text>

            <SpringPressable onPress={handleDownload} style={styles.primaryBtnWrap}>
              <LinearGradient
                colors={['#4f56e8', '#14b8a6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.primaryBtn}
              >
                <Download size={18} color="#ffffff" />
                <Text style={styles.primaryBtnText}>지금 업데이트</Text>
              </LinearGradient>
            </SpringPressable>

            {!updateInfo.forceUpdate && (
              <SpringPressable onPress={handleLater} style={styles.laterBtn}>
                <Text style={[styles.laterText, { color: colors.textMuted }]}>나중에 하기</Text>
              </SpringPressable>
            )}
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
    maxWidth: 360,
    borderRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.35,
    shadowRadius: 28,
    elevation: 24,
  },
  banner: {
    paddingTop: 26,
    paddingBottom: 22,
    paddingHorizontal: 22,
    alignItems: 'center',
  },
  iconCircle: {
    width: 54,
    height: 54,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  bannerEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.6,
    color: 'rgba(255,255,255,0.78)',
    marginBottom: 4,
  },
  bannerTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: -0.3,
  },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  versionPillMuted: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  versionPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.85)',
  },
  versionPillNew: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#ffffff',
  },
  versionPillNewText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#23266d',
  },
  body: {
    padding: 20,
  },
  notesBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
  },
  notesLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 5,
  },
  notesText: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  helperText: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 18,
  },
  primaryBtnWrap: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  primaryBtn: {
    height: 52,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#ffffff',
  },
  laterBtn: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  laterText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
