import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator, RefreshControl, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { dogsApi } from '../../api/dogs';
import { fosterApi } from '../../api/adoption';
import { colors } from '../../constants/colors';

export default function AdoptionListScreen() {
  const navigation = useNavigation<any>();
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
      setFosters(fosterData.fosters || fosterData);
    } catch (e) {
      console.warn('Adoption load error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { load(); }, []);

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.tealLight} size="large" /></View>;

  const data = tab === 'eligible' ? eligible : fosters;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>입양 관리</Text>
        <View style={[styles.countBadge, { backgroundColor: colors.purple + '30' }]}>
          <Text style={[styles.countText, { color: colors.purple }]}>
            {tab === 'eligible' ? `가능 ${eligible.length}마리` : `진행중 ${fosters.length}마리`}
          </Text>
        </View>
      </View>

      {/* 탭 */}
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
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={colors.tealLight}
          />
        }
        renderItem={({ item }) => {
          const dogId = tab === 'eligible' ? item.id : item.dogId || item.dog?.id;
          const dogName = tab === 'eligible' ? item.name : item.dog?.name;
          const subtitle = tab === 'eligible'
            ? `${item.breed || '혼합견'} · ${item.shelter?.name || ''}`
            : `임시보호자: ${item.fosterName} · ${new Date(item.startDate).toLocaleDateString('ko-KR')}`;

          return (
            <TouchableOpacity
              style={styles.card}
              onPress={() => dogId && navigation.navigate('Dogs', { screen: 'DogDetail', params: { dogId } })}
              activeOpacity={0.75}
            >
              <View style={[styles.icon, { backgroundColor: colors.purple + '25' }]}>
                <Text style={{ fontSize: 24 }}>❤️</Text>
              </View>
              <View style={styles.info}>
                <Text style={styles.name}>{dogName}</Text>
                <Text style={styles.meta}>{subtitle}</Text>
              </View>
              <View style={styles.rightCol}>
                <View style={[styles.badge, { backgroundColor: colors.purple + '25' }]}>
                  <Text style={[styles.badgeText, { color: colors.purple }]}>
                    {tab === 'eligible' ? '가능' : '진행중'}
                  </Text>
                </View>
                <Text style={styles.arrow}>›</Text>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={{ fontSize: 48 }}>❤️</Text>
            <Text style={styles.emptyText}>데이터가 없습니다</Text>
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
    paddingHorizontal: 18, paddingVertical: 14,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  title: { fontSize: 20, fontWeight: '900', color: colors.text },
  countBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  countText: { fontSize: 13, fontWeight: '700' },
  tabs: {
    flexDirection: 'row', backgroundColor: colors.surface,
    paddingHorizontal: 14, paddingBottom: 12, paddingTop: 8, gap: 8,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center', backgroundColor: colors.surface2 },
  tabActive: { backgroundColor: colors.teal + '30' },
  tabText: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  tabActiveText: { color: colors.tealLight },
  list: { padding: 14, gap: 10, paddingBottom: 30 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16, borderWidth: 1, borderColor: colors.border,
    padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  icon: { width: 50, height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, gap: 4 },
  name: { fontSize: 17, fontWeight: '900', color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted },
  rightCol: { alignItems: 'center', gap: 4 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  arrow: { fontSize: 20, color: colors.textMuted },
  empty: { alignItems: 'center', justifyContent: 'center', paddingTop: 80, gap: 12 },
  emptyText: { color: colors.textMuted, fontSize: 16 },
});
