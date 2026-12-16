import React, { useState, useCallback, useEffect, memo } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  RefreshControl,
  StyleSheet,
  Image,
  ScrollView,
  Platform,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Search, QrCode, Plus, PawPrint, ChevronRight, X } from 'lucide-react-native';
import { dogsApi } from '../../api/dogs';
import { sheltersApi } from '../../api/shelters';
import { resolveMediaUrl } from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { Dog, Shelter } from '../../types';
import {
  FastRowPressable,
  ShimmerBlock,
  SpringPressable,
} from '../../components/ui/AnimatedPrimitives';

const STATUS_FILTERS = [
  { key: '', label: '전체' },
  { key: 'IN_SHELTER', label: '보호 중' },
  { key: 'HOSPITAL', label: '병원' },
  { key: 'FOSTER', label: '임시보호' },
  { key: 'ADOPTED', label: '입양 완료' },
] as const;

const STATUS_META: Record<string, { label: string; color: string }> = {
  IN_SHELTER: { label: '보호 중', color: '#22c55e' },
  HOSPITAL: { label: '병원', color: '#f59e0b' },
  FOSTER: { label: '임시보호', color: '#a855f7' },
  ADOPTED: { label: '입양 완료', color: '#3b82f6' },
  DECEASED: { label: '사망', color: '#64748b' },
};

export default function DogListScreen() {
  const { user, permissions } = useAuth();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const [dogs, setDogs] = useState<Dog[]>([]);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [shelterFilter, setShelterFilter] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const canCreate = Boolean(permissions?.dog_create) || user?.role === 'SUPER_ADMIN';

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 220);
    return () => clearTimeout(t);
  }, [search]);

  const loadDogs = useCallback(async () => {
    try {
      const params: any = { limit: 150 };
      if (statusFilter) params.status = statusFilter;
      if (shelterFilter) params.shelterId = shelterFilter;
      if (debouncedSearch) params.search = debouncedSearch;
      const [res, shelterList] = await Promise.all([
        dogsApi.getAll(params),
        shelters.length > 0 ? Promise.resolve(shelters) : sheltersApi.getAll().catch(() => []),
      ]);
      setDogs(res.dogs || res || []);
      if (Array.isArray(shelterList) && shelterList.length > 0 && shelters.length === 0) {
        setShelters(shelterList);
      }
    } catch {} finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusFilter, shelterFilter, debouncedSearch]);

  useFocusEffect(
    useCallback(() => {
      loadDogs();
    }, [loadDogs])
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <LinearGradient
        colors={['#15184c', '#2d3082']}
        style={[styles.header, { paddingTop: Math.max(insets.top + 14, 46) }]}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>강아지 관리</Text>
            <Text style={styles.sub}>총 {dogs.length}마리 표시 중</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <SpringPressable
              onPress={() => navigation.navigate('QRScan')}
              style={styles.iconBtn}
            >
              <QrCode size={18} color="#2dd4bf" />
            </SpringPressable>
            {canCreate && (
              <SpringPressable
                onPress={() => navigation.navigate('DogAdd')}
                style={[styles.iconBtn, { backgroundColor: '#4f56e8' }]}
              >
                <Plus size={19} color="#fff" />
              </SpringPressable>
            )}
          </View>
        </View>

        {/* Search Input */}
        <View style={styles.searchBox}>
          <Search size={16} color="#a5b4fc" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            onSubmitEditing={loadDogs}
            placeholder="이름, 품종, 등록번호 검색..."
            placeholderTextColor="rgba(224,231,255,0.55)"
            style={styles.searchInput}
            returnKeyType="search"
          />
          {search.length > 0 && (
            <SpringPressable onPress={() => setSearch('')}>
              <X size={16} color="#a5b4fc" />
            </SpringPressable>
          )}
        </View>

        {/* Status Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, marginTop: 12 }}
        >
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.key;
            return (
              <SpringPressable
                key={f.key || 'all'}
                onPress={() => setStatusFilter(f.key)}
                style={[
                  styles.filterPill,
                  { backgroundColor: active ? '#fff' : 'rgba(255,255,255,0.14)' },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#1e2163' : '#e0e7ff' }}>
                  {f.label}
                </Text>
              </SpringPressable>
            );
          })}
        </ScrollView>
        {/* Shelter Filter Pills */}
        {shelters.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, marginTop: 8 }}
          >
            <SpringPressable
              onPress={() => setShelterFilter('')}
              style={[
                styles.filterPill,
                { backgroundColor: shelterFilter === '' ? '#2dd4bf' : 'rgba(255,255,255,0.10)' },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: shelterFilter === '' ? '#0f172a' : '#c7d2fe' }}>
                전체 보호소
              </Text>
            </SpringPressable>
            {shelters.map((s) => {
              const active = shelterFilter === s.id;
              return (
                <SpringPressable
                  key={s.id}
                  onPress={() => setShelterFilter(s.id)}
                  style={[
                    styles.filterPill,
                    { backgroundColor: active ? '#2dd4bf' : 'rgba(255,255,255,0.10)' },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#0f172a' : '#c7d2fe' }}>
                    {s.name}
                  </Text>
                </SpringPressable>
              );
            })}
          </ScrollView>
        )}
      </LinearGradient>

      {loading ? (
        <View style={{ padding: 16, gap: 12 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <ShimmerBlock key={i} height={80} borderRadius={18} isDark={isDark} />
          ))}
        </View>
      ) : (
        <FlatList
          data={dogs}
          keyExtractor={(item) => item.id}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 10 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadDogs();
              }}
              tintColor={colors.brandLight}
            />
          }
          ListEmptyComponent={
            <View style={{ alignItems: 'center', paddingVertical: 60 }}>
              <PawPrint size={38} color={colors.textMuted} />
              <Text style={{ color: colors.textMuted, marginTop: 10, fontSize: 14 }}>
                조건에 맞는 강아지가 없습니다.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <DogRowCard
              item={item}
              colors={colors}
              onPress={() => navigation.navigate('DogDetail', { dogId: item.id })}
            />
          )}
        />
      )}
    </View>
  );
}

const DogRowCard = memo(function DogRowCard({
  item,
  colors,
  onPress,
}: {
  item: Dog;
  colors: any;
  onPress: () => void;
}) {
  const photo = resolveMediaUrl(item.photo || item.photoUrl);
  const st = STATUS_META[item.status] || { label: item.status, color: '#64748b' };
  return (
    <FastRowPressable
      onPress={onPress}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      {photo ? (
        <Image source={{ uri: photo }} style={styles.photo} />
      ) : (
        <View style={[styles.photo, { backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }]}>
          <PawPrint size={22} color={colors.textMuted} />
        </View>
      )}
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
            {item.name}
          </Text>
          <View style={[styles.badge, { backgroundColor: `${st.color}22` }]}>
            {item.status === 'HOSPITAL' && (
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: st.color }} />
            )}
            <Text style={{ fontSize: 10, fontWeight: '800', color: st.color }}>{st.label}</Text>
          </View>
          {item.specialCare && (
            <View style={[styles.badge, { backgroundColor: 'rgba(244,63,94,0.18)' }]}>
              <Text style={{ fontSize: 10, fontWeight: '800', color: '#f43f5e' }}>특별</Text>
            </View>
          )}
        </View>
        <Text numberOfLines={1} style={{ fontSize: 12, color: colors.textMuted }}>
          {[item.breed || '품종 미상', item.gender === 'MALE' ? '수컷' : '암컷', item.age ? `${item.age}살` : '', item.weight ? `${item.weight}kg` : '']
            .filter(Boolean)
            .join(' · ')}
        </Text>
        <Text numberOfLines={1} style={{ fontSize: 11, color: colors.brandLight, fontWeight: '600' }}>
          {item.shelter?.name || '보호소 미지정'}
        </Text>
      </View>
      <ChevronRight size={18} color={colors.textMuted} />
    </FastRowPressable>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingHorizontal: 18,
    paddingBottom: 16,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: { fontSize: 22, fontWeight: '800', color: '#fff' },
  sub: { fontSize: 12, color: 'rgba(199,210,254,0.8)', marginTop: 2 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    color: '#fff',
    fontSize: 14,
  },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 12,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  photo: {
    width: 60,
    height: 60,
    borderRadius: 16,
  },
  name: {
    fontSize: 15,
    fontWeight: '800',
    flexShrink: 1,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
});
