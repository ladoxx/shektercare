import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  RefreshControl,
  StyleSheet,
  Image,
  ScrollView,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Heart, HandHeart, PawPrint, ChevronRight, ArrowLeft } from 'lucide-react-native';
import { dogsApi } from '../../api/dogs';
import { resolveMediaUrl } from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { Dog } from '../../types';
import {
  FadeSlideIn,
  ShimmerBlock,
  SpringPressable,
} from '../../components/ui/AnimatedPrimitives';

type AdoptTab = 'foster_eligible' | 'FOSTER' | 'ADOPTED';

export default function AdoptionListScreen() {
  const { user, permissions } = useAuth();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const canViewAdoption = Boolean(permissions?.adoption_view) || user?.role === 'SUPER_ADMIN';
  const [tab, setTab] = useState<AdoptTab>('foster_eligible');
  const [dogs, setDogs] = useState<Dog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDogs = useCallback(async () => {
    if (!canViewAdoption) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const params: any = { limit: 150 };
      if (tab === 'foster_eligible') params.fosterEligible = 'true';
      else params.status = tab;
      const res = await dogsApi.getAll(params);
      setDogs(res.dogs || res || []);
    } catch {} finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab, canViewAdoption]);

  useFocusEffect(
    useCallback(() => {
      loadDogs();
    }, [loadDogs])
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <LinearGradient
        colors={['#4c1d95', '#7e22ce', '#2d3082']}
        style={[styles.header, { paddingTop: Math.max(insets.top + 14, 46) }]}
      >
        <View style={styles.headerRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {navigation.canGoBack() && (
              <SpringPressable
                onPress={() => navigation.goBack()}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: 'rgba(255,255,255,0.16)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ArrowLeft size={18} color="#fff" />
              </SpringPressable>
            )}
            <View>
              <Text style={styles.title}>입양 · 임시보호 관리</Text>
              <Text style={styles.sub}>현재 탭 {dogs.length}마리</Text>
            </View>
          </View>
          <View style={styles.iconPill}>
            <Heart size={18} color="#f9a8d4" />
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, marginTop: 14 }}
        >
          {(
            [
              { key: 'foster_eligible', label: '임시보호 가능' },
              { key: 'FOSTER', label: '임시보호 중' },
              { key: 'ADOPTED', label: '입양 완료' },
            ] as { key: AdoptTab; label: string }[]
          ).map((t) => {
            const active = tab === t.key;
            return (
              <SpringPressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={[
                  styles.pill,
                  { backgroundColor: active ? '#fff' : 'rgba(255,255,255,0.16)' },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#4c1d95' : '#f3e8ff' }}>
                  {t.label}
                </Text>
              </SpringPressable>
            );
          })}
        </ScrollView>
      </LinearGradient>

      {loading ? (
        <View style={{ padding: 16, gap: 12 }}>
          <ShimmerBlock height={82} borderRadius={18} isDark={isDark} />
          <ShimmerBlock height={82} borderRadius={18} isDark={isDark} />
        </View>
      ) : (
        <FlatList
          data={dogs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 115, gap: 10 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadDogs();
              }}
              tintColor={colors.purple}
            />
          }
          ListEmptyComponent={
            <View style={{ alignItems: 'center', paddingVertical: 64 }}>
              <HandHeart size={38} color={colors.textMuted} />
              <Text style={{ color: colors.textMuted, marginTop: 10, fontSize: 14 }}>
                {canViewAdoption ? '해당 목록에 강아지가 없습니다.' : '입양 · 임시보호 조회 권한이 없습니다.'}
              </Text>
            </View>
          }
          renderItem={({ item, index }) => {
            const photo = resolveMediaUrl(item.photo || item.photoUrl);
            return (
              <FadeSlideIn index={Math.min(index, 8)}>
                <SpringPressable
                  onPress={() => navigation.navigate('Dogs', { screen: 'DogDetail', params: { dogId: item.id }, initial: false })}
                  style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  {photo ? (
                    <Image source={{ uri: photo }} style={styles.photo} />
                  ) : (
                    <View style={[styles.photo, { backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }]}>
                      <PawPrint size={22} color={colors.textMuted} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.name, { color: colors.text }]}>{item.name}</Text>
                    <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
                      {[item.shelter?.name, item.breed, item.gender === 'MALE' ? '수컷' : '암컷']
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={colors.textMuted} />
                </SpringPressable>
              </FadeSlideIn>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingHorizontal: 18,
    paddingBottom: 18,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontSize: 22, fontWeight: '800', color: '#fff' },
  sub: { fontSize: 12, color: 'rgba(243,232,255,0.82)', marginTop: 2 },
  iconPill: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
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
  photo: { width: 56, height: 56, borderRadius: 15 },
  name: { fontSize: 15, fontWeight: '800' },
});
