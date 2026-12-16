import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  Image,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Building2,
  PawPrint,
  ShieldCheck,
  Stethoscope,
  Heart,
  HandHeart,
  QrCode,
  PlusCircle,
  Pill,
  Sparkles,
  ChevronRight,
  Clock,
} from 'lucide-react-native';
import { dashboardApi } from '../../api/dashboard';
import { sheltersApi } from '../../api/shelters';
import { resolveMediaUrl } from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { getRoleLabel } from '../../constants/roles';
import { DashboardStats, ShelterMedicationItem } from '../../types';
import {
  AmbientOrbs,
  FadeSlideIn,
  PulseDot,
  ShimmerBlock,
  SpringPressable,
} from '../../components/ui/AnimatedPrimitives';

function getDaysUntil(dateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateStr}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export default function DashboardScreen() {
  const { user, permissions } = useAuth();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [urgentMeds, setUrgentMeds] = useState<{ shelterName: string; item: ShelterMedicationItem; diff: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const data: DashboardStats = await dashboardApi.getStats();
      setStats(data);

      // Load upcoming/urgent medications across visible shelters (non-blocking)
      const shelters = data.shelterSummary || [];
      const medResults = await Promise.all(
        shelters.slice(0, 6).map(async (s) => {
          try {
            const res = await sheltersApi.getMedications(s.id);
            return (res.medications || [])
              .map((item) => ({ shelterName: s.name, item, diff: getDaysUntil(item.nextDate) }))
              .filter((x) => x.diff <= 7);
          } catch {
            return [];
          }
        })
      );
      setUrgentMeds(medResults.flat().sort((a, b) => a.diff - b.diff));
    } catch {
      // handled silently
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const isSuper = user?.role === 'SUPER_ADMIN';
  const isAdmin = isSuper || user?.role === 'SHELTER_ADMIN';
  const isAdoptionTeam = user?.role === 'ADOPTION_TEAM';
  const canViewDogs = isAdmin || Boolean(permissions?.dog_view);
  const canViewHospital = Boolean(permissions?.hospital_view) || isAdmin;
  const canViewPortal = Boolean(permissions?.adopt_portal_view) || isAdmin;
  const canViewShelter =
    isAdmin ||
    Boolean(permissions?.cage_view) ||
    Boolean(permissions?.cage_transfer) ||
    Boolean(permissions?.cage_status_change);
  const goShelter = () =>
    isAdoptionTeam
      ? navigation.navigate('Management', { screen: 'ShelterQuick', initial: false })
      : navigation.navigate('Shelter', { screen: 'ShelterList' });

  const statCards = stats
    ? [
        { label: '전체 보호소', value: stats.totalShelters ?? 0, icon: Building2, color: '#3b82f6', onPress: canViewShelter ? goShelter : undefined },
        { label: '전체 강아지', value: stats.totalDogs ?? 0, icon: PawPrint, color: '#22c55e', onPress: canViewDogs ? () => navigation.navigate('Dogs', { screen: 'DogList' }) : undefined },
        { label: '보호 중', value: stats.inShelterDogs ?? 0, icon: ShieldCheck, color: '#14b8a6', onPress: canViewDogs ? () => navigation.navigate('Dogs', { screen: 'DogList' }) : undefined },
        { label: '병원 입원', value: stats.hospitalDogs ?? 0, icon: Stethoscope, color: '#f59e0b', onPress: canViewHospital ? () => navigation.navigate('Hospital', { screen: 'HospitalList' }) : undefined },
        { label: '임시 보호', value: stats.fosterDogs ?? 0, icon: HandHeart, color: '#a855f7', onPress: canViewDogs ? () => navigation.navigate('Dogs', { screen: 'DogList' }) : undefined },
        { label: '입양 완료', value: stats.adoptedDogs ?? 0, icon: Heart, color: '#f43f5e', onPress: canViewDogs ? () => navigation.navigate('Dogs', { screen: 'DogList' }) : undefined },
      ]
    : [];

  const hour = new Date().getHours();
  const timeGreeting =
    hour < 12 ? '좋은 아침이에요' : hour < 18 ? '활기찬 오후예요' : '오늘도 수고 많으셨어요';

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 110 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brandLight} />
        }
      >
        {/* Premium Gradient Hero Header */}
        <LinearGradient
          colors={['#15184c', '#23266d', '#343996']}
          style={[styles.hero, { paddingTop: Math.max(insets.top + 16, 48) }]}
        >
          <AmbientOrbs />
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.rolePill}>
                <Sparkles size={12} color="#2dd4bf" />
                <Text style={styles.rolePillText}>{getRoleLabel(user?.role || '')}</Text>
              </View>
              <Text style={styles.greeting}>{timeGreeting}, {user?.name || '관리자'}님</Text>
              <Text style={styles.subGreeting}>
                {user?.shelter?.name ? `${user.shelter.name} · ` : ''}CARE 보호소 통합 운영 현황
              </Text>
            </View>
            <View style={styles.avatarRing}>
              <Text style={styles.avatarText}>{user?.name?.[0] || 'C'}</Text>
            </View>
          </View>

          {/* Quick Actions Bar */}
          <View style={styles.quickRow}>
            {canViewDogs && (
              <SpringPressable
                onPress={() => navigation.navigate('Dogs', { screen: 'QRScan', initial: false })}
                style={styles.quickBtn}
              >
                <QrCode size={18} color="#2dd4bf" />
                <Text style={styles.quickLabel}>QR 스캔</Text>
              </SpringPressable>
            )}
            {canViewDogs && (permissions?.dog_create || isAdmin) && (
              <SpringPressable
                onPress={() => navigation.navigate('Dogs', { screen: 'DogAdd', initial: false })}
                style={styles.quickBtn}
              >
                <PlusCircle size={18} color="#818cf8" />
                <Text style={styles.quickLabel}>강아지 등록</Text>
              </SpringPressable>
            )}
            {canViewShelter && (
              <SpringPressable
                onPress={goShelter}
                style={styles.quickBtn}
              >
                <Pill size={18} color="#fbbf24" />
                <Text style={styles.quickLabel}>투약 일정</Text>
              </SpringPressable>
            )}
            {canViewHospital && (
              <SpringPressable
                onPress={() => navigation.navigate('Hospital')}
                style={styles.quickBtn}
              >
                <Stethoscope size={18} color="#fb7185" />
                <Text style={styles.quickLabel}>병원 현황</Text>
              </SpringPressable>
            )}
          </View>
        </LinearGradient>

        <View style={styles.body}>
          {/* Urgent Medication Alert Banner */}
          {canViewShelter && urgentMeds.length > 0 && (
            <FadeSlideIn index={0}>
              <SpringPressable
                onPress={goShelter}
                style={[
                  styles.alertBanner,
                  {
                    backgroundColor: isDark ? 'rgba(244, 63, 94, 0.16)' : '#fff1f2',
                    borderColor: isDark ? 'rgba(244, 63, 94, 0.35)' : '#fecdd3',
                  },
                ]}
              >
                <PulseDot color="#f43f5e" size={9} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.alertTitle, { color: isDark ? '#fda4af' : '#be123c' }]}>
                    정기 투약 임박 · {urgentMeds.length}건
                  </Text>
                  <Text numberOfLines={1} style={[styles.alertSub, { color: colors.textMuted }]}>
                    {urgentMeds[0].shelterName} — {urgentMeds[0].item.name} (
                    {urgentMeds[0].diff < 0
                      ? `${Math.abs(urgentMeds[0].diff)}일 지남`
                      : urgentMeds[0].diff === 0
                      ? '오늘 투약'
                      : `D-${urgentMeds[0].diff}`}
                    )
                  </Text>
                </View>
                <ChevronRight size={18} color={colors.red} />
              </SpringPressable>
            </FadeSlideIn>
          )}

          {/* Shimmer Loading or Staggered Stat Grid */}
          {loading ? (
            <View style={styles.statGrid}>
              {Array.from({ length: 6 }).map((_, i) => (
                <View
                  key={i}
                  style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <ShimmerBlock width={34} height={34} borderRadius={12} isDark={isDark} />
                  <ShimmerBlock width={48} height={24} borderRadius={8} isDark={isDark} style={{ marginTop: 12 }} />
                  <ShimmerBlock width={64} height={12} borderRadius={6} isDark={isDark} style={{ marginTop: 6 }} />
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.statGrid}>
              {statCards.map((c, idx) => {
                const Icon = c.icon;
                return (
                  <FadeSlideIn key={c.label} index={idx} style={{ width: '48%' }}>
                    <SpringPressable
                      onPress={c.onPress}
                      disabled={!c.onPress}
                      style={[
                        styles.statCard,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <View style={[styles.statIconBox, { backgroundColor: `${c.color}20` }]}>
                        <Icon size={18} color={c.color} />
                      </View>
                      <Text style={[styles.statVal, { color: colors.text }]}>{c.value}</Text>
                      <Text style={[styles.statLabel, { color: colors.textMuted }]}>{c.label}</Text>
                    </SpringPressable>
                  </FadeSlideIn>
                );
              })}
            </View>
          )}

          {/* Adopt Portal Summary Card (only for roles with adopt_portal_view) */}
          {canViewPortal && stats?.adoptPortal && (
            <FadeSlideIn index={3}>
              <LinearGradient
                colors={isDark ? ['#1f2559', '#2b2459'] : ['#eef0fb', '#f5f3ff']}
                style={[styles.portalCard, { borderColor: colors.glassBorder }]}
              >
                <Text style={[styles.portalBadge, { color: colors.brandLight }]}>
                  CARE ADOPT · 공개 입양 포털
                </Text>
                <View style={styles.portalMetrics}>
                  <View style={styles.portalMetricItem}>
                    <Text style={[styles.portalMetricVal, { color: colors.text }]}>
                      {stats.adoptPortal.activeAnimals}
                    </Text>
                    <Text style={[styles.portalMetricLbl, { color: colors.textMuted }]}>공개 프로필</Text>
                  </View>
                  <View style={styles.portalMetricItem}>
                    <Text
                      style={[
                        styles.portalMetricVal,
                        { color: stats.adoptPortal.pendingApplications > 0 ? colors.red : colors.text },
                      ]}
                    >
                      {stats.adoptPortal.pendingApplications}
                    </Text>
                    <Text style={[styles.portalMetricLbl, { color: colors.textMuted }]}>신규 신청</Text>
                  </View>
                  <View style={styles.portalMetricItem}>
                    <Text
                      style={[
                        styles.portalMetricVal,
                        { color: stats.adoptPortal.dueTasks > 0 ? colors.amber : colors.text },
                      ]}
                    >
                      {stats.adoptPortal.dueTasks}
                    </Text>
                    <Text style={[styles.portalMetricLbl, { color: colors.textMuted }]}>오늘 일정</Text>
                  </View>
                </View>
              </LinearGradient>
            </FadeSlideIn>
          )}

          {/* Recent Dogs Carousel */}
          {stats?.recentDogs && stats.recentDogs.length > 0 && (
            <FadeSlideIn index={4} style={{ marginTop: 22 }}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>최근 등록 강아지</Text>
                {canViewDogs && (
                  <SpringPressable onPress={() => navigation.navigate('Dogs', { screen: 'DogList' })}>
                    <Text style={[styles.sectionMore, { color: colors.brandLight }]}>전체 보기 →</Text>
                  </SpringPressable>
                )}
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                {stats.recentDogs.slice(0, 8).map((dog) => {
                  const photo = resolveMediaUrl(dog.photo || dog.photoUrl);
                  return (
                    <SpringPressable
                      key={dog.id}
                      onPress={canViewDogs ? () => navigation.navigate('Dogs', { screen: 'DogDetail', params: { dogId: dog.id }, initial: false }) : undefined}
                      style={[
                        styles.dogChipCard,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      {photo ? (
                        <Image source={{ uri: photo }} style={styles.dogChipImg} />
                      ) : (
                        <View style={[styles.dogChipImg, { backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }]}>
                          <PawPrint size={24} color={colors.textMuted} />
                        </View>
                      )}
                      <View style={{ padding: 10 }}>
                        <Text numberOfLines={1} style={[styles.dogChipName, { color: colors.text }]}>
                          {dog.name}
                        </Text>
                        <Text numberOfLines={1} style={[styles.dogChipMeta, { color: colors.textMuted }]}>
                          {dog.shelter?.name || dog.breed || '-'}
                        </Text>
                      </View>
                    </SpringPressable>
                  );
                })}
              </ScrollView>
            </FadeSlideIn>
          )}

          {/* Recent Activity Feed */}
          {stats?.recentLogs && stats.recentLogs.length > 0 && (
            <FadeSlideIn index={5} style={{ marginTop: 22 }}>
              <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 10 }]}>최근 활동</Text>
              <View style={[styles.feedCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {stats.recentLogs.slice(0, 5).map((log, idx) => (
                  <View
                    key={log.id}
                    style={[
                      styles.feedRow,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                    ]}
                  >
                    <View style={[styles.feedDot, { backgroundColor: colors.brandSoft }]}>
                      <Clock size={13} color={colors.brandLight} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[styles.feedText, { color: colors.text }]}>
                        <Text style={{ fontWeight: '700' }}>{log.dog?.name || '강아지'}</Text> · {(log as any).notes || log.reason || (log as any).status || log.toStatus || '상태 변경'}
                      </Text>
                      <Text style={[styles.feedMeta, { color: colors.textMuted }]}>
                        {log.user?.name || '시스템'} · {log.createdAt?.slice(0, 10)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </FadeSlideIn>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
    marginBottom: 8,
  },
  rolePillText: {
    color: '#e0e7ff',
    fontSize: 11,
    fontWeight: '700',
  },
  greeting: {
    fontSize: 22,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -0.4,
  },
  subGreeting: {
    fontSize: 12,
    color: 'rgba(199,210,254,0.82)',
    marginTop: 3,
  },
  avatarRing: {
    width: 48,
    height: 48,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 19,
    fontWeight: '800',
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 20,
  },
  quickBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    gap: 5,
  },
  quickLabel: {
    color: '#f1f5f9',
    fontSize: 11,
    fontWeight: '700',
  },
  body: {
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 16,
  },
  alertTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  alertSub: {
    fontSize: 12,
    marginTop: 2,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  statCard: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
  },
  statIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statVal: {
    fontSize: 26,
    fontWeight: '800',
    marginTop: 10,
    letterSpacing: -0.6,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  portalCard: {
    marginTop: 18,
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
  },
  portalBadge: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    marginBottom: 12,
  },
  portalMetrics: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  portalMetricItem: {
    flex: 1,
    alignItems: 'center',
  },
  portalMetricVal: {
    fontSize: 22,
    fontWeight: '800',
  },
  portalMetricLbl: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  sectionMore: {
    fontSize: 12,
    fontWeight: '700',
  },
  dogChipCard: {
    width: 124,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  dogChipImg: {
    width: 124,
    height: 104,
  },
  dogChipName: {
    fontSize: 14,
    fontWeight: '800',
  },
  dogChipMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  feedCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  feedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  feedDot: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedText: {
    fontSize: 13,
  },
  feedMeta: {
    fontSize: 11,
    marginTop: 2,
  },
});
