import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dogsApi } from '../../api/dogs';
import { colors } from '../../constants/colors';
import { HospitalRecord } from '../../types';

export default function HospitalListScreen() {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const data = await dogsApi.getHospitalList();
      setRecords(data);
    } catch {}
    finally { setLoading(false); setRefreshing(false); }
  };

  useEffect(() => { load(); }, []);

  const getDaysBadge = (date: string) => {
    const days = Math.floor((Date.now() - new Date(date).getTime()) / 86400000);
    const color = days > 14 ? colors.red : days > 7 ? colors.amber : colors.green;
    return { label: `D+${days}`, color };
  };

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.tealLight} /></View>;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>병원 관리</Text>
        <View style={[styles.countBadge, { backgroundColor: colors.amber + '25' }]}>
          <Text style={[styles.countText, { color: colors.amber }]}>치료 중 {records.length}마리</Text>
        </View>
      </View>

      <FlatList
        data={records}
        keyExtractor={r => r.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.tealLight} />
        }
        renderItem={({ item }) => {
          const daysBadge = getDaysBadge(item.hospitalDate || item.createdAt);
          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={[styles.icon, { backgroundColor: colors.amber + '25' }]}>
                  <Text style={{ fontSize: 20 }}>🐕</Text>
                </View>
                <View style={styles.info}>
                  <Text style={styles.name}>{item.dog?.name || '이름 없음'}</Text>
                  <Text style={styles.meta}>
                    {item.hospitalDate ? new Date(item.hospitalDate).toLocaleDateString('ko-KR') : '-'}
                    {item.dog?.cage ? ` · 케이지 ${item.dog.cage.number}번` : ''}
                  </Text>
                </View>
                <View style={[styles.daysBadge, { backgroundColor: daysBadge.color + '25' }]}>
                  <Text style={[styles.daysText, { color: daysBadge.color }]}>{daysBadge.label}</Text>
                </View>
              </View>

              {item.reason && (
                <>
                  <View style={styles.divider} />
                  <Text style={styles.reason}>{item.reason}</Text>
                </>
              )}

              {item.veterinarian && (
                <Text style={styles.vet}>👨‍⚕️ {item.veterinarian}</Text>
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.center}>
            <Text style={{ color: colors.textMuted }}>치료 중인 강아지가 없습니다</Text>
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { fontSize: 20, fontWeight: '900', color: colors.text },
  countBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  countText: { fontSize: 11, fontWeight: '700' },
  list: { padding: 12, gap: 10, paddingBottom: 20 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700', color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  daysBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20 },
  daysText: { fontSize: 10, fontWeight: '700' },
  divider: { height: 1, backgroundColor: colors.border },
  reason: { fontSize: 11, color: colors.textMuted, lineHeight: 16 },
  vet: { fontSize: 10, color: colors.textMuted },
});
