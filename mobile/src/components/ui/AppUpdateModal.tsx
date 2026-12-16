import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Linking,
  AppState,
  Animated,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { RefreshCw, ChevronRight, CheckCircle2 } from 'lucide-react-native';
import client, { WEB_BASE_URL } from '../../api/client';
import { APP_VERSION } from '../../constants/appVersion';
import { useTheme } from '../../contexts/ThemeContext';
import { SpringPressable } from './AnimatedPrimitives';
import { appAlert } from './AppDialogModal';

interface RemoteVersionInfo {
  version: string;
  releaseNotes: string;
  downloadUrl: string;
  iosUrl?: string;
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

function resolveDownloadUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/')) return `${WEB_BASE_URL}${url}`;
  return `${WEB_BASE_URL}/${url}`;
}

export default function AppUpdateModal() {
  const { colors, isDark } = useTheme();
  const [updateInfo, setUpdateInfo] = useState<RemoteVersionInfo | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadedMb, setDownloadedMb] = useState('');
  const scaleAnim = useRef(new Animated.Value(0.92)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const checkingRef = useRef(false);
  const downloadingRef = useRef(false);

  const checkVersion = async () => {
    if (checkingRef.current || downloadingRef.current) return;
    checkingRef.current = true;
    try {
      const { data } = await client.get<RemoteVersionInfo>('/system/mobile-version', {
        timeout: 8000,
      });
      const targetUrl =
        Platform.OS === 'ios'
          ? resolveDownloadUrl(data?.iosUrl || data?.downloadUrl)
          : resolveDownloadUrl(data?.downloadUrl);

      if (data?.version && targetUrl && isNewerVersion(data.version, APP_VERSION)) {
        setUpdateInfo({ ...data, downloadUrl: targetUrl });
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
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          speed: 26,
          bounciness: 6,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  if (!visible || !updateInfo) return null;

  const handleUpdate = async () => {
    if (downloading || installing) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    // iOS는 App Store / TestFlight 링크로 이동
    if (Platform.OS !== 'android') {
      Linking.openURL(updateInfo.downloadUrl).catch(() => {});
      return;
    }

    // Android: 앱 내부에서 직접 다운로드 + 네이티브 설치 화면 즉시 실행
    try {
      downloadingRef.current = true;
      setDownloading(true);
      setProgress(0);
      setDownloadedMb('');

      const cacheDir = FileSystem.cacheDirectory;
      if (!cacheDir) {
        await Linking.openURL(updateInfo.downloadUrl);
        return;
      }

      const targetUri = `${cacheDir}CARE-update-${updateInfo.version}.apk`;
      const downloadResumable = FileSystem.createDownloadResumable(
        updateInfo.downloadUrl,
        targetUri,
        {},
        (prog) => {
          const total = prog.totalBytesExpectedToWrite;
          const written = prog.totalBytesWritten;
          if (total > 0) {
            setProgress(Math.min(1, written / total));
            setDownloadedMb(
              `${(written / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB`
            );
          } else {
            setDownloadedMb(`${(written / 1048576).toFixed(1)} MB`);
          }
        }
      );

      const res = await downloadResumable.downloadAsync();
      if (!res?.uri || (res.status && res.status >= 400)) {
        throw new Error('다운로드 실패');
      }

      setProgress(1);
      setDownloading(false);
      setInstalling(true);

      const contentUri = await FileSystem.getContentUriAsync(res.uri);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
        type: 'application/vnd.android.package-archive',
      });
    } catch {
      appAlert(
        '직접 설치 안내',
        '앱 내 자동 설치를 시작하지 못했습니다. 브라우저에서 최신 버전을 다운로드하시겠습니까?',
        [
          { text: '취소', style: 'cancel' },
          {
            text: '브라우저로 받기',
            onPress: () => Linking.openURL(updateInfo.downloadUrl).catch(() => {}),
          },
        ]
      );
    } finally {
      downloadingRef.current = false;
      setDownloading(false);
      setInstalling(false);
    }
  };

  const handleLater = () => {
    if (updateInfo.forceUpdate || downloading) return;
    setDismissedVersion(updateInfo.version);
  };

  const pct = Math.round(progress * 100);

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
              borderColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(45,48,130,0.14)',
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          {/* Top Header (CineTrakt-style icon box + eyebrow + bold title) */}
          <View style={styles.headerRow}>
            <LinearGradient
              colors={['#4f56e8', '#14b8a6']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.iconSquare}
            >
              {installing ? (
                <CheckCircle2 size={24} color="#ffffff" />
              ) : (
                <RefreshCw size={23} color="#ffffff" />
              )}
            </LinearGradient>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>CARE · 업데이트</Text>
              <Text style={[styles.title, { color: colors.text }]}>새 버전 준비 완료</Text>
            </View>
          </View>

          <Text style={[styles.lead, { color: colors.textMuted }]}>
            CARE 보호소 통합 관리 앱의 새로운 업데이트가 출시되었습니다.
          </Text>

          {/* Version Pill */}
          <View style={styles.pillRow}>
            <View
              style={[
                styles.versionPill,
                {
                  backgroundColor: isDark ? 'rgba(79,86,232,0.22)' : 'rgba(45,48,130,0.1)',
                  borderColor: isDark ? 'rgba(129,140,248,0.4)' : 'rgba(45,48,130,0.22)',
                },
              ]}
            >
              <Text style={[styles.versionPillText, { color: isDark ? '#c7d2fe' : '#2d3082' }]}>
                NEW VERSION · v{updateInfo.version}
              </Text>
            </View>
            <Text style={{ fontSize: 11, color: colors.textMuted, fontWeight: '600' }}>
              현재 v{APP_VERSION}
            </Text>
          </View>

          {/* Release Notes Box */}
          <View
            style={[
              styles.notesBox,
              {
                backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#f4f6fc',
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.notesHeading, { color: colors.text }]}>무엇이 달라졌나요?</Text>
            <Text style={[styles.notesText, { color: colors.textMuted }]}>
              {updateInfo.releaseNotes || '성능 최적화, UI 개선 및 안정성 향상이 포함되었습니다.'}
            </Text>
          </View>

          {/* Live In-App Download Progress Bar */}
          {(downloading || installing) ? (
            <View style={styles.progressWrap}>
              <View style={styles.progressHeader}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>
                  {installing ? '설치 화면을 여는 중...' : `업데이트 다운로드 중... ${pct}%`}
                </Text>
                {downloadedMb ? (
                  <Text style={{ fontSize: 11, fontWeight: '600', color: colors.textMuted }}>
                    {downloadedMb}
                  </Text>
                ) : null}
              </View>
              <View style={[styles.progressTrack, { backgroundColor: colors.surface2 }]}>
                <LinearGradient
                  colors={['#4f56e8', '#14b8a6']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.progressFill, { width: `${Math.max(pct, 4)}%` }]}
                />
              </View>
            </View>
          ) : (
            <Text style={[styles.footerNote, { color: colors.textMuted }]}>
              최신 기능과 안정성 개선을 위해 바로 업데이트해 주세요.
            </Text>
          )}

          {/* Side-by-Side Action Buttons */}
          <View style={styles.btnRow}>
            {!updateInfo.forceUpdate && (
              <SpringPressable
                onPress={handleLater}
                disabled={downloading || installing}
                style={[
                  styles.laterBtn,
                  {
                    backgroundColor: colors.surface2,
                    borderColor: colors.border,
                    opacity: downloading || installing ? 0.45 : 1,
                  },
                ]}
              >
                <Text style={[styles.laterText, { color: colors.textMuted }]}>나중에</Text>
              </SpringPressable>
            )}

            <SpringPressable
              onPress={handleUpdate}
              disabled={downloading || installing}
              style={{ flex: 1.35, borderRadius: 15, overflow: 'hidden', opacity: downloading || installing ? 0.75 : 1 }}
            >
              <LinearGradient
                colors={['#4f56e8', '#14b8a6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.updateBtn}
              >
                <Text style={styles.updateBtnText}>
                  {installing ? '설치 중...' : downloading ? `${pct}%` : '지금 업데이트'}
                </Text>
                {!downloading && !installing && <ChevronRight size={16} color="#ffffff" />}
              </LinearGradient>
            </SpringPressable>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 9, 24, 0.76)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 365,
    borderRadius: 26,
    borderWidth: 1,
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.4,
    shadowRadius: 28,
    elevation: 24,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
  },
  iconSquare: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4f56e8',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: '#2dd4bf',
    marginBottom: 3,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  lead: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  versionPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  versionPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  notesBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
  },
  notesHeading: {
    fontSize: 12.5,
    fontWeight: '800',
    marginBottom: 6,
  },
  notesText: {
    fontSize: 13,
    lineHeight: 19,
  },
  footerNote: {
    fontSize: 12,
    marginBottom: 16,
  },
  progressWrap: {
    marginBottom: 16,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 7,
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  laterBtn: {
    flex: 1,
    height: 48,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  laterText: {
    fontSize: 14,
    fontWeight: '700',
  },
  updateBtn: {
    height: 48,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  updateBtnText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#ffffff',
  },
});
