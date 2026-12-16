import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  Alert,
  Modal,
  TextInput,
  Switch,
  Dimensions,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  Extrapolation,
} from 'react-native-reanimated';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Camera,
  Stethoscope,
  ArrowRightLeft,
  Skull,
  Globe,
  PawPrint,
  Plus,
  X,
  FileImage,
  Calendar,
} from 'lucide-react-native';
import { dogsApi, adoptPortalApi } from '../../api/dogs';
import { sheltersApi } from '../../api/shelters';
import { resolveMediaUrl } from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { Dog, HospitalRecord, Shelter } from '../../types';
import { SpringPressable, ShimmerBlock, hapticTap } from '../../components/ui/AnimatedPrimitives';

const HERO_HEIGHT = 300;
const { width: SCREEN_W } = Dimensions.get('window');

function parseAttachments(raw: any): { url: string; name?: string }[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function DogDetailScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { user, permissions } = useAuth();
  const { colors, isDark } = useTheme();
  const dogId: string = route.params?.dogId;

  const [dog, setDog] = useState<Dog | null>(null);
  const [records, setRecords] = useState<HospitalRecord[]>([]);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [tab, setTab] = useState<'info' | 'medical'>('info');
  const [loading, setLoading] = useState(true);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Modals
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showHospital, setShowHospital] = useState(false);
  const [hospName, setHospName] = useState('');
  const [hospReason, setHospReason] = useState('');
  const [showAddMedical, setShowAddMedical] = useState(false);
  const [medHospital, setMedHospital] = useState('');
  const [medDiag, setMedDiag] = useState('');
  const [medTreat, setMedTreat] = useState('');
  const [medAttachments, setMedAttachments] = useState<{ url: string; name: string }[]>([]);
  const [savingAction, setSavingAction] = useState(false);

  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });

  const heroImageStyle = useAnimatedStyle(() => {
    const translateY = interpolate(scrollY.value, [-100, 0, HERO_HEIGHT], [-50, 0, HERO_HEIGHT * 0.45], Extrapolation.CLAMP);
    const scale = interpolate(scrollY.value, [-120, 0], [1.3, 1], Extrapolation.CLAMP);
    return { transform: [{ translateY }, { scale }] };
  });

  const loadAll = useCallback(async () => {
    try {
      const [dogData, medData, shelterList] = await Promise.all([
        dogsApi.getById(dogId),
        dogsApi.getHospitalRecords(dogId).catch(() => []),
        sheltersApi.getAll().catch(() => []),
      ]);
      setDog(dogData);
      setRecords(Array.isArray(medData) ? medData : medData?.records || []);
      setShelters(Array.isArray(shelterList) ? shelterList : []);
    } catch {
      Alert.alert('오류', '강아지 정보를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [dogId]);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll])
  );

  const handleChangePhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (res.canceled || !res.assets[0]) return;
    setUploadingPhoto(true);
    try {
      await dogsApi.uploadPhoto(dogId, res.assets[0].uri);
      hapticTap('success');
      await loadAll();
    } catch (e: any) {
      hapticTap('warning');
      Alert.alert('업로드 실패', e?.message || '사진을 업로드하지 못했습니다.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleTransferShelter = async (newShelterId: string) => {
    setSavingAction(true);
    try {
      await dogsApi.transfer(dogId, { newShelterId });
      hapticTap('success');
      setShowTransfer(false);
      await loadAll();
      Alert.alert('이동 완료', '보호소 이동이 완료되었습니다.');
    } catch (e: any) {
      hapticTap('warning');
      Alert.alert('오류', e?.response?.data?.error || '이동에 실패했습니다.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleSendToHospital = async () => {
    if (!hospReason.trim()) {
      Alert.alert('입력 확인', '입원/진료 사유를 입력해 주세요.');
      return;
    }
    setSavingAction(true);
    try {
      await dogsApi.sendToHospital(dogId, {
        hospitalName: hospName.trim() || undefined,
        reason: hospReason.trim(),
      });
      hapticTap('success');
      setShowHospital(false);
      setHospName('');
      setHospReason('');
      await loadAll();
    } catch (e: any) {
      hapticTap('warning');
      Alert.alert('오류', e?.response?.data?.error || '병원 이동 실패');
    } finally {
      setSavingAction(false);
    }
  };

  const handleToggleFoster = async (val: boolean) => {
    try {
      await dogsApi.toggleFosterEligible(dogId, val);
      hapticTap('light');
      setDog((prev) => (prev ? { ...prev, fosterEligible: val } : prev));
    } catch {
      Alert.alert('오류', '상태 변경 권한이 없습니다.');
    }
  };

  const handleDeceased = () => {
    if (!dog) return;
    Alert.alert(
      '사망 처리 확인',
      `"${dog.name}" 개체를 사망 처리하시겠습니까?\n잘못 누르셨다면 취소를 눌러주세요.`,
      [
        { text: '취소', style: 'cancel' },
        {
          text: '사망 처리 확인',
          style: 'destructive',
          onPress: async () => {
            try {
              await dogsApi.deceased(dogId, { reason: '모바일 앱에서 사망 처리' });
              hapticTap('warning');
              await loadAll();
            } catch {
              Alert.alert('오류', '사망 처리에 실패했습니다.');
            }
          },
        },
      ]
    );
  };

  const handleSendToPortal = async () => {
    try {
      await adoptPortalApi.importDog(dogId);
      hapticTap('success');
      Alert.alert('등록 완료', '공개 입양 포털(/adopt)에 등록되었습니다.');
    } catch (e: any) {
      hapticTap('warning');
      Alert.alert('안내', e?.response?.data?.error || '이미 등록되었거나 권한이 없습니다.');
    }
  };

  const handlePickMedicalPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (res.canceled || !res.assets[0]) return;
    setSavingAction(true);
    try {
      const uploaded = await dogsApi.uploadMedicalPhoto(dogId, res.assets[0].uri);
      setMedAttachments((prev) => [...prev, uploaded]);
      hapticTap('success');
    } catch (e: any) {
      Alert.alert('업로드 실패', e?.message || '사진 업로드 실패');
    } finally {
      setSavingAction(false);
    }
  };

  const handleSaveMedicalRecord = async () => {
    if (!medHospital.trim() && !medDiag.trim() && !medTreat.trim()) {
      Alert.alert('입력 확인', '병원명, 진단 또는 처치 내용을 입력해 주세요.');
      return;
    }
    setSavingAction(true);
    try {
      await dogsApi.addHospitalRecord(dogId, {
        hospitalName: medHospital.trim() || '동물병원',
        diagnosis: medDiag.trim(),
        treatment: medTreat.trim(),
        reason: medDiag.trim() || '정기 진료 · 검사',
        attachments: medAttachments,
      });
      hapticTap('success');
      setShowAddMedical(false);
      setMedHospital('');
      setMedDiag('');
      setMedTreat('');
      setMedAttachments([]);
      await loadAll();
    } catch (e: any) {
      Alert.alert('오류', e?.response?.data?.error || '저장 실패');
    } finally {
      setSavingAction(false);
    }
  };

  if (loading || !dog) {
    return (
      <View style={[styles.root, { backgroundColor: colors.bg, padding: 20, paddingTop: insets.top + 20, gap: 14 }]}>
        <ShimmerBlock height={240} borderRadius={24} isDark={isDark} />
        <ShimmerBlock height={90} borderRadius={20} isDark={isDark} />
        <ShimmerBlock height={140} borderRadius={20} isDark={isDark} />
      </View>
    );
  }

  const photoUrl = resolveMediaUrl(dog.photo || dog.photoUrl);
  const canTransfer = Boolean(permissions?.cage_transfer) || user?.role === 'SUPER_ADMIN';
  const canHospital = Boolean(permissions?.hospital_admit) || user?.role === 'SUPER_ADMIN';
  const canPortal = Boolean(permissions?.adopt_portal_manage) || user?.role === 'SUPER_ADMIN';
  const canPhoto = Boolean(permissions?.dog_photo) || user?.role === 'SUPER_ADMIN';

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: 115 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Parallax Hero Photo */}
        <View style={styles.heroWrap}>
          <Animated.View style={[StyleSheet.absoluteFill, heroImageStyle]}>
            {photoUrl ? (
              <SpringPressable onPress={() => setLightboxUrl(photoUrl)} scaleTo={0.99} style={StyleSheet.absoluteFill}>
                <Image source={{ uri: photoUrl }} style={styles.heroImg} />
              </SpringPressable>
            ) : (
              <View style={[styles.heroImg, { backgroundColor: '#1e2163', alignItems: 'center', justifyContent: 'center' }]}>
                <PawPrint size={56} color="rgba(255,255,255,0.35)" />
              </View>
            )}
          </Animated.View>
          <LinearGradient
            colors={['rgba(11,16,38,0.55)', 'transparent', 'rgba(11,16,38,0.88)']}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          {/* Top Nav Buttons */}
          <View style={[styles.topBar, { top: Math.max(insets.top + 8, 36) }]}>
            <SpringPressable onPress={() => navigation.goBack()} style={styles.circleBtn}>
              <ArrowLeft size={20} color="#fff" />
            </SpringPressable>
            {canPhoto && (
              <SpringPressable onPress={handleChangePhoto} disabled={uploadingPhoto} style={styles.circleBtn}>
                {uploadingPhoto ? <ActivityIndicator size="small" color="#fff" /> : <Camera size={19} color="#fff" />}
              </SpringPressable>
            )}
          </View>

          {/* Name & Shelter Overlay */}
          <View style={styles.heroBottom}>
            <Text style={styles.heroName}>{dog.name}</Text>
            <Text style={styles.heroMeta}>
              {[dog.shelter?.name, dog.breed, dog.gender === 'MALE' ? '수컷' : '암컷', dog.age ? `${dog.age}살` : '', dog.weight ? `${dog.weight}kg` : '']
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        </View>

        <View style={styles.content}>
          {/* Quick Action Strip (No Cages — Shelter Transfer, Hospital, Portal, Deceased) */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginBottom: 14 }}>
            {canTransfer && (
              <SpringPressable onPress={() => setShowTransfer(true)} style={[styles.actionChip, { backgroundColor: '#3b82f622', borderColor: '#3b82f655' }]}>
                <ArrowRightLeft size={14} color="#60a5fa" />
                <Text style={{ color: '#60a5fa', fontSize: 12, fontWeight: '700' }}>보호소 이동</Text>
              </SpringPressable>
            )}
            {canHospital && (
              <SpringPressable onPress={() => setShowHospital(true)} style={[styles.actionChip, { backgroundColor: '#f59e0b22', borderColor: '#f59e0b55' }]}>
                <Stethoscope size={14} color="#fbbf24" />
                <Text style={{ color: '#fbbf24', fontSize: 12, fontWeight: '700' }}>병원 이동</Text>
              </SpringPressable>
            )}
            {canPortal && (
              <SpringPressable onPress={handleSendToPortal} style={[styles.actionChip, { backgroundColor: '#818cf822', borderColor: '#818cf855' }]}>
                <Globe size={14} color="#a5b4fc" />
                <Text style={{ color: '#a5b4fc', fontSize: 12, fontWeight: '700' }}>입양 포털 전송</Text>
              </SpringPressable>
            )}
            {dog.status !== 'DECEASED' && (
              <SpringPressable onPress={handleDeceased} style={[styles.actionChip, { backgroundColor: '#f43f5e1c', borderColor: '#f43f5e44' }]}>
                <Skull size={14} color="#fb7185" />
                <Text style={{ color: '#fb7185', fontSize: 12, fontWeight: '700' }}>사망 처리</Text>
              </SpringPressable>
            )}
          </ScrollView>

          {/* Foster Eligible Switch */}
          <View style={[styles.switchRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>임시 보호 가능</Text>
              <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 1 }}>
                임시보호 모집 가능 대상으로 표시합니다
              </Text>
            </View>
            <Switch
              value={Boolean(dog.fosterEligible)}
              onValueChange={handleToggleFoster}
              trackColor={{ false: colors.surface2, true: '#14b8a6' }}
              thumbColor="#fff"
            />
          </View>

          {/* Segmented Tab Switcher */}
          <View style={[styles.segWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {(['info', 'medical'] as const).map((t) => (
              <SpringPressable
                key={t}
                onPress={() => setTab(t)}
                style={[styles.segBtn, tab === t && { backgroundColor: colors.brand }]}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: tab === t ? '#fff' : colors.textMuted }}>
                  {t === 'info' ? '기본 정보' : `병원 · 검사 (${records.length})`}
                </Text>
              </SpringPressable>
            ))}
          </View>

          {tab === 'info' ? (
            <View style={[styles.infoCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {[
                ['등록번호', dog.registrationNumber || '-'],
                ['보호소', dog.shelter?.name || '-'],
                ['상태', dog.status],
                ['중성화', dog.neutered ? '완료' : '미완료'],
                ['건강 상태', dog.healthStatus || '-'],
                ['예방접종', dog.vaccineStatus || '-'],
                ['입소일', dog.arrivalDate?.slice(0, 10) || '-'],
                ['메모', dog.notes || '-'],
              ].map(([k, v], i) => (
                <View key={k} style={[styles.infoRow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
                  <Text style={{ fontSize: 12, color: colors.textMuted, width: 88, fontWeight: '600' }}>{k}</Text>
                  <Text style={{ fontSize: 13, color: colors.text, flex: 1, fontWeight: '600' }}>{v}</Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              <SpringPressable
                onPress={() => setShowAddMedical(true)}
                style={[styles.addRecordBtn, { backgroundColor: colors.brand }]}
              >
                <Plus size={16} color="#fff" />
                <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>진료 · 검사 기록 추가</Text>
              </SpringPressable>

              {records.length === 0 ? (
                <View style={[styles.infoCard, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center', paddingVertical: 28 }]}>
                  <Text style={{ color: colors.textMuted, fontSize: 13 }}>등록된 병원 · 검사 기록이 없습니다.</Text>
                </View>
              ) : (
                records.map((rec) => {
                  const files = parseAttachments(rec.attachments);
                  return (
                    <View key={rec.id} style={[styles.medRecCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text }}>
                          {rec.hospitalName || '동물병원'}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Calendar size={12} color={colors.textMuted} />
                          <Text style={{ fontSize: 11, color: colors.textMuted }}>
                            {rec.hospitalDate?.slice(0, 10)}
                          </Text>
                        </View>
                      </View>
                      {rec.diagnosis ? (
                        <Text style={{ fontSize: 13, color: colors.text, marginTop: 6 }}>진단: {rec.diagnosis}</Text>
                      ) : null}
                      {rec.treatment ? (
                        <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 3 }}>처치: {rec.treatment}</Text>
                      ) : null}
                      {files.length > 0 && (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 10 }}>
                          {files.map((f, idx) => {
                            const full = resolveMediaUrl(f.url);
                            if (!full) return null;
                            return (
                              <SpringPressable key={idx} onPress={() => setLightboxUrl(full)}>
                                <Image source={{ uri: full }} style={styles.medThumb} />
                              </SpringPressable>
                            );
                          })}
                        </ScrollView>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          )}
        </View>
      </Animated.ScrollView>

      {/* Fullscreen Lightbox */}
      <Modal visible={Boolean(lightboxUrl)} transparent animationType="fade" onRequestClose={() => setLightboxUrl(null)}>
        <View style={styles.lightbox}>
          <SpringPressable onPress={() => setLightboxUrl(null)} style={[styles.lightboxClose, { top: insets.top + 14 }]}>
            <X size={24} color="#fff" />
          </SpringPressable>
          {lightboxUrl && (
            <Image source={{ uri: lightboxUrl }} style={{ width: SCREEN_W, height: SCREEN_W * 1.25 }} resizeMode="contain" />
          )}
        </View>
      </Modal>

      {/* Shelter Transfer Modal (No Cages) */}
      <Modal visible={showTransfer} transparent animationType="fade" onRequestClose={() => setShowTransfer(false)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>이동할 보호소 선택</Text>
              <SpringPressable onPress={() => setShowTransfer(false)}>
                <X size={20} color={colors.textMuted} />
              </SpringPressable>
            </View>
            <View style={{ gap: 8 }}>
              {shelters.map((s) => (
                <SpringPressable
                  key={s.id}
                  disabled={savingAction || s.id === dog.shelterId}
                  onPress={() => handleTransferShelter(s.id)}
                  style={[
                    styles.shelterOption,
                    {
                      backgroundColor: s.id === dog.shelterId ? colors.brandSoft : colors.surface2,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
                    {s.name} {s.id === dog.shelterId ? '(현재)' : ''}
                  </Text>
                </SpringPressable>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* Send to Hospital Modal */}
      <Modal visible={showHospital} transparent animationType="fade" onRequestClose={() => setShowHospital(false)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>병원 이동</Text>
              <SpringPressable onPress={() => setShowHospital(false)}>
                <X size={20} color={colors.textMuted} />
              </SpringPressable>
            </View>
            <TextInput
              value={hospName}
              onChangeText={setHospName}
              placeholder="동물병원 이름 (예: 미래동물병원)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]}
            />
            <TextInput
              value={hospReason}
              onChangeText={setHospReason}
              placeholder="입원 · 진료 사유 *"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]}
            />
            <SpringPressable onPress={handleSendToHospital} disabled={savingAction} style={[styles.saveBtn, { backgroundColor: colors.brand }]}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>{savingAction ? '처리 중...' : '병원 이동 확정'}</Text>
            </SpringPressable>
          </View>
        </View>
      </Modal>

      {/* Add Medical Record Modal */}
      <Modal visible={showAddMedical} transparent animationType="fade" onRequestClose={() => setShowAddMedical(false)}>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>진료 · 검사 기록 추가</Text>
              <SpringPressable onPress={() => setShowAddMedical(false)}>
                <X size={20} color={colors.textMuted} />
              </SpringPressable>
            </View>
            <TextInput
              value={medHospital}
              onChangeText={setMedHospital}
              placeholder="동물병원 이름"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]}
            />
            <TextInput
              value={medDiag}
              onChangeText={setMedDiag}
              placeholder="진단 / 검사 결과 요약"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]}
            />
            <TextInput
              value={medTreat}
              onChangeText={setMedTreat}
              placeholder="처치 / 처방약"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]}
            />
            <SpringPressable
              onPress={handlePickMedicalPhoto}
              disabled={savingAction}
              style={[styles.attachBtn, { borderColor: colors.border, backgroundColor: colors.surface2 }]}
            >
              <FileImage size={16} color={colors.brandLight} />
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>
                검사서 · 엑스레이 사진 첨부 ({medAttachments.length}장)
              </Text>
            </SpringPressable>
            <SpringPressable onPress={handleSaveMedicalRecord} disabled={savingAction} style={[styles.saveBtn, { backgroundColor: colors.brand }]}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>{savingAction ? '저장 중...' : '기록 저장'}</Text>
            </SpringPressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  heroWrap: { height: HERO_HEIGHT, overflow: 'hidden', backgroundColor: '#15184c' },
  heroImg: { width: '100%', height: '100%' },
  topBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  circleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(15, 20, 56, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBottom: {
    position: 'absolute',
    bottom: 18,
    left: 18,
    right: 18,
  },
  heroName: { fontSize: 28, fontWeight: '800', color: '#fff' },
  heroMeta: { fontSize: 13, color: 'rgba(224,231,255,0.88)', marginTop: 3 },
  content: { padding: 16 },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 14,
  },
  segWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
  },
  infoCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  infoRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  addRecordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 46,
    borderRadius: 15,
  },
  medRecCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  medThumb: {
    width: 72,
    height: 72,
    borderRadius: 12,
  },
  lightbox: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxClose: {
    position: 'absolute',
    right: 18,
    zIndex: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
  },
  modalHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  shelterOption: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    marginBottom: 10,
  },
  attachBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  saveBtn: {
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
