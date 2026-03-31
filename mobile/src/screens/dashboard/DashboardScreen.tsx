import React, { useEffect, useState, useMemo } from 'react';
import {
  View, Text, ScrollView, StyleSheet, RefreshControl,
  ActivityIndicator, TouchableOpacity, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../../contexts/AuthContext';
import { useFontSize } from '../../contexts/FontSizeContext';
import { useColors } from '../../contexts/ThemeContext';
import { dashboardApi } from '../../api/dashboard';
import { getDogPhotoUrl } from '../../utils/photo';
import { getRoleText, getRoleColor } from '../../constants/roles';
import { DogStatusBadge } from '../../components/ui/Badge';
import { DashboardStats } from '../../types';

export default function DashboardScreen() {
  const c = useColors();
  const { user } = useAuth();
  const { fs } = useFontSize();
  const navigation = useNavigation<any>();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const styles = useMemo(() => createStyles(c), [c]);

  const load = async () => {
    try {
      const data = await dashboardApi.getStats();
      setStats(data);
    } catch {}
    finally { setLoading(false); setRefreshing(false); }
  };

  useEffect(() => { load(); }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={c.tealLight} size="large" />
      </View>
    );
  }

  const roleColor = getRoleColor(user?.role || '');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* ── 헤더 ── */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={[styles.hi, { fontSize: fs(13) }]}>안녕하세요 👋</Text>
          <Text style={[styles.name, { fontSize: fs(22) }]}>{user?.name}</Text>
        </View>
        <View style={[styles.rolePill, { backgroundColor: roleColor + '20' }]}>
          <Text style={[styles.roleText, { color: roleColor, fontSize: fs(12) }]}>
            {getRoleText(user?.role || '')}
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={c.tealLight}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* ── 통계 카드 ── */}
        <View style={styles.grid}>
          <BigStatCard
            emoji="🐕" value={stats?.totalDogs ?? 0}
            label="전체 강아지" color={c.tealLight} fs={fs}
            onPress={() => navigation.navigate('Dogs')}
          />
          <BigStatCard
            emoji="🏠" value={stats?.shelterCount ?? 0}
            label="보호소" color={c.blue} fs={fs}
            onPress={() => navigation.navigate('Tab2')}
          />
          <BigStatCard
            emoji="🏥" value={stats?.hospitalCount ?? 0}
            label="치료 중" color={c.amber} fs={fs}
            onPress={() => navigation.navigate('Hospital')}
          />
          <BigStatCard
            emoji="❤️" value={stats?.adoptionReadyCount ?? 0}
            label="임시보호 가능" color={c.purple} fs={fs}
          />
        </View>

        {/* ── 보호소별 현황 ── */}
        {stats?.shelterStats && stats.shelterStats.length > 0 && (
          <>
            <SectionHeader title="보호소별 현황" fs={fs} />
            {stats.shelterStats.map(s => {
              const pct = s.cageCount > 0 ? (s.occupiedCount / s.cageCount) * 100 : 0;
              const barColor = pct > 80 ? c.red : pct > 60 ? c.amber : c.tealLight;
              return (
                <TouchableOpacity
                  key={s.id}
                  style={styles.shelterCard}
                  onPress={() => navigation.navigate('Tab2')}
                  activeOpacity={0.75}
                >
                  <View style={styles.shelterRow}>
                    <View style={styles.shelterIconBox}>
                      <Text style={{ fontSize: fs(22) }}>🏠</Text>
                    </View>
                    <View style={{ flex: 1, gap: 6 }}>
                      <View style={styles.shelterTitleRow}>
                        <Text style={[styles.shelterName, { fontSize: fs(16) }]}>{s.name}</Text>
                        <Text style={[styles.shelterSub, { fontSize: fs(13) }]}>
                          강아지 {s.dogCount}마리
                        </Text>
                      </View>
                      {/* 프로그레스 바 */}
                      <View style={styles.progressBg}>
                        <View style={[styles.progressFill, {
                          width: `${pct}%` as any,
                          backgroundColor: barColor,
                        }]} />
                      </View>
                      <Text style={[styles.shelterCageText, { fontSize: fs(12), color: barColor }]}>
                        케이지 {s.occupiedCount}/{s.cageCount} 사용 중 ({Math.round(pct)}%)
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </>
        )}

        {/* ── 최근 등록 강아지 ── */}
        {stats?.recentDogs && stats.recentDogs.length > 0 && (
          <>
            <SectionHeader title="최근 등록" fs={fs} />
            {stats.recentDogs.slice(0, 6).map(dog => {
              const photoUri = getDogPhotoUrl(dog);
              return (
                <TouchableOpacity
                  key={dog.id}
                  style={styles.dogRow}
                  onPress={() => navigation.navigate('Dogs', { screen: 'DogDetail', params: { dogId: dog.id } })}
                  activeOpacity={0.75}
                >
                  <View style={styles.dogAvatar}>
                    {photoUri
                      ? <Image source={{ uri: photoUri }} style={styles.dogPhoto} />
                      : <Text style={{ fontSize: fs(22) }}>🐶</Text>
                    }
                  </View>
                  <View style={styles.dogInfo}>
                    <Text style={[styles.dogName, { fontSize: fs(16) }]}>{dog.name}</Text>
                    <Text style={[styles.dogMeta, { fontSize: fs(13) }]}>
                      {dog.breed || '혼합견'}
                      {dog.shelter?.name ? ` · ${dog.shelter.name}` : ''}
                      {dog.cage ? ` · ${(dog.cage as any).number}번` : ''}
                    </Text>
                  </View>
                  <View style={styles.dogRight}>
                    <DogStatusBadge status={dog.status} />
                    <Text style={[{ color: c.textMuted, fontSize: fs(18) }]}>›</Text>
                  </View>
                </TouchableOpacity>
              );
            })}

            <TouchableOpacity
              style={styles.moreBtn}
              onPress={() => navigation.navigate('Dogs')}
              activeOpacity={0.7}
            >
              <Text style={[styles.moreBtnText, { fontSize: fs(14) }]}>
                전체 강아지 보기 →
              </Text>
            </TouchableOpacity>
          </>
        )}

        <View style={{ height: 20 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function BigStatCard({ emoji, value, label, color, fs, onPress }: {
  emoji: string; value: number; label: string; color: string;
  fs: (n: number) => number; onPress?: () => void;
}) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const Wrapper = onPress ? TouchableOpacity : View;
  return (
    <Wrapper
      style={[styles.statCard, { borderColor: color + '40' }]}
      {...(onPress ? { onPress, activeOpacity: 0.75 } : {})}
    >
      <View style={[styles.statIcon, { backgroundColor: color + '20' }]}>
        <Text style={{ fontSize: fs(26) }}>{emoji}</Text>
      </View>
      <Text style={[styles.statValue, { fontSize: fs(32), color }]}>{value}</Text>
      <Text style={[styles.statLabel, { fontSize: fs(12) }]}>{label}</Text>
    </Wrapper>
  );
}

function SectionHeader({ title, fs }: { title: string; fs: (n: number) => number }) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  return (
    <Text style={[styles.sectionTitle, { fontSize: fs(11) }]}>{title}</Text>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.bg },
    center: { flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' },
    header: {
      backgroundColor: c.surface,
      paddingHorizontal: 18, paddingVertical: 16,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderBottomWidth: 1,
      borderBottomColor: c.border,
    },
    headerLeft: { gap: 2 },
    hi: { color: c.textMuted, fontWeight: '500' },
    name: { fontWeight: '900', color: c.text },
    rolePill: {
      paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
    },
    roleText: { fontWeight: '800' },
    scroll: { flex: 1 },
    content: { padding: 14, gap: 12, paddingBottom: 30 },
    sectionTitle: {
      fontWeight: '800', color: c.tealLight,
      letterSpacing: 1.2, textTransform: 'uppercase',
      marginTop: 6, marginBottom: 2,
    },
    // 통계 그리드
    grid: {
      flexDirection: 'row', flexWrap: 'wrap', gap: 10,
    },
    statCard: {
      width: '47%',
      backgroundColor: c.surface,
      borderRadius: 18, borderWidth: 1.5,
      padding: 16, gap: 8,
    },
    statIcon: {
      width: 48, height: 48, borderRadius: 14,
      alignItems: 'center', justifyContent: 'center',
    },
    statValue: { fontWeight: '900' },
    statLabel: { color: c.textMuted, fontWeight: '700' },
    // 보호소 카드
    shelterCard: {
      backgroundColor: c.surface,
      borderRadius: 16, borderWidth: 1, borderColor: c.border,
      padding: 14,
    },
    shelterRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
    shelterIconBox: {
      width: 48, height: 48, borderRadius: 14,
      backgroundColor: c.blue + '20',
      alignItems: 'center', justifyContent: 'center',
    },
    shelterTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    shelterName: { fontWeight: '800', color: c.text },
    shelterSub: { color: c.textMuted, fontWeight: '600' },
    progressBg: {
      height: 6, backgroundColor: c.surface2,
      borderRadius: 3, overflow: 'hidden',
    },
    progressFill: { height: '100%', borderRadius: 3 },
    shelterCageText: { fontWeight: '600' },
    // 강아지 행
    dogRow: {
      backgroundColor: c.surface,
      borderRadius: 14, borderWidth: 1, borderColor: c.border,
      padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12,
    },
    dogAvatar: {
      width: 50, height: 50, borderRadius: 14,
      backgroundColor: c.teal + '20',
      alignItems: 'center', justifyContent: 'center',
      overflow: 'hidden',
    },
    dogPhoto: { width: 50, height: 50 },
    dogInfo: { flex: 1, gap: 3 },
    dogName: { fontWeight: '800', color: c.text },
    dogMeta: { color: c.textMuted, fontWeight: '500' },
    dogRight: { alignItems: 'flex-end', gap: 4 },
    moreBtn: {
      backgroundColor: c.teal + '18',
      borderRadius: 12, padding: 14,
      alignItems: 'center',
      borderWidth: 1, borderColor: c.teal + '40',
    },
    moreBtnText: { color: c.tealLight, fontWeight: '800' },
  });
}
