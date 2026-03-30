import React, { useEffect, useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, ActivityIndicator,
  RefreshControl, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sheltersApi } from '../../api/shelters';
import { colors } from '../../constants/colors';
import { Shelter } from '../../types';

export default function ShelterListScreen() {
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = async () => {
    try {
      const data = await sheltersApi.getAll();
      setShelters(data);
    } catch (e) {
      console.error('Shelter load error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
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
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>보호소 관리</Text>
        <View style={[styles.countBadge, { backgroundColor: colors.teal + '30' }]}>
          <Text style={[styles.countText, { color: colors.tealLight }]}>
            총 {shelters.length}개소
          </Text>
        </View>
      </View>

      <FlatList
        data={shelters}
        keyExtractor={s => s.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={colors.tealLight}
          />
        }
        renderItem={({ item: shelter }) => {
          const isOpen = expanded === shelter.id;
          const dogCount = shelter._count?.dogs ?? 0;

          // Kafes istatistikleri (backend sections._count.cages döndürür)
          let totalCages = 0;
          shelter.sections?.forEach((sec: any) => {
            totalCages += sec._count?.cages ?? 0;
          });
          const occupiedCages = 0; // detay için ayrı istek gerekir

          const occupancyPct = totalCages > 0
            ? Math.round((occupiedCages / totalCages) * 100)
            : 0;

          return (
            <View style={styles.card}>
              {/* Barınak başlık */}
              <TouchableOpacity
                style={styles.cardHeader}
                onPress={() => setExpanded(isOpen ? null : shelter.id)}
                activeOpacity={0.7}
              >
                <View style={[styles.shelterIcon, { backgroundColor: colors.blue + '25' }]}>
                  <Text style={styles.shelterIconEmoji}>🏠</Text>
                </View>
                <View style={styles.shelterInfo}>
                  <Text style={styles.shelterName}>{shelter.name}</Text>
                  {shelter.address ? (
                    <Text style={styles.shelterAddress}>{shelter.address}</Text>
                  ) : null}
                  {shelter.phone ? (
                    <Text style={styles.shelterPhone}>📞 {shelter.phone}</Text>
                  ) : null}
                </View>
                <Text style={[styles.chevron, isOpen && styles.chevronOpen]}>›</Text>
              </TouchableOpacity>

              {/* İstatistik satırı */}
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{dogCount}</Text>
                  <Text style={styles.statLabel}>강아지</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{totalCages > 0 ? totalCages : '-'}</Text>
                  <Text style={styles.statLabel}>케이지</Text>
                </View>
                <View style={styles.statDivider} />
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{shelter.sections?.length ?? 0}</Text>
                  <Text style={styles.statLabel}>구역</Text>
                </View>
              </View>


              {/* 구역 목록 (açıldığında) */}
              {isOpen && shelter.sections && shelter.sections.length > 0 && (
                <View style={styles.sectionsContainer}>
                  <Text style={styles.sectionsTitle}>구역 목록</Text>
                  {shelter.sections.map((section: any) => (
                    <View key={section.id} style={styles.sectionRow}>
                      <Text style={styles.sectionName}>📍 {section.name}</Text>
                      <Text style={styles.sectionCages}>
                        케이지 {section._count?.cages ?? 0}개
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.center}>
            <Text style={styles.emptyText}>등록된 보호소가 없습니다</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyText: { color: colors.textMuted, fontSize: 15 },
  header: {
    backgroundColor: colors.surface,
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { fontSize: 18, fontWeight: '900', color: colors.text },
  countBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  countText: { fontSize: 12, fontWeight: '700' },
  list: { padding: 14, gap: 12, paddingBottom: 30 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  shelterIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shelterIconEmoji: { fontSize: 24 },
  shelterInfo: { flex: 1, gap: 2 },
  shelterName: { fontSize: 16, fontWeight: '900', color: colors.text },
  shelterAddress: { fontSize: 12, color: colors.textMuted },
  shelterPhone: { fontSize: 12, color: colors.textMuted },
  chevron: { fontSize: 22, color: colors.textMuted, transform: [{ rotate: '0deg' }] },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingBottom: 12,
    paddingTop: 4,
  },
  statItem: { flex: 1, alignItems: 'center', gap: 3 },
  statValue: { fontSize: 16, fontWeight: '900', color: colors.text },
  statLabel: { fontSize: 10, color: colors.textMuted, fontWeight: '600' },
  statDivider: { width: 1, backgroundColor: colors.border, marginVertical: 4 },
  progressBg: {
    height: 4,
    backgroundColor: colors.surface2,
    marginHorizontal: 14,
    marginBottom: 12,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  sectionsContainer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    padding: 14,
    gap: 8,
  },
  sectionsTitle: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.tealLight,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface2,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  sectionName: { fontSize: 13, color: colors.text, fontWeight: '600' },
  sectionCages: { fontSize: 12, color: colors.textMuted },
});
