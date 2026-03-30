import React, { useEffect, useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, ActivityIndicator,
  RefreshControl, TouchableOpacity, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { sheltersApi, sectionsApi, cagesApi } from '../../api/shelters';
import { colors } from '../../constants/colors';

// ─── 케이지 그리드 ───────────────────────────────────────────────────────────
function getCageStyle(status: string) {
  switch (status) {
    case 'OCCUPIED':  return { bg: '#dcfce7', border: '#22c55e', text: '#15803d' };
    case 'HOSPITAL':  return { bg: '#fef3c7', border: '#f59e0b', text: '#b45309' };
    case 'CLEANING':  return { bg: '#e0f2fe', border: '#0ea5e9', text: '#0369a1' };
    case 'MAINTENANCE': return { bg: '#fee2e2', border: '#ef4444', text: '#b91c1c' };
    default:          return { bg: colors.surface2, border: colors.border, text: colors.textMuted };
  }
}

function CageGrid({ sectionId }: { sectionId: string }) {
  const [cages, setCages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigation = useNavigation<any>();

  useEffect(() => {
    cagesApi.getBySection(sectionId)
      .then(setCages)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [sectionId]);

  if (loading) return <ActivityIndicator color={colors.tealLight} style={{ margin: 20 }} />;

  const stats = {
    total: cages.length,
    occupied: cages.filter(c => c.status === 'OCCUPIED').length,
    empty: cages.filter(c => c.status === 'EMPTY').length,
    hospital: cages.filter(c => c.status === 'HOSPITAL').length,
    cleaning: cages.filter(c => c.status === 'CLEANING').length,
    maintenance: cages.filter(c => c.status === 'MAINTENANCE').length,
  };

  return (
    <View style={GS.container}>
      {/* 통계 바 */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={GS.statsScroll}>
        <View style={GS.statsRow}>
          <StatChip label="전체" value={stats.total} color={colors.textMuted} />
          <StatChip label="사용 중" value={stats.occupied} color="#22c55e" />
          <StatChip label="비어있음" value={stats.empty} color={colors.tealLight} />
          {stats.hospital > 0 && <StatChip label="병원" value={stats.hospital} color={colors.amber} />}
          {stats.cleaning > 0 && <StatChip label="청소" value={stats.cleaning} color="#0ea5e9" />}
          {stats.maintenance > 0 && <StatChip label="수리" value={stats.maintenance} color={colors.red} />}
        </View>
      </ScrollView>

      {/* 케이지 그리드 */}
      <View style={GS.grid}>
        {cages.map(cage => {
          const st = getCageStyle(cage.status);
          const isEmpty = cage.status === 'EMPTY';
          const hasDog = cage.dog?.id;
          const Cell = hasDog ? TouchableOpacity : View;
          return (
            <Cell
              key={cage.id}
              style={[GS.cell, { backgroundColor: st.bg, borderColor: st.border }]}
              {...(hasDog ? {
                onPress: () => navigation.navigate('Dogs', { screen: 'DogDetail', params: { dogId: cage.dog.id } }),
                activeOpacity: 0.7,
              } : {})}
            >
              <Text style={[GS.cellNum, { color: st.text }]}>#{cage.number}</Text>
              {isEmpty
                ? <Text style={[GS.cellEmpty, { color: st.text }]}>빈 케이지</Text>
                : <>
                    <Text style={GS.cellDogEmoji}>🐾</Text>
                    <Text style={[GS.cellDogName, { color: st.text }]} numberOfLines={1}>
                      {cage.dog?.name || cage.status}
                    </Text>
                  </>
              }
            </Cell>
          );
        })}
      </View>
    </View>
  );
}

function StatChip({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={[GS.chip, { borderColor: color + '60' }]}>
      <Text style={[GS.chipValue, { color }]}>{value}</Text>
      <Text style={GS.chipLabel}>{label}</Text>
    </View>
  );
}

const GS = StyleSheet.create({
  container: { paddingBottom: 8 },
  statsScroll: { marginBottom: 12 },
  statsRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingVertical: 4 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 20, borderWidth: 1,
    backgroundColor: colors.surface,
  },
  chipValue: { fontSize: 15, fontWeight: '900' },
  chipLabel: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  grid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 8,
    paddingHorizontal: 14,
  },
  cell: {
    width: '30%',
    aspectRatio: 1,
    borderRadius: 14, borderWidth: 1.5,
    alignItems: 'center', justifyContent: 'center',
    padding: 6, gap: 4,
  },
  cellNum: { fontSize: 11, fontWeight: '700' },
  cellEmpty: { fontSize: 11, fontWeight: '500' },
  cellDogEmoji: { fontSize: 22 },
  cellDogName: { fontSize: 12, fontWeight: '900', textAlign: 'center' },
});

// ─── 구역 아이템 ─────────────────────────────────────────────────────────────
function SectionItem({ section }: { section: any }) {
  const [expanded, setExpanded] = useState(false);
  const cageCount = section._count?.cages ?? 0;

  return (
    <View style={SS.sectionCard}>
      <TouchableOpacity
        style={SS.sectionHeader}
        onPress={() => setExpanded(e => !e)}
        activeOpacity={0.7}
      >
        <View style={SS.sectionLeft}>
          <Text style={SS.sectionEmoji}>📍</Text>
          <View>
            <Text style={SS.sectionName}>{section.name}</Text>
            <Text style={SS.sectionSub}>케이지 {cageCount}개</Text>
          </View>
        </View>
        <Text style={[SS.chevron, expanded && SS.chevronOpen]}>›</Text>
      </TouchableOpacity>
      {expanded && <CageGrid sectionId={section.id} />}
    </View>
  );
}

const SS = StyleSheet.create({
  sectionCard: {
    backgroundColor: colors.bg,
    borderRadius: 14, borderWidth: 1, borderColor: colors.border,
    marginBottom: 8, overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 14,
  },
  sectionLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionEmoji: { fontSize: 20 },
  sectionName: { fontSize: 16, fontWeight: '800', color: colors.text },
  sectionSub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  chevron: { fontSize: 22, color: colors.textMuted },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
});

// ─── 바리낙 상세 ──────────────────────────────────────────────────────────────
function ShelterDetail({ shelter, onBack }: { shelter: any; onBack: () => void }) {
  const [sections, setSections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    sectionsApi.getByShelter(shelter.id)
      .then(setSections)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [shelter.id]);

  const dogCount = shelter._count?.dogs ?? 0;

  return (
    <SafeAreaView style={DS.safe} edges={['top']}>
      {/* 헤더 */}
      <View style={DS.header}>
        <TouchableOpacity onPress={onBack} style={DS.backBtn}>
          <Text style={DS.backText}>‹ 보호소 목록</Text>
        </TouchableOpacity>
      </View>

      {/* 바리낙 프로필 */}
      <View style={DS.profile}>
        <View style={DS.profileIcon}>
          <Text style={{ fontSize: 32 }}>🏠</Text>
        </View>
        <View style={DS.profileInfo}>
          <Text style={DS.shelterName}>{shelter.name}</Text>
          {shelter.address && <Text style={DS.shelterMeta}>{shelter.address}</Text>}
          {shelter.phone && <Text style={DS.shelterMeta}>📞 {shelter.phone}</Text>}
        </View>
      </View>

      {/* 통계 */}
      <View style={DS.statsRow}>
        <View style={DS.statBox}>
          <Text style={DS.statVal}>{dogCount}</Text>
          <Text style={DS.statLbl}>강아지</Text>
        </View>
        <View style={DS.statDivider} />
        <View style={DS.statBox}>
          <Text style={DS.statVal}>{sections.length}</Text>
          <Text style={DS.statLbl}>구역</Text>
        </View>
        <View style={DS.statDivider} />
        <View style={DS.statBox}>
          <Text style={DS.statVal}>
            {sections.reduce((a, s) => a + (s._count?.cages ?? 0), 0)}
          </Text>
          <Text style={DS.statLbl}>케이지</Text>
        </View>
      </View>

      {/* 구역 목록 */}
      {loading
        ? <ActivityIndicator color={colors.tealLight} style={{ marginTop: 40 }} size="large" />
        : (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={DS.scroll} showsVerticalScrollIndicator={false}>
            <Text style={DS.sectionTitle}>구역별 케이지</Text>
            {sections.length === 0
              ? <Text style={DS.emptyText}>등록된 구역이 없습니다</Text>
              : sections.map(sec => <SectionItem key={sec.id} section={sec} />)
            }
          </ScrollView>
        )
      }
    </SafeAreaView>
  );
}

const DS = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    backgroundColor: colors.surface,
    paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  backBtn: { alignSelf: 'flex-start' },
  backText: { fontSize: 16, color: colors.tealLight, fontWeight: '700' },
  profile: {
    backgroundColor: colors.tealDark,
    padding: 18, flexDirection: 'row', gap: 16, alignItems: 'center',
  },
  profileIcon: {
    width: 64, height: 64, borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  profileInfo: { flex: 1, gap: 4 },
  shelterName: { fontSize: 22, fontWeight: '900', color: 'white' },
  shelterMeta: { fontSize: 13, color: 'rgba(255,255,255,0.65)' },
  statsRow: {
    flexDirection: 'row', backgroundColor: colors.surface,
    paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  statBox: { flex: 1, alignItems: 'center', gap: 4 },
  statVal: { fontSize: 24, fontWeight: '900', color: colors.text },
  statLbl: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  statDivider: { width: 1, backgroundColor: colors.border, marginVertical: 6 },
  scroll: { padding: 14, paddingBottom: 40 },
  sectionTitle: {
    fontSize: 12, fontWeight: '700', color: colors.tealLight,
    letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 12,
  },
  emptyText: { color: colors.textMuted, fontSize: 15, textAlign: 'center', marginTop: 40 },
});

// ─── 메인 리스트 ──────────────────────────────────────────────────────────────
export default function ShelterListScreen() {
  const [shelters, setShelters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedShelter, setSelectedShelter] = useState<any | null>(null);

  const load = async () => {
    try {
      const data = await sheltersApi.getAll();
      setShelters(data);
    } catch (e: any) {
      if (e?.response?.status !== 401) console.warn('Shelter load error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { load(); }, []);

  if (selectedShelter) {
    return (
      <ShelterDetail
        shelter={selectedShelter}
        onBack={() => setSelectedShelter(null)}
      />
    );
  }

  if (loading) {
    return (
      <View style={LS.center}>
        <ActivityIndicator color={colors.tealLight} size="large" />
      </View>
    );
  }

  return (
    <SafeAreaView style={LS.safe} edges={['top']}>
      <View style={LS.header}>
        <Text style={LS.title}>보호소 관리</Text>
        <View style={[LS.badge, { backgroundColor: colors.teal + '30' }]}>
          <Text style={[LS.badgeText, { color: colors.tealLight }]}>총 {shelters.length}개소</Text>
        </View>
      </View>

      <FlatList
        data={shelters}
        keyExtractor={s => s.id}
        contentContainerStyle={LS.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); load(); }}
            tintColor={colors.tealLight}
          />
        }
        renderItem={({ item: shelter }) => {
          const dogCount = shelter._count?.dogs ?? 0;
          const sectionCount = shelter.sections?.length ?? 0;
          const cageCount = shelter.sections?.reduce((a: number, s: any) => a + (s._count?.cages ?? 0), 0) ?? 0;

          return (
            <TouchableOpacity
              style={LS.card}
              onPress={() => setSelectedShelter(shelter)}
              activeOpacity={0.75}
            >
              <View style={LS.cardLeft}>
                <View style={[LS.icon, { backgroundColor: colors.blue + '25' }]}>
                  <Text style={{ fontSize: 26 }}>🏠</Text>
                </View>
                <View style={LS.cardInfo}>
                  <Text style={LS.shelterName}>{shelter.name}</Text>
                  {shelter.address && <Text style={LS.shelterMeta}>{shelter.address}</Text>}
                  {shelter.phone && <Text style={LS.shelterMeta}>📞 {shelter.phone}</Text>}
                  <View style={LS.chips}>
                    <View style={LS.chip}><Text style={LS.chipText}>🐕 {dogCount}마리</Text></View>
                    <View style={LS.chip}><Text style={LS.chipText}>📍 {sectionCount}구역</Text></View>
                    <View style={LS.chip}><Text style={LS.chipText}>🏠 {cageCount}케이지</Text></View>
                  </View>
                </View>
              </View>
              <Text style={LS.arrow}>›</Text>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={LS.empty}>
            <Text style={{ fontSize: 48 }}>🏠</Text>
            <Text style={LS.emptyText}>등록된 보호소가 없습니다</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const LS = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  header: {
    backgroundColor: colors.surface,
    paddingHorizontal: 18, paddingVertical: 14,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  title: { fontSize: 20, fontWeight: '900', color: colors.text },
  badge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  badgeText: { fontSize: 13, fontWeight: '700' },
  list: { padding: 14, gap: 12, paddingBottom: 30 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18, borderWidth: 1, borderColor: colors.border,
    padding: 16, flexDirection: 'row', alignItems: 'center',
  },
  cardLeft: { flex: 1, flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  icon: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  cardInfo: { flex: 1, gap: 4 },
  shelterName: { fontSize: 18, fontWeight: '900', color: colors.text },
  shelterMeta: { fontSize: 13, color: colors.textMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chip: {
    backgroundColor: colors.surface2,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20,
  },
  chipText: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  arrow: { fontSize: 26, color: colors.textMuted },
  empty: { alignItems: 'center', paddingTop: 80, gap: 12 },
  emptyText: { color: colors.textMuted, fontSize: 16 },
});
