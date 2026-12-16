import { appAlert } from '../../components/ui/AppDialogModal';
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
  TextInput,
  KeyboardAvoidingView,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {
  Shield,
  ShieldCheck,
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
  PawPrint,
  Stethoscope,
  Users,
  BarChart3,
  Settings,
  Sparkles,
  RefreshCw,
  ChevronRight,
  Crown,
  X,
} from 'lucide-react-native';
import { adoptPortalApi } from '../../api/dogs';
import client, { API_BASE_URL, WEB_BASE_URL } from '../../api/client';
import { APP_VERSION } from '../../constants/appVersion';
import { secureStorage } from '../../utils/secureStorage';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme, ThemeMode } from '../../contexts/ThemeContext';
import { getRoleLabel, UserRole } from '../../constants/roles';
import { AdoptApplication } from '../../types';
import { FadeSlideIn, SpringPressable, hapticTap } from '../../components/ui/AnimatedPrimitives';

const ROLE_HEADER_GRADIENTS: Record<string, [string, string]> = {
  [UserRole.SUPER_ADMIN]: ['#1e1b4b', '#4338ca'],
  [UserRole.SHELTER_ADMIN]: ['#1e2163', '#5b21b6'],
  [UserRole.SHELTER_MANAGER]: ['#0f2e4a', '#0f766e'],
  [UserRole.ADOPTION_TEAM]: ['#4c1d95', '#9d174d'],
  [UserRole.STAFF]: ['#15184c', '#2d3082'],
};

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

  const role = user?.role || '';
  const isSuper = role === UserRole.SUPER_ADMIN;
  const isAdmin = isSuper || role === UserRole.SHELTER_ADMIN;
  const isManager = role === UserRole.SHELTER_MANAGER;

  // Web layout.tsx와 동일한 역할 + 개별 권한 기준
  const canViewShelter =
    isAdmin ||
    Boolean(permissions?.cage_view) ||
    Boolean(permissions?.cage_transfer) ||
    Boolean(permissions?.cage_status_change);
  const canViewDogs = isAdmin || Boolean(permissions?.dog_view);
  const canViewHospital = isAdmin || Boolean(permissions?.hospital_view);
  const canViewAdoption = isAdmin || Boolean(permissions?.adoption_view);
  const canViewPortal = isAdmin || Boolean(permissions?.adopt_portal_view);
  const canManagePortal = isAdmin || Boolean(permissions?.adopt_portal_manage);
  const canViewUsers = isSuper || isAdmin || isManager || Boolean(permissions?.user_view);
  const canManagePermissions = isSuper;
  const canViewReports = isAdmin || Boolean(permissions?.report_excel) || Boolean(permissions?.report_system);
  const canManageSystem = isSuper || isAdmin;

  const [applications, setApplications] = useState<AdoptApplication[]>([]);
  const [selectedApp, setSelectedApp] = useState<AdoptApplication | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingPerms, setSyncingPerms] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // SUPER_ADMIN 모바일 앱 버전 배포 모달
  const [showVersionModal, setShowVersionModal] = useState(false);
  const [pubVersion, setPubVersion] = useState(APP_VERSION);
  const [pubNotes, setPubNotes] = useState('');
  const [pubUrl, setPubUrl] = useState(`${WEB_BASE_URL}/CARE-v2.apk`);
  const [pubForce, setPubForce] = useState(false);
  const [savingVersion, setSavingVersion] = useState(false);

  const loadPortal = useCallback(async () => {
    try {
      await refreshPermissions().catch(() => {});
      if (canViewPortal) {
        const ws = await adoptPortalApi.getWorkspace();
        setApplications((ws.applications || []).slice(0, 20));
      } else {
        setApplications([]);
      }
    } catch {} finally {
      setRefreshing(false);
    }
  }, [canViewPortal, refreshPermissions]);

  useFocusEffect(
    useCallback(() => {
      loadPortal();
    }, [loadPortal])
  );

  const handleManualSync = async () => {
    setSyncingPerms(true);
    try {
      await refreshPermissions();
      hapticTap('success');
      appAlert('동기화 완료', '최신 역할 및 권한 정보가 반영되었습니다.');
    } catch {
      hapticTap('warning');
      appAlert('동기화 실패', '서버에서 권한 정보를 불러오지 못했습니다.');
    } finally {
      setSyncingPerms(false);
    }
  };

  const openVersionPublisher = async () => {
    setShowVersionModal(true);
    try {
      const { data } = await client.get('/system/mobile-version');
      if (data?.version) setPubVersion(data.version);
      if (typeof data?.releaseNotes === 'string') setPubNotes(data.releaseNotes);
      if (data?.downloadUrl) setPubUrl(data.downloadUrl);
      setPubForce(Boolean(data?.forceUpdate));
    } catch {}
  };

  const handleSaveMobileVersion = async () => {
    setSavingVersion(true);
    try {
      await client.put('/system/mobile-version', {
        version: pubVersion.trim(),
        releaseNotes: pubNotes.trim(),
        downloadUrl: pubUrl.trim(),
        forceUpdate: pubForce,
      });
      hapticTap('success');
      setShowVersionModal(false);
      appAlert('배포 설정 완료', `v${pubVersion.trim()} 업데이트 팝업이 활성화되었습니다.`);
    } catch (e: any) {
      hapticTap('warning');
      appAlert('저장 실패', e?.response?.data?.error || '버전 설정을 저장하지 못했습니다.');
    } finally {
      setSavingVersion(false);
    }
  };

  const handleUpdateAppStatus = async (appId: string, newStatus: string) => {
    setUpdatingStatus(true);
    try {
      await adoptPortalApi.updateApplication(appId, { status: newStatus });
      hapticTap('success');
      setSelectedApp((prev) => (prev ? { ...prev, status: newStatus } : prev));
      await loadPortal();
    } catch {
      hapticTap('warning');
      appAlert('오류', '신청 상태를 변경하지 못했습니다.');
    } finally {
      setUpdatingStatus(false);
    }
  };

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
        appAlert('저장 완료', 'PDF 파일이 저장되었습니다.');
      }
    } catch {
      hapticTap('warning');
      appAlert('오류', '신청서 PDF를 불러오지 못했습니다.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleLogout = () => {
    appAlert('로그아웃', '정말 로그아웃하시겠습니까?', [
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

  const headerGradient = ROLE_HEADER_GRADIENTS[role] || ['#15184c', '#2d3082'];

  const hasOpsMenus = canViewShelter || canViewDogs || canViewHospital;
  const hasAdminMenus = canViewUsers || canManagePermissions || canViewReports || canManageSystem;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <LinearGradient
        colors={headerGradient}
        style={[styles.header, { paddingTop: Math.max(insets.top + 14, 46) }]}
      >
        <View style={styles.profileRow}>
          <View style={[styles.avatar, isSuper && { borderWidth: 2, borderColor: '#fbbf24' }]}>
            {isSuper ? (
              <Crown size={24} color="#fbbf24" />
            ) : (
              <Text style={styles.avatarText}>{user?.name?.[0] || 'C'}</Text>
            )}
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.name}>{user?.name || '관리자'}</Text>
            </View>
            <Text style={styles.email}>{user?.email}</Text>
            <View style={styles.roleRow}>
              <Text
                style={[
                  styles.roleBadge,
                  isSuper && { backgroundColor: 'rgba(251,191,36,0.25)', color: '#fde68a' },
                ]}
              >
                {getRoleLabel(role)}
              </Text>
              <Text style={styles.permBadge}>
                {isSuper ? '전체 권한 활성' : `권한 ${activePermCount}개 활성`}
              </Text>
              {user?.shelter?.name ? (
                <Text style={styles.shelterTag}>{user.shelter.name}</Text>
              ) : null}
            </View>
          </View>
          <SpringPressable
            onPress={handleManualSync}
            disabled={syncingPerms}
            style={styles.syncBtn}
          >
            <RefreshCw size={16} color="#fff" />
          </SpringPressable>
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
        {/* Group 1: 보호소 운영 (웹 사이드바와 동일) */}
        {hasOpsMenus && (
          <FadeSlideIn index={0}>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.groupTitle, { color: colors.textMuted }]}>보호소 운영</Text>
              <View style={{ gap: 8, marginTop: 10 }}>
                {canViewShelter && (
                  <MenuRow
                    icon={Building2}
                    iconColor={colors.teal}
                    title="보호소 · 정기 투약 관리"
                    subtitle="보호소별 강아지 현황 및 월간/연간 투약 일정"
                    onPress={() => navigation.navigate('ShelterQuick')}
                    colors={colors}
                  />
                )}
                {canViewDogs && (
                  <MenuRow
                    icon={PawPrint}
                    iconColor={colors.green}
                    title="강아지 관리"
                    subtitle="전체 강아지 목록, 등록, QR 스캔"
                    onPress={() => navigation.navigate('Dogs', { screen: 'DogList' })}
                    colors={colors}
                  />
                )}
                {canViewHospital && (
                  <MenuRow
                    icon={Stethoscope}
                    iconColor={colors.amber}
                    title="병원 관리"
                    subtitle="입원·진료 중 개체 및 검사 기록"
                    onPress={() => navigation.navigate('HospitalQuick')}
                    colors={colors}
                  />
                )}
              </View>
            </View>
          </FadeSlideIn>
        )}

        {/* Group 2: 입양 · 포털 */}
        {(canViewAdoption || canViewPortal) && (
          <FadeSlideIn index={1}>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.groupTitle, { color: colors.textMuted }]}>입양 · 포털</Text>
              <View style={{ gap: 8, marginTop: 10 }}>
                {canViewAdoption && (
                  <MenuRow
                    icon={HeartHandshake}
                    iconColor={colors.purple}
                    title="입양 · 임시보호 관리"
                    subtitle="임시보호 가능, 임보 중, 입양 완료 개체"
                    onPress={() => navigation.navigate('AdoptionList')}
                    colors={colors}
                  />
                )}
                {canViewPortal && (
                  <MenuRow
                    icon={Globe}
                    iconColor={colors.brandLight}
                    title="입양 포털 전체 관리 (웹)"
                    subtitle="공고 게시, 신청서 전체 심사, 상태 관리"
                    external
                    onPress={() => Linking.openURL(`${WEB_BASE_URL}/shelter/adopt-portal`)}
                    colors={colors}
                  />
                )}
              </View>

              {canViewPortal && (
                <View style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: colors.text, marginBottom: 8 }}>
                    최근 접수 신청서 ({applications.length})
                  </Text>
                  {applications.length === 0 ? (
                    <Text style={{ color: colors.textMuted, fontSize: 12.5, paddingVertical: 6 }}>
                      접수된 신청서가 없습니다.
                    </Text>
                  ) : (
                    <View style={{ gap: 8 }}>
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
                            <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.text }}>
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
              )}
            </View>
          </FadeSlideIn>
        )}

        {/* Group 3: 관리자 · 설정 (역할 & 권한이 있는 사용자에게만 표시!) */}
        {hasAdminMenus && (
          <FadeSlideIn index={2}>
            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: isSuper ? 'rgba(251,191,36,0.35)' : colors.border,
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={[styles.groupTitle, { color: isSuper ? '#f59e0b' : colors.textMuted }]}>
                  {isSuper ? '최고 관리자 · 시스템 메뉴' : '관리 · 보고서'}
                </Text>
                <Text style={{ fontSize: 10.5, fontWeight: '700', color: colors.textMuted }}>
                  {getRoleLabel(role)} 전용
                </Text>
              </View>

              <View style={{ gap: 8, marginTop: 10 }}>
                {canViewUsers && (
                  <MenuRow
                    icon={Users}
                    iconColor="#3b82f6"
                    title="사용자 관리"
                    subtitle="계정 목록, 역할 및 담당 보호소 조회"
                    onPress={() => navigation.navigate('UsersAdmin')}
                    colors={colors}
                  />
                )}
                {canManagePermissions && (
                  <MenuRow
                    icon={ShieldCheck}
                    iconColor="#f59e0b"
                    title="권한 관리 (웹)"
                    subtitle="역할별 · 개별 사용자 권한 즉시 설정"
                    external
                    onPress={() => Linking.openURL(`${WEB_BASE_URL}/shelter/permissions`)}
                    colors={colors}
                  />
                )}
                {canViewReports && (
                  <MenuRow
                    icon={BarChart3}
                    iconColor="#14b8a6"
                    title="보고서 · 엑셀 내보내기 (웹)"
                    subtitle="보호소 현황 통계 및 엑셀 다운로드"
                    external
                    onPress={() => Linking.openURL(`${WEB_BASE_URL}/shelter/reports`)}
                    colors={colors}
                  />
                )}
                {canManageSystem && (
                  <MenuRow
                    icon={Settings}
                    iconColor="#a855f7"
                    title="시스템 관리 · 백업 · 업데이트 (웹)"
                    subtitle="DB 백업/복원, 메일 알림, GitHub 서버 업데이트"
                    external
                    onPress={() => Linking.openURL(`${WEB_BASE_URL}/shelter/system`)}
                    colors={colors}
                  />
                )}
                {isSuper && (
                  <MenuRow
                    icon={Sparkles}
                    iconColor="#ec4899"
                    title="모바일 앱 업데이트 팝업 배포"
                    subtitle="새 APK 버전 안내 및 강제 업데이트 설정"
                    onPress={openVersionPublisher}
                    colors={colors}
                  />
                )}
              </View>
            </View>
          </FadeSlideIn>
        )}

        {/* Security & Biometrics */}
        <FadeSlideIn index={3}>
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
        <FadeSlideIn index={4}>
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
        <FadeSlideIn index={5}>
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
            CARE 보호소 통합 관리 앱 v{APP_VERSION} · carekorea.cloud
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
                style={[styles.pdfFullBtn, { backgroundColor: colors.brand }]}
              >
                <FileDown size={15} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>신청서 PDF 저장 / 공유</Text>
              </SpringPressable>
            )}
          </View>
        </View>
      </Modal>

      {/* SUPER_ADMIN Mobile App Version Publisher Modal */}
      <Modal visible={showVersionModal} transparent animationType="fade" onRequestClose={() => setShowVersionModal(false)}>
        <KeyboardAvoidingView style={styles.modalBg} behavior="padding">
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border, maxHeight: '85%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>모바일 앱 업데이트 배포</Text>
              <SpringPressable onPress={() => setShowVersionModal(false)}>
                <X size={20} color={colors.textMuted} />
              </SpringPressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={[styles.mLabel, { color: colors.textMuted }]}>최신 버전 (예: 2.1.1)</Text>
              <TextInput
                value={pubVersion}
                onChangeText={setPubVersion}
                placeholder="2.1.1"
                placeholderTextColor={colors.textMuted}
                style={[styles.mInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]}
              />

              <Text style={[styles.mLabel, { color: colors.textMuted }]}>APK 다운로드 URL (https://)</Text>
              <TextInput
                value={pubUrl}
                onChangeText={setPubUrl}
                autoCapitalize="none"
                placeholder="https://carekorea.cloud/CARE-v2.apk"
                placeholderTextColor={colors.textMuted}
                style={[styles.mInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]}
              />

              <Text style={[styles.mLabel, { color: colors.textMuted }]}>업데이트 안내 문구</Text>
              <TextInput
                value={pubNotes}
                onChangeText={setPubNotes}
                multiline
                placeholder="새 기능 및 버그 수정 내용을 입력하세요"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.mInput,
                  { height: 76, paddingTop: 10, textAlignVertical: 'top', color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 },
                ]}
              />

              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>강제 업데이트 (닫기 숨김)</Text>
                <Switch
                  value={pubForce}
                  onValueChange={setPubForce}
                  trackColor={{ false: colors.surface2, true: '#f43f5e' }}
                  thumbColor="#fff"
                />
              </View>

              <SpringPressable
                onPress={handleSaveMobileVersion}
                disabled={savingVersion}
                style={[styles.pdfFullBtn, { backgroundColor: colors.brand }]}
              >
                <Sparkles size={15} color="#fff" />
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>
                  {savingVersion ? '저장 중...' : '업데이트 팝업 배포 저장'}
                </Text>
              </SpringPressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function MenuRow({
  icon: Icon,
  iconColor,
  title,
  subtitle,
  external,
  onPress,
  colors,
}: {
  icon: any;
  iconColor: string;
  title: string;
  subtitle: string;
  external?: boolean;
  onPress: () => void;
  colors: any;
}) {
  return (
    <SpringPressable
      onPress={onPress}
      style={[
        styles.menuRow,
        { backgroundColor: colors.surface2, borderColor: colors.border },
      ]}
    >
      <View style={[styles.menuIconBox, { backgroundColor: `${iconColor}20` }]}>
        <Icon size={18} color={iconColor} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>{title}</Text>
        <Text style={{ fontSize: 11.5, color: colors.textMuted, marginTop: 1 }} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      {external ? (
        <ExternalLink size={15} color={colors.textMuted} />
      ) : (
        <ChevronRight size={16} color={colors.textMuted} />
      )}
    </SpringPressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingHorizontal: 18,
    paddingBottom: 22,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 22, fontWeight: '900', color: '#fff' },
  name: { fontSize: 19, fontWeight: '900', color: '#fff' },
  email: { fontSize: 12, color: 'rgba(224,231,255,0.78)', marginTop: 2 },
  roleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 },
  roleBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#99f6e4',
    backgroundColor: 'rgba(20,184,166,0.25)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden',
  },
  permBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#e0e7ff',
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden',
  },
  shelterTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#c7d2fe',
    backgroundColor: 'rgba(79,86,232,0.35)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden',
  },
  syncBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
  },
  groupTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  menuIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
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
    gap: 6,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
  },
  logoutBtn: {
    height: 52,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
  },
  statusChoice: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  ansRow: {
    paddingVertical: 10,
  },
  pdfFullBtn: {
    marginTop: 12,
    height: 46,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  mLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  mInput: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    fontSize: 14,
    marginBottom: 12,
  },
});
