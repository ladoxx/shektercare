import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Switch,
  Alert,
  Linking,
  RefreshControl,
  Modal,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  Shield,
  Fingerprint,
  Moon,
  Sun,
  Smartphone,
  LogOut,
  Globe,
  FileDown,
  ExternalLink,
  HeartHandshake,
  Building2,
  ChevronRight,
  X,
} from 'lucide-react-native';
import { adoptPortalApi } from '../../api/dogs';
import { API_BASE_URL, WEB_BASE_URL } from '../../api/client';
import { secureStorage } from '../../utils/secureStorage';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme, ThemeMode } from '../../contexts/ThemeContext';
import { getRoleLabel } from '../../constants/roles';
import { AdoptApplication } from '../../types';
import { FadeSlideIn, SpringPressable, hapticTap } from '../../components/ui/AnimatedPrimitives';

export default function ManagementScreen() {
  const {
    user,
    permissions,
    biometricAvailable,
    biometricEnabled,
    setBiometricEnabled,
    refreshPermissions,
    logout,
  } = useAuth();
  const { colors, mode, setMode } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const isSuper = user?.role === 'SUPER_ADMIN';
  const canViewPortal = Boolean(permissions?.adopt_portal_view) || isSuper;
  const canManagePortal = Boolean(permissions?.adopt_portal_manage) || isSuper;
  const canViewAdoption = Boolean(permissions?.adoption_view) || isSuper;
  const canViewShelter = Boolean(permissions?.cage_view) || isSuper;
  const [applications, setApplications] = useState<AdoptApplication[]>([]);
  const [selectedApp, setSelectedApp] = useState<AdoptApplication | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const loadPortal = useCallback(async () => {
    try {
      await refreshPermissions().catch(() => {});
      if (canViewPortal) {
        const ws = await adoptPortalApi.getWorkspace();
        setApplications((ws.applications || []).slice(0, 20));
      }
    } catch {} finally {
      setRefreshing(false);
    }
  }, [canViewPortal, refreshPermissions]);

  const handleUpdateAppStatus = async (appId: string, newStatus: string) => {
    setUpdatingStatus(true);
    try {
      await adoptPortalApi.updateApplication(appId, { status: newStatus });
      hapticTap('success');
      setSelectedApp((prev) => (prev ? { ...prev, status: newStatus } : prev));
      await loadPortal();
    } catch {
      hapticTap('warning');
      Alert.alert('오류', '신청 상태를 변경하지 못했습니다.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadPortal();
    }, [loadPortal])
  );

  const handleSharePdf = async (app: AdoptApplication) => {
    setDownloadingId(app.id);
    try {
      const token = await secureStorage.getItem('auth_token');
      const dir = (FileSystem as any).cacheDirectory || (FileSystem as any).documentDirectory || '';
      const fileUri = `${dir}CARE_${app.id.slice(0, 8)}.pdf`;
      const result = await FileSystem.downloadAsync(
        `${API_BASE_URL}/adopt-portal/applications/${app.id}/pdf`,
        fileUri,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Requested-With': 'XMLHttpRequest',
          },
        }
      );
      if (result.status !== 200) throw new Error('PDF 다운로드 실패');
      hapticTap('success');
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(result.uri, { mimeType: 'application/pdf' });
      } else {
        Alert.alert('저장 완료', 'PDF 파일이 저장되었습니다.');
      }
    } catch {
      hapticTap('warning');
      Alert.alert('오류', '신청서 PDF를 불러오지 못했습니다.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleLogout = () => {
    Alert.alert('로그아웃', '정말 로그아웃하시겠습니까?', [
      { text: '취소', style: 'cancel' },
      {
        text: '로그아웃',
        style: 'destructive',
        onPress: async () => {
          hapticTap('medium');
          await logout();
        },
      },
    ]);
  };

  const activePermCount = permissions
    ? Object.values(permissions).filter(Boolean).length
    : 0;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <LinearGradient
        colors={['#15184c', '#2d3082']}
        style={[styles.header, { paddingTop: Math.max(insets.top + 14, 46) }]}
      >
        <View style={styles.profileRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{user?.name?.[0] || 'C'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user?.name || '관리자'}</Text>
            <Text style={styles.email}>{user?.email}</Text>
            <View style={styles.roleRow}>
              <Text style={styles.roleBadge}>{getRoleLabel(user?.role || '')}</Text>
              <Text style={styles.permBadge}>권한 {activePermCount}개 활성</Text>
            </View>
          </View>
        </View>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 115, gap: 14 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadPortal();
            }}
            tintColor={colors.brandLight}
          />
        }
      >
        {/* Quick Navigation Shortcuts (Permission-gated so zero 403 traps) */}
        {(canViewAdoption || canViewShelter) && (
          <FadeSlideIn index={0}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {canViewAdoption && (
                <SpringPressable
                  onPress={() => navigation.navigate('AdoptionList')}
                  style={[styles.shortcutCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <HeartHandshake size={18} color={colors.purple} />
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text, flex: 1 }}>입양·임보 관리</Text>
                  <ChevronRight size={16} color={colors.textMuted} />
                </SpringPressable>
              )}
              {canViewShelter && (
                <SpringPressable
                  onPress={() => navigation.navigate('ShelterQuick')}
                  style={[styles.shortcutCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <Building2 size={18} color={colors.teal} />
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.text, flex: 1 }}>보호소·투약</Text>
                  <ChevronRight size={16} color={colors.textMuted} />
                </SpringPressable>
              )}
            </View>
          </FadeSlideIn>
        )}

        {/* Adopt Portal Applications (for authorized staff) */}
        {canViewPortal && (
          <FadeSlideIn index={1}>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.cardHead}>
                <Globe size={17} color={colors.brandLight} />
                <Text style={[styles.cardTitle, { color: colors.text }]}>
                  입양 포털 최근 신청서 ({applications.length})
                </Text>
              </View>
              {applications.length === 0 ? (
                <Text style={{ color: colors.textMuted, fontSize: 13, paddingVertical: 10 }}>
                  접수된 신청서가 없습니다.
                </Text>
              ) : (
                <View style={{ gap: 8, marginTop: 10 }}>
                  {applications.map((app) => (
                    <SpringPressable
                      key={app.id}
                      onPress={() => setSelectedApp(app)}
                      style={[
                        styles.appRow,
                        { backgroundColor: colors.surface2, borderColor: colors.border },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>
                          {app.person} · {app.type}
                        </Text>
                        <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                          {app.phone} · {app.status} · {app.createdAt?.slice(0, 10)}
                        </Text>
                      </View>
                      <SpringPressable
                        onPress={() => handleSharePdf(app)}
                        disabled={downloadingId === app.id}
                        style={[styles.pdfBtn, { backgroundColor: colors.brand }]}
                      >
                        <FileDown size={13} color="#fff" />
                        <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>
                          {downloadingId === app.id ? '...' : 'PDF'}
                        </Text>
                      </SpringPressable>
                    </SpringPressable>
                  ))}
                </View>
              )}
            </View>
          </FadeSlideIn>
        )}

        {/* Security & Biometrics */}
        <FadeSlideIn index={1}>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.cardHead}>
              <Shield size={17} color="#14b8a6" />
              <Text style={[styles.cardTitle, { color: colors.text }]}>보안 및 로그인</Text>
            </View>

            <View style={[styles.settingRow, { marginTop: 12 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <Fingerprint size={18} color={colors.brandLight} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>
                    Face ID / 지문 로그인
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted }}>
                    {biometricAvailable ? '다음 로그인부터 생체 인증 사용' : '이 기기에서 지원하지 않음'}
                  </Text>
                </View>
              </View>
              <Switch
                value={biometricEnabled}
                disabled={!biometricAvailable}
                onValueChange={(v) => {
                  hapticTap('light');
                  setBiometricEnabled(v);
                }}
                trackColor={{ false: colors.surface2, true: '#14b8a6' }}
                thumbColor="#fff"
              />
            </View>
          </View>
        </FadeSlideIn>

        {/* Theme Switcher */}
        <FadeSlideIn index={2}>
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.cardHead}>
              <Moon size={17} color="#a855f7" />
              <Text style={[styles.cardTitle, { color: colors.text }]}>화면 테마</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              {(
                [
                  { key: 'dark', label: '다크', icon: Moon },
                  { key: 'light', label: '라이트', icon: Sun },
                  { key: 'system', label: '시스템', icon: Smartphone },
                ] as { key: ThemeMode; label: string; icon: any }[]
              ).map((t) => {
                const Icon = t.icon;
                const active = mode === t.key;
                return (
                  <SpringPressable
                    key={t.key}
                    onPress={() => setMode(t.key)}
                    style={[
                      styles.themeBtn,
                      {
                        backgroundColor: active ? colors.brand : colors.surface2,
                        borderColor: active ? colors.brand : colors.border,
                      },
                    ]}
                  >
                    <Icon size={15} color={active ? '#fff' : colors.textMuted} />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#fff' : colors.text }}>
                      {t.label}
                    </Text>
                  </SpringPressable>
                );
              })}
            </View>
          </View>
        </FadeSlideIn>

        {/* Open Web Portal + Logout */}
        <FadeSlideIn index={3}>
          <SpringPressable
            onPress={() => Linking.openURL(`${WEB_BASE_URL}/adopt`)}
            style={[styles.linkRow, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Globe size={18} color={colors.brandLight} />
            <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: colors.text }}>
              공개 입양 페이지 (/adopt) 열기
            </Text>
            <ExternalLink size={16} color={colors.textMuted} />
          </SpringPressable>

          <SpringPressable
            onPress={handleLogout}
            style={[styles.logoutBtn, { borderColor: 'rgba(244,63,94,0.35)', backgroundColor: 'rgba(244,63,94,0.12)' }]}
          >
            <LogOut size={17} color="#f43f5e" />
            <Text style={{ color: '#f43f5e', fontSize: 15, fontWeight: '800' }}>로그아웃</Text>
          </SpringPressable>

          <Text style={{ textAlign: 'center', color: colors.textMuted, fontSize: 11, marginTop: 14 }}>
            CARE 보호소 통합 관리 앱 v2.0.0 · carekorea.cloud
          </Text>
        </FadeSlideIn>
      </ScrollView>

      {/* Application Detail & Status Review Modal */}
      <Modal visible={Boolean(selectedApp)} transparent animationType="fade" onRequestClose={() => setSelectedApp(null)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <View>
                <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>
                  {selectedApp?.person} · {selectedApp?.type} 신청서
                </Text>
                <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
                  {selectedApp?.phone} · {selectedApp?.createdAt?.slice(0, 10)}
                </Text>
              </View>
              <SpringPressable onPress={() => setSelectedApp(null)}>
                <X size={20} color={colors.textMuted} />
              </SpringPressable>
            </View>

            {canManagePortal && selectedApp && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 12 }}>
                {['신규 접수', '검토 중', '승인', '반려'].map((st) => {
                  const active = selectedApp.status === st;
                  return (
                    <SpringPressable
                      key={st}
                      disabled={updatingStatus}
                      onPress={() => handleUpdateAppStatus(selectedApp.id, st)}
                      style={[
                        styles.statusChoice,
                        {
                          backgroundColor: active ? colors.brand : colors.surface2,
                          borderColor: active ? colors.brand : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#fff' : colors.text }}>
                        {st}
                      </Text>
                    </SpringPressable>
                  );
                })}
              </ScrollView>
            )}

            <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
              {(selectedApp?.answers || []).length === 0 ? (
                <Text style={{ color: colors.textMuted, fontSize: 13, paddingVertical: 12 }}>
                  {selectedApp?.reason || '기재된 답변이 없습니다.'}
                </Text>
              ) : (
                (selectedApp?.answers || []).map((a, idx) => (
                  <View key={idx} style={[styles.ansRow, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textMuted }}>{a.label}</Text>
                    <Text style={{ fontSize: 13, color: colors.text, marginTop: 3 }}>{a.value || '-'}</Text>
                  </View>
                ))
              )}
            </ScrollView>

            {selectedApp && (
              <SpringPressable
                onPress={() => handleSharePdf(selectedApp)}
                disabled={downloadingId === selectedApp.id}
                style={[styles.modalPdfBtn, { backgroundColor: colors.brand }]}
              >
                <FileDown size={15} color="#fff" />
                <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>PDF 저장 · 공유</Text>
              </SpringPressable>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 22,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 22, fontWeight: '800', color: '#fff' },
  name: { fontSize: 20, fontWeight: '800', color: '#fff' },
  email: { fontSize: 12, color: 'rgba(199,210,254,0.8)', marginTop: 2 },
  roleRow: { flexDirection: 'row', gap: 6, marginTop: 6 },
  roleBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2dd4bf',
    backgroundColor: 'rgba(45,212,191,0.16)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden',
  },
  permBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#e0e7ff',
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden',
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  pdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  themeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 11,
    borderRadius: 13,
    borderWidth: 1,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 15,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 10,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 16,
    borderWidth: 1,
  },
  shortcutCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 13,
    borderRadius: 16,
    borderWidth: 1,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
  },
  statusChoice: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  ansRow: {
    paddingVertical: 10,
  },
  modalPdfBtn: {
    marginTop: 12,
    height: 46,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});
