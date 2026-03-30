import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator, RefreshControl, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dogsApi } from '../../api/dogs';
import { fosterApi } from '../../api/adoption';
import { colors } from '../../constants/colors';

export default function AdoptionListScreen() {
  const [tab, setTab] = useState<'eligible' | 'foster'>('eligible');
  const [eligible, setEligible] = useState<any[]>([]);
  const [fosters, setFosters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const [dogsData, fosterData] = await Promise.all([
        dogsApi.getAll({ fosterEligible: true }),
        fosterApi.getAll({ status: 'ACTIVE' }),
      ]);
      setEligible(dogsData.dogs || dogsData);
      setFosters(fosterData);
    } catch {}
    finally { setLoading(false); setRefreshing(false); }
  };

  useEffect(() => { load(); }, []);

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.tealLight} /></View>;

  const data = tab === 'eligible' ? eligible : fosters;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>입양 관리</Text>
      </View>

      <View style={styles.tabs}>
        {[
          { key: 'eligible', label: `임시보호 가능 (${eligible.length})` },
          { key: 'foster', label: `임시보호 중 (${fosters.length})` },
        ].map(t => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tab, tab === t.key && styles.tabActive]}
            onPress={() => setTab(t.key as any)}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabActiveText]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={data}
        keyExtractor={r => r.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.tealLight} />
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={[styles.icon, { backgroundColor: colors.purple + '25' }]}>
              <Text style={{ fontSize: 20 }}>❤️</Text>
            </View>
            <View style={styles.info}>
              <Text style={styles.name}>{tab === 'eligible' ? item.name : item.dog?.name}</Text>
              <Text style={styles.meta}>
                {tab === 'eligible'
                  ? `${item.breed || '혼합견'} · ${item.shelter?.name}`
                  : `임시보호자: ${item.fosterName} · ${new Date(item.startDate).toLocaleDateString('ko-KR')}`
                }
              </Text>
            </View>
            <View style={[styles.badge, { backgroundColor: colors.purple + '25' }]}>
              <Text style={[styles.badgeText, { color: colors.purple }]}>
                {tab === 'eligible' ? '가능' : '진행중'}
              </Text>
            </View>
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.center}>
            <Text style={{ color: colors.textMuted }}>데이터가 없습니다</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  header: {
    backgroundColor: colors.surface,
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { fontSize: 16, fontWeight: '900', color: colors.text },
  tabs: { flexDirection: 'row', backgroundColor: colors.surface, paddingHorizontal: 12, paddingBottom: 8, gap: 8 },
  tab: { flex: 1, padding: 9, borderRadius: 10, alignItems: 'center', backgroundColor: colors.surface2 },
  tabActive: { backgroundColor: colors.teal + '30' },
  tabText: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
  tabActiveText: { color: colors.tealLight },
  list: { padding: 12, gap: 8, paddingBottom: 20 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 13,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  icon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1 },
  name: { fontSize: 13, fontWeight: '700', color: colors.text },
  meta: { fontSize: 10, color: colors.textMuted, marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 10, fontWeight: '700' },
});
