import React, { useEffect, useState, useMemo } from 'react';
import {
  View, Text, FlatList, StyleSheet, ActivityIndicator,
  RefreshControl, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { dogsApi } from '../../api/dogs';
import { fosterApi } from '../../api/adoption';
import { useFontSize } from '../../contexts/FontSizeContext';
import { useColors } from '../../contexts/ThemeContext';

function daysSince(d: string) {
  return Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
}

export default function AdoptionListScreen() {
  const c = useColors();
  const navigation = useNavigation<any>();
  const { fs } = useFontSize();
  const [tab, setTab] = useState<'eligible' | 'foster'>('eligible');
  const [eligible, setEligible] = useState<any[]>([]);
  const [fosters, setFosters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const styles = useMemo(() => createStyles(c), [c]);

  const load = async () => {
    try {
      const [dogsData, fosterData] = await Promise.all([
        dogsApi.getAll({ fosterEligible: true, limit: 50 }),
        fosterApi.getAll({ status: 'ACTIVE' }),
      ]);
      setEligible(dogsData.dogs || dogsData || []);
      // Backend returns { records: [...] }
      setFosters(fosterData.records || fosterData.fosters || fosterData || []);
    } catch (e) {
      console.warn('Adoption load:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { load(); }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={c.tealLight} size="large" />
      </View>
    );
  }

  const data = tab === 'eligible' ? eligible : fosters;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* 헤더 */}
      <View style={styles.header}>
        <Text style={[styles.title, { fontSize: fs(20) }]}>입양 관리</Text>
        <View style={[styles.badge, {
          backgroundColor: (tab === 'eligible' ? c.purple : c.teal) + '25',
        }]}>
          <Text style={[styles.badgeText, {
            color: tab === 'eligible' ? c.purple : c.tealLight,
            fontSize: fs(13),
          }]}>
            {tab === 'eligible' ? `가능 ${eligible.length}마리` : `진행중 ${fosters.length}건`}
          </Text>
        </View>
      </View>

      {/* 탭 */}
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, tab === 'eligible' && styles.tabActive]}
          onPress={() => setTab('eligible')}
        >
          <Text style={[styles.tabText, tab === 'eligible' && styles.tabTextActive, { fontSize: fs(14) }]}>
            임시보호 가능 ({eligible.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'foster' && styles.tabActive]}
          onPress={() => setTab('foster')}
        >
          <Text style={[styles.tabText, tab === 'foster' && styles.tabTextActive, { fontSize: fs(14) }]}>
            임시보호 중 ({fosters.length})
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={data}
        keyExtractor={r => r.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={c.tealLight}
          />
        }
        renderItem={({ item }) => {
          if (tab === 'eligible') {
            // 임시보호 가능한 강아지 목록
            return (
              <TouchableOpacity
                style={styles.card}
                onPress={() => navigation.navigate('Dogs', { screen: 'DogDetail', params: { dogId: item.id } })}
                activeOpacity={0.75}
              >
                <View style={[styles.icon, { backgroundColor: c.purple + '25' }]}>
                  <Text style={{ fontSize: fs(24) }}>🐾</Text>
                </View>
                <View style={styles.info}>
                  <Text style={[styles.dogName, { fontSize: fs(17) }]}>{item.name}</Text>
                  <Text style={[styles.meta, { fontSize: fs(13) }]}>
                    {item.breed || '혼합견'}
                    {item.shelter?.name ? ` · ${item.shelter.name}` : ''}
                  </Text>
                  {item.age && (
                    <Text style={[styles.meta, { fontSize: fs(12) }]}>{item.age}살</Text>
                  )}
                </View>
                <View style={styles.rightCol}>
                  <View style={[styles.statusBadge, { backgroundColor: c.purple + '25' }]}>
                    <Text style={[styles.statusText, { color: c.purple, fontSize: fs(12) }]}>가능</Text>
                  </View>
                  <Text style={{ color: c.textMuted, fontSize: fs(20) }}>›</Text>
                </View>
              </TouchableOpacity>
            );
          } else {
            // 임시보호 진행 중 기록
            const dog = item.dog;
            const days = daysSince(item.startDate);
            const dayColor = days > 30 ? c.amber : c.tealLight;
            return (
              <TouchableOpacity
                style={styles.card}
                onPress={() => dog?.id && navigation.navigate('Dogs', { screen: 'DogDetail', params: { dogId: dog.id } })}
                activeOpacity={0.75}
              >
                <View style={[styles.icon, { backgroundColor: c.teal + '25' }]}>
                  <Text style={{ fontSize: fs(24) }}>🏡</Text>
                </View>
                <View style={styles.info}>
                  <Text style={[styles.dogName, { fontSize: fs(17) }]}>{dog?.name || '-'}</Text>
                  <Text style={[styles.meta, { fontSize: fs(13) }]}>
                    임시보호자: {item.fosterName}
                  </Text>
                  {item.fosterContact && (
                    <Text style={[styles.meta, { fontSize: fs(12) }]}>📞 {item.fosterContact}</Text>
                  )}
                  <Text style={[styles.meta, { fontSize: fs(12) }]}>
                    시작: {new Date(item.startDate).toLocaleDateString('ko-KR')}
                  </Text>
                </View>
                <View style={styles.rightCol}>
                  <View style={[styles.dayBadge, { backgroundColor: dayColor + '25' }]}>
                    <Text style={[styles.dayText, { color: dayColor, fontSize: fs(13) }]}>D+{days}</Text>
                  </View>
                  <Text style={{ color: c.textMuted, fontSize: fs(20) }}>›</Text>
                </View>
              </TouchableOpacity>
            );
          }
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={{ fontSize: 48 }}>
              {tab === 'eligible' ? '🐾' : '🏡'}
            </Text>
            <Text style={[styles.emptyText, { fontSize: fs(16) }]}>
              {tab === 'eligible' ? '임시보호 가능한 강아지가 없습니다' : '진행 중인 임시보호가 없습니다'}
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.bg },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg },
    header: {
      backgroundColor: c.surface,
      paddingHorizontal: 18, paddingVertical: 14,
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      borderBottomWidth: 1, borderBottomColor: c.border,
    },
    title: { fontWeight: '900', color: c.text },
    badge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
    badgeText: { fontWeight: '700' },
    tabs: {
      flexDirection: 'row', backgroundColor: c.surface,
      paddingHorizontal: 14, paddingBottom: 12, paddingTop: 8, gap: 8,
      borderBottomWidth: 1, borderBottomColor: c.border,
    },
    tab: {
      flex: 1, paddingVertical: 10, borderRadius: 12,
      alignItems: 'center', backgroundColor: c.surface2,
    },
    tabActive: { backgroundColor: c.teal + '30' },
    tabText: { fontWeight: '700', color: c.textMuted },
    tabTextActive: { color: c.tealLight },
    list: { padding: 14, gap: 10, paddingBottom: 30 },
    card: {
      backgroundColor: c.surface,
      borderRadius: 16, borderWidth: 1, borderColor: c.border,
      padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12,
    },
    icon: { width: 50, height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    info: { flex: 1, gap: 3 },
    dogName: { fontWeight: '900', color: c.text },
    meta: { color: c.textMuted },
    rightCol: { alignItems: 'center', gap: 6 },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
    statusText: { fontWeight: '700' },
    dayBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
    dayText: { fontWeight: '900' },
    empty: { alignItems: 'center', justifyContent: 'center', paddingTop: 80, gap: 12 },
    emptyText: { color: c.textMuted },
  });
}
