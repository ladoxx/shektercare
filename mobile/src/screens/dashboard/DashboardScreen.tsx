import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../contexts/AuthContext';
import { dashboardApi } from '../../api/dashboard';
import { colors } from '../../constants/colors';
import { UserRole, getRoleText, getRoleColor } from '../../constants/roles';
import { StatCard } from '../../components/ui/StatCard';
import { DogStatusBadge } from '../../components/ui/Badge';
import { DashboardStats } from '../../types';

export default function DashboardScreen() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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
        <ActivityIndicator color={colors.tealLight} size="large" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.hi}>안녕하세요 👋</Text>
          <Text style={styles.name}>{user?.name}</Text>
        </View>
        <View style={[styles.rolePill, { backgroundColor: getRoleColor(user?.role || '') + '25' }]}>
          <Text style={[styles.roleText, { color: getRoleColor(user?.role || '') }]}>
            {getRoleText(user?.role || '')}
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.tealLight} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Stats Grid */}
        <Text style={styles.sectionTitle}>통계 현황</Text>
        <View style={styles.grid2}>
          <StatCard emoji="🐕" value={stats?.totalDogs ?? 0} label="전체 강아지" accentColor={colors.teal} />
          <StatCard emoji="🏠" value={stats?.shelterCount ?? 0} label="보호소" accentColor={colors.blue} />
          <StatCard emoji="🏥" value={stats?.hospitalCount ?? 0} label="치료 중" accentColor={colors.amber} />
          <StatCard emoji="❤️" value={stats?.adoptionReadyCount ?? 0} label="입양 가능" accentColor={colors.red} />
        </View>

        {/* Recent Dogs */}
        {stats?.recentDogs && stats.recentDogs.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>최근 등록</Text>
            {stats.recentDogs.slice(0, 5).map(dog => (
              <View key={dog.id} style={styles.dogRow}>
                <View style={[styles.dogIcon, { backgroundColor: colors.teal + '25' }]}>
                  {dog.photoUrl
                    ? null
                    : <Text style={{ fontSize: 20 }}>🐶</Text>
                  }
                </View>
                <View style={styles.dogInfo}>
                  <Text style={styles.dogName}>{dog.name}</Text>
                  <Text style={styles.dogMeta}>
                    {dog.shelter?.name} {dog.cage ? `· 케이지 ${dog.cage.number}번` : ''}
                  </Text>
                </View>
                <DogStatusBadge status={dog.status} />
              </View>
            ))}
          </>
        )}

        {/* Shelter Stats */}
        {stats?.shelterStats && stats.shelterStats.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>보호소별 현황</Text>
            {stats.shelterStats.map(s => (
              <View key={s.id} style={styles.shelterCard}>
                <View style={styles.shelterHeader}>
                  <Text style={styles.shelterName}>{s.name}</Text>
                  <Text style={styles.shelterCage}>케이지 {s.occupiedCount}/{s.cageCount}</Text>
                </View>
                <View style={styles.progressBg}>
                  <View style={[
                    styles.progressFill,
                    { width: `${s.cageCount > 0 ? (s.occupiedCount / s.cageCount) * 100 : 0}%` as any }
                  ]} />
                </View>
                <Text style={styles.shelterDogs}>강아지 {s.dogCount}마리</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  header: {
    backgroundColor: colors.surface,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  hi: { fontSize: 13, color: colors.textMuted },
  name: { fontSize: 20, fontWeight: '900', color: colors.text },
  rolePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  roleText: { fontSize: 10, fontWeight: '700' },
  scroll: { flex: 1 },
  content: { padding: 12, gap: 10, paddingBottom: 20 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: -4,
    marginTop: 4,
  },
  grid2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dogRow: {
    backgroundColor: colors.surface,
    borderRadius: 13,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dogIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dogInfo: { flex: 1 },
  dogName: { fontSize: 15, fontWeight: '700', color: colors.text },
  dogMeta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  shelterCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  shelterHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  shelterName: { fontSize: 13, fontWeight: '700', color: colors.text },
  shelterCage: { fontSize: 11, color: colors.textMuted },
  progressBg: {
    height: 4,
    backgroundColor: colors.surface2,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.tealLight,
    borderRadius: 2,
  },
  shelterDogs: { fontSize: 10, color: colors.textMuted },
});
