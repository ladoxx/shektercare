import React, { useEffect, useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, ActivityIndicator,
  RefreshControl, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { dogsApi } from '../../api/dogs';
import { colors } from '../../constants/colors';

function daysSince(dateStr: string) {
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / 86400000);
}

export default function HospitalListScreen() {
  const navigation = useNavigation<any>();
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const data = await dogsApi.getHospitalList();
      // backend { dogs: [...] } döndürür
      setRecords(data.dogs || data);
    } catch (e: any) {
      const status = e?.response?.status;
      if (status !== 401 && status !== 403) console.warn('Hospital load error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { load(); }, []);

  if (loading) {
    return (
      <View style={S.center}>
        <ActivityIndicator color={colors.tealLight} size="large" />
      </View>
    );
  }

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      <View style={S.header}>
        <Text style={S.title}>병원 관리</Text>
        <View style={[S.countBadge, { backgroundColor: colors.amber + '30' }]}>
          <Text style={[S.countText, { color: colors.amber }]}>치료 중 {records.length}마리</Text>
        </View>
      </View>

      <FlatList
        data={records}
        keyExtractor={r => r.id}
        contentContainerStyle={S.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={colors.tealLight}
          />
        }
        renderItem={({ item: dog }) => {
          const record = dog.hospitalRecords?.[0];
          const admitDate = record?.hospitalDate || dog.updatedAt;
          const days = daysSince(admitDate);
          const dayColor = days > 14 ? colors.red : days > 7 ? colors.amber : colors.green;

          return (
            <TouchableOpacity
              style={S.card}
              onPress={() => navigation.navigate('Dogs', { screen: 'DogDetail', params: { dogId: dog.id } })}
              activeOpacity={0.75}
            >
              {/* 상단 */}
              <View style={S.cardTop}>
                <View style={[S.icon, { backgroundColor: colors.amber + '25' }]}>
                  <Text style={S.iconEmoji}>🐕</Text>
                </View>
                <View style={S.info}>
                  <Text style={S.name}>{dog.name}</Text>
                  <Text style={S.meta}>
                    {dog.shelter?.name}
                    {dog.section ? ` · ${dog.section.name}` : ''}
                  </Text>
                  <Text style={S.meta}>
                    입원일: {new Date(admitDate).toLocaleDateString('ko-KR')}
                  </Text>
                </View>
                <View style={[S.daysBadge, { backgroundColor: dayColor + '25' }]}>
                  <Text style={[S.daysText, { color: dayColor }]}>D+{days}</Text>
                </View>
              </View>

              {/* 입원 정보 */}
              {(record?.reason || record?.hospitalName) && (
                <>
                  <View style={S.divider} />
                  {record.hospitalName && (
                    <Text style={S.detail}>🏥 {record.hospitalName}</Text>
                  )}
                  {record.reason && (
                    <Text style={S.detail}>📋 {record.reason}</Text>
                  )}
                  {record.department && (
                    <Text style={S.detail}>👨‍⚕️ {record.department}</Text>
                  )}
                </>
              )}
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={S.empty}>
            <Text style={S.emptyIcon}>🏥</Text>
            <Text style={S.emptyText}>현재 입원 중인 강아지가 없습니다</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const S = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  header: {
    backgroundColor: colors.surface,
    paddingHorizontal: 18, paddingVertical: 14,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  title: { fontSize: 20, fontWeight: '900', color: colors.text },
  countBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  countText: { fontSize: 13, fontWeight: '700' },
  list: { padding: 14, gap: 12, paddingBottom: 30 },
  card: {
    backgroundColor: colors.surface, borderRadius: 16,
    padding: 14, gap: 10,
    borderWidth: 1, borderColor: colors.border,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  iconEmoji: { fontSize: 24 },
  info: { flex: 1, gap: 3 },
  name: { fontSize: 17, fontWeight: '900', color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted },
  daysBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  daysText: { fontSize: 14, fontWeight: '900' },
  divider: { height: 1, backgroundColor: colors.border },
  detail: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingTop: 80, gap: 12 },
  emptyIcon: { fontSize: 48 },
  emptyText: { color: colors.textMuted, fontSize: 16 },
});
