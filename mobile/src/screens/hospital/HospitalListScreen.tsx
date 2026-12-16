import { appAlert } from '../../components/ui/AppDialogModal';
import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  RefreshControl,
  StyleSheet,
  Image,
  Alert,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Stethoscope, CheckCircle2, PawPrint, ArrowLeft } from 'lucide-react-native';
import { dogsApi } from '../../api/dogs';
import { resolveMediaUrl } from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { Dog } from '../../types';
import {
  FadeSlideIn,
  PulseDot,
  ShimmerBlock,
  SpringPressable,
  hapticTap,
} from '../../components/ui/AnimatedPrimitives';

export default function HospitalListScreen() {
  const { user, permissions } = useAuth();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const [dogs, setDogs] = useState<Dog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const canViewHospital = Boolean(permissions?.hospital_view) || user?.role === 'SUPER_ADMIN';
  const canDischarge = Boolean(permissions?.hospital_discharge) || user?.role === 'SUPER_ADMIN';

  const loadHospital = useCallback(async () => {
    if (!canViewHospital) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const res = await dogsApi.getHospitalList();
      setDogs(Array.isArray(res) ? res : res?.dogs || []);
    } catch {} finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [canViewHospital]);

  useFocusEffect(
    useCallback(() => {
      loadHospital();
    }, [loadHospital])
  );

  const handleDischarge = (dog: Dog) => {
    appAlert('퇴원 처리', `"${dog.name}" 개체를 보호소로 복귀(퇴원) 처리하시겠습니까?`, [
      { text: '취소', style: 'cancel' },
      {
        text: '퇴원 처리',
        onPress: async () => {
          try {
            await dogsApi.returnFromHospital(dog.id);
            hapticTap('success');
            await loadHospital();
          } catch {
            hapticTap('warning');
            appAlert('오류', '퇴원 처리에 실패했습니다.');
          }
        },
      },
    ]);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <LinearGradient
        colors={['#7c2d12', '#c2410c']}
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
              <Text style={styles.title}>병원 관리</Text>
              <Text style={styles.sub}>현재 입원 · 치료 중인 강아지 {dogs.length}마리</Text>
            </View>
          </View>
          <View style={styles.iconPill}>
            <Stethoscope size={18} color="#fed7aa" />
          </View>
        </View>
      </LinearGradient>

      {loading ? (
        <View style={{ padding: 16, gap: 12 }}>
          <ShimmerBlock height={90} borderRadius={18} isDark={isDark} />
          <ShimmerBlock height={90} borderRadius={18} isDark={isDark} />
        </View>
      ) : (
        <FlatList
          data={dogs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 10 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadHospital();
              }}
              tintColor={colors.amber}
            />
          }
          ListEmptyComponent={
            <View style={{ alignItems: 'center', paddingVertical: 64 }}>
              <Stethoscope size={38} color={colors.textMuted} />
              <Text style={{ color: colors.textMuted, marginTop: 10, fontSize: 14 }}>
                현재 병원에 입원 중인 강아지가 없습니다.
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
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <PulseDot color="#f59e0b" size={7} />
                      <Text style={[styles.name, { color: colors.text }]}>{item.name}</Text>
                    </View>
                    <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 2 }}>
                      {item.shelter?.name || '보호소'} · {item.breed || '품종 미상'}
                    </Text>
                    {item.hospitalRecords?.[0] && (
                      <Text numberOfLines={1} style={{ fontSize: 11, color: colors.amber, fontWeight: '600', marginTop: 3 }}>
                        {[item.hospitalRecords[0].hospitalName, item.hospitalRecords[0].reason, item.hospitalRecords[0].hospitalDate?.slice(0, 10)]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    )}
                  </View>
                  {canDischarge && (
                    <SpringPressable onPress={() => handleDischarge(item)} style={styles.dischargeBtn}>
                      <CheckCircle2 size={14} color="#22c55e" />
                      <Text style={{ color: '#22c55e', fontSize: 12, fontWeight: '800' }}>퇴원</Text>
                    </SpringPressable>
                  )}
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
    paddingBottom: 20,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontSize: 22, fontWeight: '800', color: '#fff' },
  sub: { fontSize: 12, color: 'rgba(255,237,213,0.85)', marginTop: 2 },
  iconPill: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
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
  dischargeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: 'rgba(34,197,94,0.16)',
  },
});
