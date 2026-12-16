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
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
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
  Pencil,
  Trash2,
  QrCode,
  CheckCircle2,
} from 'lucide-react-native';
import { dogsApi, adoptPortalApi } from '../../api/dogs';
import { sheltersApi } from '../../api/shelters';
import { resolveMediaUrl } from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { Dog, HospitalRecord, Shelter } from '../../types';
import { SpringPressable, ShimmerBlock, hapticTap } from '../../components/ui/AnimatedPrimitives';
import { pickImageWithChoice } from '../../utils/pickImage';
import DogQRCode from '../../components/DogQRCode';

const HERO_HEIGHT = 300;
const { width: SCREEN_W } = Dimensions.get('window');

const STATUS_KR: Record<string, string> = {
  IN_SHELTER: '보호 중',
  HOSPITAL: '병원 입원 중',
  FOSTER: '임시보호 중',
  ADOPTED: '입양 완료',
  DECEASED: '사망',
};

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
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Modals
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [showQR, setShowQR] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBreed, setEditBreed] = useState('');
  const [editAge, setEditAge] = useState('');
  const [editWeight, setEditWeight] = useState('');
  const [editHealth, setEditHealth] = useState('');
  const [editVaccine, setEditVaccine] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editNeutered, setEditNeutered] = useState(false);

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
    setLoadError(null);
    try {
      const [dogData, shelterList] = await Promise.all([
        dogsApi.getById(dogId),
        sheltersApi.getAll().catch(() => []),
      ]);
      setDog(dogData);
      setRecords(Array.isArray(dogData?.hospitalRecords) ? dogData.hospitalRecords : []);
      setShelters(Array.isArray(shelterList) ? shelterList : []);
    } catch (err: any) {
      const msg = err?.response?.data?.error || '강아지 정보를 불러올 권한이 없거나 찾을 수 없습니다.';
      setLoadError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [dogId]);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll])
  );

  const openEditModal = () => {
    if (!dog) return;
    setEditName(dog.name || '');
    setEditBreed(dog.breed || '');
    setEditAge(dog.age != null ? String(dog.age) : '');
    setEditWeight(dog.weight != null ? String(dog.weight) : '');
    setEditHealth(dog.healthStatus || '');
    setEditVaccine(dog.vaccineStatus || '');
    setEditNotes(dog.notes || '');
    setEditNeutered(Boolean(dog.neutered));
    setShowEdit(true);
  };

  const handleSaveEdit = async () => {
    if (!editName.trim()) {
      Alert.alert('입력 확인', '강아지 이름은 필수입니다.');
      return;
    }
    setSavingAction(true);
    try {
      await dogsApi.update(dogId, {
        name: editName.trim(),
        breed: editBreed.trim() || null,
        age: editAge ? Number(editAge) : null,
        weight: editWeight ? Number(editWeight) : null,
        healthStatus: editHealth.trim() || null,
        vaccineStatus: editVaccine.trim() || null,
        notes: editNotes.trim() || null,
        neutered: editNeutered,
      });
      hapticTap('success');
      setShowEdit(false);
      await loadAll();
    } catch (e: any) {
      hapticTap('warning');
      Alert.alert('저장 실패', e?.response?.data?.error || '정보 수정에 실패했습니다.');
    } finally {
      setSavingAction(false);
    }
  };

  const handleChangePhoto = () => {
    pickImageWithChoice(async (uri) => {
      setUploadingPhoto(true);
      try {
        await dogsApi.uploadPhoto(dogId, uri);
        hapticTap('success');
        await loadAll();
      } catch (e: any) {
        hapticTap('warning');
        Alert.alert('업로드 실패', e?.message || '사진을 업로드하지 못했습니다.');
      } finally {
        setUploadingPhoto(false);
      }
    });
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

  const handleDischarge = () => {
    if (!dog) return;
    Alert.alert('퇴원 처리', `"${dog.name}" 개체를 보호소로 복귀(퇴원) 처리하시겠습니까?`, [
      { text: '취소', style: 'cancel' },
      {
        text: '퇴원 처리',
        onPress: async () => {
          try {
            await dogsApi.returnFromHospital(dogId);
            hapticTap('success');
            await loadAll();
          } catch {
            Alert.alert('오류', '퇴원 처리에 실패했습니다.');
          }
        },
      },
    ]);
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

  const handlePickMedicalPhoto = () => {
    pickImageWithChoice(async (uri) => {
      setSavingAction(true);
      try {
        const uploaded = await dogsApi.uploadMedicalPhoto(dogId, uri);
        setMedAttachments((prev) => [...prev, uploaded]);
        hapticTap('success');
      } catch (e: any) {
        Alert.alert('업로드 실패', e?.message || '사진 업로드 실패');
      } finally {
        setSavingAction(false);
      }
    });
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

  const handleDeleteMedicalRecord = (rec: HospitalRecord) => {
    Alert.alert('진료 기록 삭제', `"${rec.hospitalName || '동물병원'}" 기록을 삭제하시겠습니까?`, [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          try {
            await dogsApi.deleteHospitalRecord(dogId, rec.id);
            hapticTap('medium');
            await loadAll();
          } catch {
            Alert.alert('오류', '기록을 삭제하지 못했습니다.');
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={[styles.root, { backgroundColor: colors.bg, padding: 20, paddingTop: insets.top + 20, gap: 14 }]}>
        <ShimmerBlock height={240} borderRadius={24} isDark={isDark} />
        <ShimmerBlock height={90} borderRadius={20} isDark={isDark} />
        <ShimmerBlock height={140} borderRadius={20} isDark={isDark} />
      </View>
    );
  }

  if (!dog) {
    return (
      <View style={[styles.root, { backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center', padding: 28, gap: 14 }]}>
        <PawPrint size={42} color={colors.textMuted} />
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800', textAlign: 'center' }}>
          {loadError || '강아지 정보를 불러올 수 없습니다.'}
        </Text>
        <SpringPressable onPress={() => navigation.goBack()} style={[styles.saveBtn, { backgroundColor: colors.brand, paddingHorizontal: 28 }]}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>돌아가기</Text>
        </SpringPressable>
      </View>
    );
  }

  const photoUrl = resolveMediaUrl(dog.photo || dog.photoUrl);
  const isSuper = user?.role === 'SUPER_ADMIN';
  const canEdit = Boolean(permissions?.dog_edit) || isSuper;
  const canTransfer = (Boolean(permissions?.cage_transfer) || isSuper) && shelters.length > 1;
  const canViewHospital = Boolean(permissions?.hospital_view) || isSuper;
  const canHospital = Boolean(permissions?.hospital_admit) || isSuper;
  const canDischarge = Boolean(permissions?.hospital_discharge) || isSuper;
  const canMedicalNotes = Boolean(permissions?.hospital_notes) || isSuper;
  const canPortal = Boolean(permissions?.adopt_portal_manage) || isSuper;
  const canPhoto = (Boolean(permissions?.dog_photo) && Boolean(permissions?.dog_edit)) || isSuper;
  const canToggleFoster = Boolean(permissions?.foster_eligible_toggle) || isSuper;
  const canDeceased = ['SUPER_ADMIN', 'SHELTER_ADMIN', 'SHELTER_MANAGER'].includes(user?.role || '');

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: 115 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAll();
            }}
            tintColor={colors.brandLight}
          />
        }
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
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <SpringPressable onPress={() => setShowQR(true)} style={styles.circleBtn}>
                <QrCode size={18} color="#fff" />
              </SpringPressable>
              {canPhoto && (
                <SpringPressable onPress={handleChangePhoto} disabled={uploadingPhoto} style={styles.circleBtn}>
                  {uploadingPhoto ? <ActivityIndicator size="small" color="#fff" /> : <Camera size={19} color="#fff" />}
                </SpringPressable>
              )}
            </View>
          </View>

          {/* Name, Status Badge & Shelter Overlay */}
          <View style={styles.heroBottom}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={styles.heroName}>{dog.name}</Text>
              <View
                style={[
                  styles.statusHeroBadge,
                  {
                    backgroundColor:
                      dog.status === 'IN_SHELTER'
                        ? 'rgba(34,197,94,0.28)'
                        : dog.status === 'HOSPITAL'
                        ? 'rgba(245,158,11,0.32)'
                        : dog.status === 'FOSTER'
                        ? 'rgba(168,85,247,0.32)'
                        : dog.status === 'ADOPTED'
                        ? 'rgba(59,130,246,0.32)'
                        : 'rgba(100,116,139,0.45)',
                    borderColor:
                      dog.status === 'IN_SHELTER'
                        ? 'rgba(74,222,128,0.55)'
                        : dog.status === 'HOSPITAL'
                        ? 'rgba(251,191,36,0.6)'
                        : dog.status === 'FOSTER'
                        ? 'rgba(192,132,252,0.6)'
                        : dog.status === 'ADOPTED'
                        ? 'rgba(96,165,250,0.6)'
                        : 'rgba(148,163,184,0.5)',
                  },
                ]}
              >
                <Text style={styles.statusHeroText}>{STATUS_KR[dog.status] || dog.status}</Text>
              </View>
            </View>
            <Text style={styles.heroMeta}>
              {[dog.shelter?.name, dog.breed].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>

        <View style={[styles.sheetBody, { backgroundColor: colors.bg }]}>
          {/* 4-Column Quick Spec Bento Strip */}
          <View style={styles.specRow}>
            {[
              { label: '성별', value: dog.gender === 'MALE' ? '수컷 ♂' : '암컷 ♀', accent: dog.gender === 'MALE' ? '#60a5fa' : '#f472b6' },
              { label: '나이', value: dog.age ? `${dog.age}살` : '-', accent: '#818cf8' },
              { label: '체중', value: dog.weight ? `${dog.weight}kg` : '-', accent: '#2dd4bf' },
              { label: '중성화', value: dog.neutered ? '완료' : '미완료', accent: dog.neutered ? '#22c55e' : '#f59e0b' },
            ].map((sp) => (
              <View
                key={sp.label}
                style={[styles.specCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={{ fontSize: 10.5, fontWeight: '700', color: colors.textMuted }}>{sp.label}</Text>
                <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '800', color: sp.accent, marginTop: 3 }}>
                  {sp.value}
                </Text>
              </View>
            ))}
          </View>

          {/* Organized Wrap Grid for ALL Action Buttons (Zero Cutoff!) */}
          {(canEdit || canTransfer || canHospital || canDischarge || canPortal || canDeceased) && (
            <View style={[styles.actionsCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.sectionMicroTitle, { color: colors.textMuted }]}>빠른 관리</Text>
              <View style={styles.actionsGrid}>
                {canEdit && (
                  <SpringPressable
                    onPress={openEditModal}
                    style={[styles.actionTile, { backgroundColor: colors.brandSoft, borderColor: `${colors.brand}38` }]}
                  >
                    <View style={[styles.actionTileIcon, { backgroundColor: `${colors.brand}26` }]}>
                      <Pencil size={15} color={colors.brandLight} />
                    </View>
                    <Text numberOfLines={1} style={[styles.actionTileText, { color: isDark ? '#e0e7ff' : colors.brand }]}>
                      정보 수정
                    </Text>
                  </SpringPressable>
                )}
                {canTransfer && (
                  <SpringPressable
                    onPress={() => setShowTransfer(true)}
                    style={[styles.actionTile, { backgroundColor: `${colors.blue}15`, borderColor: `${colors.blue}38` }]}
                  >
                    <View style={[styles.actionTileIcon, { backgroundColor: `${colors.blue}24` }]}>
                      <ArrowRightLeft size={15} color={colors.blue} />
                    </View>
                    <Text numberOfLines={1} style={[styles.actionTileText, { color: colors.blue }]}>
                      보호소 이동
                    </Text>
                  </SpringPressable>
                )}
                {dog.status === 'HOSPITAL' && canDischarge ? (
                  <SpringPressable
                    onPress={handleDischarge}
                    style={[styles.actionTile, { backgroundColor: `${colors.green}15`, borderColor: `${colors.green}38` }]}
                  >
                    <View style={[styles.actionTileIcon, { backgroundColor: `${colors.green}24` }]}>
                      <CheckCircle2 size={15} color={colors.green} />
                    </View>
                    <Text numberOfLines={1} style={[styles.actionTileText, { color: colors.green }]}>
                      퇴원 처리
                    </Text>
                  </SpringPressable>
                ) : canHospital && !['HOSPITAL', 'DECEASED', 'ADOPTED'].includes(dog.status) ? (
                  <SpringPressable
                    onPress={() => setShowHospital(true)}
                    style={[styles.actionTile, { backgroundColor: `${colors.amber}15`, borderColor: `${colors.amber}38` }]}
                  >
                    <View style={[styles.actionTileIcon, { backgroundColor: `${colors.amber}24` }]}>
                      <Stethoscope size={15} color={colors.amber} />
                    </View>
                    <Text numberOfLines={1} style={[styles.actionTileText, { color: colors.amber }]}>
                      병원 이동
                    </Text>
                  </SpringPressable>
                ) : null}
                {canPortal && !['ADOPTED', 'DECEASED'].includes(dog.status) && (
                  <SpringPressable
                    onPress={handleSendToPortal}
                    style={[styles.actionTile, { backgroundColor: `${colors.purple}15`, borderColor: `${colors.purple}38` }]}
                  >
                    <View style={[styles.actionTileIcon, { backgroundColor: `${colors.purple}24` }]}>
                      <Globe size={15} color={colors.purple} />
                    </View>
                    <Text numberOfLines={1} style={[styles.actionTileText, { color: colors.purple }]}>
                      입양 포털 전송
                    </Text>
                  </SpringPressable>
                )}
                {canDeceased && dog.status !== 'DECEASED' && (
                  <SpringPressable
                    onPress={handleDeceased}
                    style={[styles.actionTile, { backgroundColor: `${colors.red}12`, borderColor: `${colors.red}35` }]}
                  >
                    <View style={[styles.actionTileIcon, { backgroundColor: `${colors.red}20` }]}>
                      <Skull size={15} color={colors.red} />
                    </View>
                    <Text numberOfLines={1} style={[styles.actionTileText, { color: colors.red }]}>
                      사망 처리
                    </Text>
                  </SpringPressable>
                )}
              </View>
            </View>
          )}

          {/* Foster Eligible Switch */}
          <View style={[styles.switchRow, { backgroundColor: colors.surface, borderColor: colors.border, opacity: canToggleFoster ? 1 : 0.72 }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>임시 보호 가능</Text>
              <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 1 }}>
                {canToggleFoster ? '임시보호 모집 가능 대상으로 표시합니다' : '조회 전용 (권한 필요)'}
              </Text>
            </View>
            <Switch
              value={Boolean(dog.fosterEligible)}
              disabled={!canToggleFoster}
              onValueChange={handleToggleFoster}
              trackColor={{ false: colors.surface2, true: '#14b8a6' }}
              thumbColor="#fff"
            />
          </View>

          {/* Segmented Tab Switcher */}
          {canViewHospital && (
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
          )}

          {tab === 'info' ? (
            <View style={[styles.infoCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {[
                ['등록번호', dog.registrationNumber || '-'],
                ['보호소', dog.shelter?.name || '-'],
                ['상태', STATUS_KR[dog.status] || dog.status],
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
              {canMedicalNotes && (
                <SpringPressable
                  onPress={() => setShowAddMedical(true)}
                  style={[styles.addRecordBtn, { backgroundColor: colors.brand }]}
                >
                  <Plus size={16} color="#fff" />
                  <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>진료 · 검사 기록 추가</Text>
                </SpringPressable>
              )}

              {records.length === 0 ? (
                <View style={[styles.infoCard, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center', paddingVertical: 28 }]}>
                  <Text style={{ color: colors.textMuted, fontSize: 13 }}>등록된 병원 · 검사 기록이 없습니다.</Text>
                </View>
              ) : (
                records.map((rec) => {
                  const files = parseAttachments(rec.attachments);
                  return (
                    <View key={rec.id} style={[styles.medRecCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <Text style={{ fontSize: 14, fontWeight: '800', color: colors.text, flex: 1 }}>
                          {rec.hospitalName || '동물병원'}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <Calendar size={12} color={colors.textMuted} />
                            <Text style={{ fontSize: 11, color: colors.textMuted }}>
                              {rec.hospitalDate?.slice(0, 10)}
                            </Text>
                          </View>
                          {canMedicalNotes && (
                            <SpringPressable onPress={() => handleDeleteMedicalRecord(rec)}>
                              <Trash2 size={15} color={colors.red} />
                            </SpringPressable>
                          )}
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

      {/* QR Code Modal */}
      <DogQRCode
        visible={showQR}
        onClose={() => setShowQR(false)}
        dogId={dog.id}
        dogName={dog.name}
      />

      {/* Edit Dog Modal */}
      <Modal visible={showEdit} transparent animationType="fade" onRequestClose={() => setShowEdit(false)}>
        <KeyboardAvoidingView style={styles.modalBg} behavior="padding">
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border, maxHeight: '85%' }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>강아지 정보 수정</Text>
              <SpringPressable onPress={() => setShowEdit(false)}>
                <X size={20} color={colors.textMuted} />
              </SpringPressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <TextInput value={editName} onChangeText={setEditName} placeholder="이름 *" placeholderTextColor={colors.textMuted} style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]} />
              <TextInput value={editBreed} onChangeText={setEditBreed} placeholder="품종" placeholderTextColor={colors.textMuted} style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput value={editAge} onChangeText={setEditAge} keyboardType="numeric" placeholder="나이" placeholderTextColor={colors.textMuted} style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]} />
                <TextInput value={editWeight} onChangeText={setEditWeight} keyboardType="decimal-pad" placeholder="체중(kg)" placeholderTextColor={colors.textMuted} style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]} />
              </View>
              <TextInput value={editHealth} onChangeText={setEditHealth} placeholder="건강 상태" placeholderTextColor={colors.textMuted} style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]} />
              <TextInput value={editVaccine} onChangeText={setEditVaccine} placeholder="예방접종 상태" placeholderTextColor={colors.textMuted} style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]} />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, paddingHorizontal: 4 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>중성화 완료</Text>
                <Switch value={editNeutered} onValueChange={setEditNeutered} trackColor={{ false: colors.surface2, true: '#14b8a6' }} thumbColor="#fff" />
              </View>
              <TextInput value={editNotes} onChangeText={setEditNotes} multiline placeholder="메모" placeholderTextColor={colors.textMuted} style={[styles.input, { height: 76, paddingTop: 10, textAlignVertical: 'top', color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]} />
              <SpringPressable onPress={handleSaveEdit} disabled={savingAction} style={[styles.saveBtn, { backgroundColor: colors.brand }]}>
                <Text style={{ color: '#fff', fontWeight: '800' }}>{savingAction ? '저장 중...' : '수정 저장'}</Text>
              </SpringPressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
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
        <KeyboardAvoidingView style={styles.modalBg} behavior="padding">
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border, maxHeight: '85%' }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>병원 이동</Text>
              <SpringPressable onPress={() => setShowHospital(false)}>
                <X size={20} color={colors.textMuted} />
              </SpringPressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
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
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add Medical Record Modal */}
      <Modal visible={showAddMedical} transparent animationType="fade" onRequestClose={() => setShowAddMedical(false)}>
        <KeyboardAvoidingView style={styles.modalBg} behavior="padding">
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border, maxHeight: '85%' }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>진료 · 검사 기록 추가</Text>
              <SpringPressable onPress={() => setShowAddMedical(false)}>
                <X size={20} color={colors.textMuted} />
              </SpringPressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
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
                카메라 촬영 / 사진 첨부 ({medAttachments.length}장)
              </Text>
            </SpringPressable>
            <SpringPressable onPress={handleSaveMedicalRecord} disabled={savingAction} style={[styles.saveBtn, { backgroundColor: colors.brand }]}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>{savingAction ? '저장 중...' : '기록 저장'}</Text>
            </SpringPressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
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
    bottom: 34,
    left: 18,
    right: 18,
  },
  heroName: { fontSize: 28, fontWeight: '900', color: '#fff', letterSpacing: -0.5 },
  heroMeta: { fontSize: 13, color: 'rgba(224,231,255,0.88)', marginTop: 4, fontWeight: '600' },
  statusHeroBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusHeroText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#ffffff',
  },
  sheetBody: {
    marginTop: -20,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 16,
    paddingTop: 18,
  },
  specRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  specCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  actionsCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 13,
    marginBottom: 14,
  },
  sectionMicroTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
    marginBottom: 10,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionTile: {
    width: '48.6%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  actionTileIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTileText: {
    fontSize: 12.5,
    fontWeight: '800',
    flex: 1,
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
