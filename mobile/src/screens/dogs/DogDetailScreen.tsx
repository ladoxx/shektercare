import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, Image, Modal, Pressable,
  TextInput, FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { dogsApi } from '../../api/dogs';
import { sheltersApi, sectionsApi, cagesApi } from '../../api/shelters';
import { useColors } from '../../contexts/ThemeContext';
import { getDogPhotoUrl } from '../../utils/photo';
import { DogStatusBadge } from '../../components/ui/Badge';
import { useAuth } from '../../contexts/AuthContext';
import { useFontSize } from '../../contexts/FontSizeContext';
import DogQRCode from '../../components/DogQRCode';
import { Dog, Shelter, Section, Cage, StatusLog } from '../../types';

// ─── 유틸 ────────────────────────────────────────────────────────────────────
function formatDate(d?: string) {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
}

// ─── 작은 컴포넌트 ────────────────────────────────────────────────────────────
function InfoRow({ label, value }: { label: string; value: string }) {
  const c = useColors();
  const S = createStyles(c);
  return (
    <View style={S.infoRow}>
      <Text style={S.infoKey}>{label}</Text>
      <Text style={S.infoVal}>{value}</Text>
    </View>
  );
}

function SectionHeader({ title }: { title: string }) {
  const c = useColors();
  const S = createStyles(c);
  return <Text style={S.sectionHeader}>{title}</Text>;
}

// ─── 모달 컴포넌트 ────────────────────────────────────────────────────────────
function BottomModal({ visible, onClose, title, children }: any) {
  const c = useColors();
  const S = createStyles(c);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={S.overlay} onPress={onClose}>
        <Pressable style={S.sheet} onPress={e => e.stopPropagation()}>
          <View style={S.sheetHandle} />
          <Text style={S.sheetTitle}>{title}</Text>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function FieldInput({ label, value, onChangeText, placeholder, multiline, keyboardType }: any) {
  const c = useColors();
  const S = createStyles(c);
  return (
    <View style={S.fieldBox}>
      <Text style={S.fieldLabel}>{label}</Text>
      <TextInput
        style={[S.fieldInput, multiline && { height: 80, textAlignVertical: 'top' }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.textMuted}
        multiline={multiline}
        keyboardType={keyboardType}
      />
    </View>
  );
}

function SelectPicker({ label, value, options, onSelect }: {
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onSelect: (id: string) => void;
}) {
  const c = useColors();
  const S = createStyles(c);
  const [open, setOpen] = useState(false);
  const selected = options.find(o => o.id === value);
  return (
    <View style={S.fieldBox}>
      <Text style={S.fieldLabel}>{label}</Text>
      <TouchableOpacity style={S.selectBtn} onPress={() => setOpen(true)}>
        <Text style={[S.selectText, !selected && { color: c.textMuted }]}>
          {selected ? selected.label : '선택하세요'}
        </Text>
        <Text style={{ color: c.textMuted }}>›</Text>
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={S.overlay} onPress={() => setOpen(false)}>
          <View style={[S.sheet, { maxHeight: '60%' }]}>
            <View style={S.sheetHandle} />
            <Text style={S.sheetTitle}>{label}</Text>
            <FlatList
              data={options}
              keyExtractor={o => o.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[S.optionRow, item.id === value && S.optionRowActive]}
                  onPress={() => { onSelect(item.id); setOpen(false); }}
                >
                  <Text style={[S.optionText, item.id === value && S.optionTextActive]}>
                    {item.label}
                  </Text>
                  {item.id === value && <Text style={{ color: c.tealLight }}>✓</Text>}
                </TouchableOpacity>
              )}
            />
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

// ─── ANA EKRAN ────────────────────────────────────────────────────────────────
export default function DogDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { permissions, user } = useAuth();
  const { dogId } = route.params;

  const [dog, setDog] = useState<Dog | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'info' | 'health' | 'history'>('info');
  const [photoLoading, setPhotoLoading] = useState(false);

  // Modals
  const [qrModal, setQrModal] = useState(false);
  const [photoModal, setPhotoModal] = useState(false);
  const [hospitalModal, setHospitalModal] = useState(false);
  const [transferModal, setTransferModal] = useState(false);
  const [cageModal, setCageModal] = useState(false);
  const [adoptionModal, setAdoptionModal] = useState(false);
  const [deceasedModal, setDeceasedModal] = useState(false);
  const [editModal, setEditModal] = useState(false);

  // Hospital form
  const [hospName, setHospName] = useState('');
  const [hospDept, setHospDept] = useState('');
  const [hospReason, setHospReason] = useState('');
  const [hospLoading, setHospLoading] = useState(false);

  // Transfer form
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [transferShelterId, setTransferShelterId] = useState('');
  const [transferSections, setTransferSections] = useState<Section[]>([]);
  const [transferSectionId, setTransferSectionId] = useState('');
  const [transferCages, setTransferCages] = useState<Cage[]>([]);
  const [transferCageId, setTransferCageId] = useState('');
  const [transferLoading, setTransferLoading] = useState(false);

  // Cage change form
  const [cageSections, setCageSections] = useState<Section[]>([]);
  const [cageSectionId, setCageSectionId] = useState('');
  const [cageCages, setCageCages] = useState<Cage[]>([]);
  const [cageCageId, setCageCageId] = useState('');

  // Adoption form
  const [adopterName, setAdopterName] = useState('');
  const [adopterContact, setAdopterContact] = useState('');

  // Deceased form
  const [deceasedDate, setDeceasedDate] = useState(new Date().toISOString().split('T')[0]);
  const [deceasedReason, setDeceasedReason] = useState('');
  const [deceasedNotes, setDeceasedNotes] = useState('');

  // Edit form
  const [editForm, setEditForm] = useState<any>({});

  const c = useColors();
  const S = useMemo(() => createStyles(c), [c]);

  // 권한 계산
  const perms = (permissions || {}) as Record<string, boolean>;
  const canDeceased = ['SUPER_ADMIN', 'SHELTER_ADMIN', 'SHELTER_MANAGER'].includes(user?.role || '');
  const { fs } = useFontSize();

  const load = useCallback(async () => {
    try {
      const data = await dogsApi.getById(dogId);
      setDog(data);
      setEditForm({
        name: data.name || '',
        registrationNumber: data.registrationNumber || '',
        breed: data.breed || '',
        gender: data.gender || 'MALE',
        age: data.age?.toString() || '',
        weight: data.weight?.toString() || '',
        color: data.color || '',
        arrivalDate: data.arrivalDate ? data.arrivalDate.split('T')[0] : '',
        healthStatus: data.healthStatus || '',
        vaccineStatus: data.vaccineStatus || '',
        neutered: data.neutered || false,
        specialCare: data.specialCare || false,
        notes: data.notes || '',
      });
    } catch {
      Alert.alert('오류', '강아지 정보를 불러올 수 없습니다.');
    } finally {
      setLoading(false);
    }
  }, [dogId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // 보호소 목록 로드 (transfer/cage 모달용)
  useEffect(() => {
    sheltersApi.getAll().then(setShelters).catch(() => {});
  }, []);

  // Transfer: 보호소 선택 → 구역 로드
  useEffect(() => {
    if (!transferShelterId) { setTransferSections([]); setTransferSectionId(''); setTransferCages([]); setTransferCageId(''); return; }
    sectionsApi.getByShelter(transferShelterId).then(data => {
      setTransferSections(data);
      setTransferSectionId('');
      setTransferCages([]);
      setTransferCageId('');
    });
  }, [transferShelterId]);

  // Transfer: 구역 선택 → 빈 케이지 로드
  useEffect(() => {
    if (!transferSectionId) { setTransferCages([]); setTransferCageId(''); return; }
    cagesApi.getBySection(transferSectionId).then(data => {
      const empty = data.filter((c: Cage) => c.status === 'EMPTY');
      setTransferCages(empty);
      setTransferCageId('');
    });
  }, [transferSectionId]);

  // Cage change: 현재 보호소 구역 로드
  useEffect(() => {
    if (!cageModal || !dog?.shelterId) return;
    sectionsApi.getByShelter(dog.shelterId).then(data => {
      setCageSections(data);
      setCageSectionId(dog.sectionId || '');
    });
  }, [cageModal, dog?.shelterId]);

  useEffect(() => {
    if (!cageSectionId) { setCageCages([]); setCageCageId(''); return; }
    cagesApi.getBySection(cageSectionId).then(data => {
      const empty = data.filter((c: Cage) => c.status === 'EMPTY' || c.id === dog?.cageId);
      setCageCages(empty);
      setCageCageId(dog?.cageId || '');
    });
  }, [cageSectionId]);

  // ─── 액션 핸들러 ──────────────────────────────────────────────────────────

  const handleHospitalSubmit = async () => {
    if (!hospReason.trim()) { Alert.alert('오류', '입원 사유를 입력하세요.'); return; }
    setHospLoading(true);
    try {
      await dogsApi.sendToHospital(dogId, { reason: hospReason, hospitalName: hospName, department: hospDept });
      setHospitalModal(false);
      setHospName(''); setHospDept(''); setHospReason('');
      await load();
      Alert.alert('완료', '병원으로 이동했습니다.');
    } catch (e: any) {
      Alert.alert('오류', e.response?.data?.error || '처리에 실패했습니다.');
    } finally {
      setHospLoading(false);
    }
  };

  const handleReturn = () => {
    Alert.alert('보호소로 복귀', '정말 복귀 처리하시겠습니까?', [
      { text: '취소', style: 'cancel' },
      { text: '확인', onPress: async () => {
        try {
          await dogsApi.returnFromHospital(dogId);
          await load();
          Alert.alert('완료', '보호소로 복귀했습니다.');
        } catch (e: any) {
          Alert.alert('오류', e.response?.data?.error || '처리에 실패했습니다.');
        }
      }},
    ]);
  };

  const handleTransferSubmit = async () => {
    if (!transferShelterId) { Alert.alert('오류', '이동할 보호소를 선택하세요.'); return; }
    if (transferSections.length > 0 && !transferSectionId) { Alert.alert('오류', '구역을 선택하세요.'); return; }
    if (transferCages.length > 0 && !transferCageId) {
      Alert.alert('오류', '선택한 구역에 빈 케이지가 없습니다.');
      return;
    }
    setTransferLoading(true);
    try {
      await dogsApi.transfer(dogId, {
        newShelterId: transferShelterId,
        newSectionId: transferSectionId || undefined,
        newCageId: transferCageId || undefined,
      });
      setTransferModal(false);
      setTransferShelterId(''); setTransferSectionId(''); setTransferCageId('');
      await load();
      Alert.alert('완료', '보호소 이동이 완료됐습니다.');
    } catch (e: any) {
      Alert.alert('오류', e.response?.data?.error || '처리에 실패했습니다.');
    } finally {
      setTransferLoading(false);
    }
  };

  const handleCageSubmit = async () => {
    try {
      if (transferCageId) {
        await cagesApi.assignDog(cageCageId, dogId);
      }
      setCageModal(false);
      await load();
      Alert.alert('완료', '케이지가 변경됐습니다.');
    } catch (e: any) {
      Alert.alert('오류', e.response?.data?.error || '처리에 실패했습니다.');
    }
  };

  const handleAdoptionSubmit = async () => {
    if (!adopterName.trim()) { Alert.alert('오류', '입양자 이름을 입력하세요.'); return; }
    try {
      await dogsApi.adopt(dogId, { adopterName, adopterContact });
      setAdoptionModal(false);
      setAdopterName(''); setAdopterContact('');
      await load();
      Alert.alert('완료', '입양 처리가 완료됐습니다.');
    } catch (e: any) {
      Alert.alert('오류', e.response?.data?.error || '처리에 실패했습니다.');
    }
  };

  const handleDeceasedSubmit = async () => {
    if (!deceasedDate) { Alert.alert('오류', '사망일을 입력하세요.'); return; }
    try {
      await dogsApi.deceased(dogId, { reason: deceasedReason, notes: deceasedNotes, deceasedDate });
      setDeceasedModal(false);
      await load();
      Alert.alert('완료', '사망 처리가 완료됐습니다.');
    } catch (e: any) {
      Alert.alert('오류', e.response?.data?.error || '처리에 실패했습니다.');
    }
  };

  const handleToggleFoster = async () => {
    try {
      await dogsApi.toggleFosterEligible(dogId, !dog?.fosterEligible);
      await load();
    } catch (e: any) {
      Alert.alert('오류', e.response?.data?.error || '처리에 실패했습니다.');
    }
  };

  const handleDelete = () => {
    Alert.alert('삭제 확인', `정말 "${dog?.name}"을(를) 삭제하시겠습니까?`, [
      { text: '취소', style: 'cancel' },
      { text: '삭제', style: 'destructive', onPress: async () => {
        try {
          await dogsApi.delete(dogId);
          navigation.goBack();
        } catch (e: any) {
          Alert.alert('오류', e.response?.data?.error || '삭제에 실패했습니다.');
        }
      }},
    ]);
  };

  const handleEditSubmit = async () => {
    try {
      await dogsApi.update(dogId, {
        ...editForm,
        age: editForm.age ? parseInt(editForm.age) : undefined,
        weight: editForm.weight ? parseFloat(editForm.weight) : undefined,
      });
      setEditModal(false);
      await load();
      Alert.alert('완료', '정보가 업데이트됐습니다.');
    } catch (e: any) {
      Alert.alert('오류', e.response?.data?.error || '저장에 실패했습니다.');
    }
  };

  const pickPhoto = async (source: 'camera' | 'gallery') => {
    setPhotoModal(false);
    const result = source === 'camera'
      ? await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.9 })
      : await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (result.canceled) return;
    const m = await ImageManipulator.manipulateAsync(
      result.assets[0].uri,
      [{ resize: { width: 800 } }],
      { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
    );
    setPhotoLoading(true);
    try {
      const updated = await dogsApi.uploadPhoto(dogId, m.uri);
      setDog(updated);
    } catch { Alert.alert('오류', '사진 업로드에 실패했습니다.'); }
    finally { setPhotoLoading(false); }
  };

  // ─── 렌더 ──────────────────────────────────────────────────────────────────
  if (loading) return <View style={S.center}><ActivityIndicator color={c.tealLight} size="large" /></View>;
  if (!dog) return null;

  const isHospital = dog.status === 'HOSPITAL' || dog.status === 'TREATMENT';
  const isAdopted = dog.status === 'ADOPTED';
  const isDeceased = dog.status === 'DECEASED';

  const shelterOptions = shelters.map(s => ({ id: s.id, label: s.name }));
  const transferSectionOptions = transferSections.map(s => ({ id: s.id, label: s.name }));
  const transferCageOptions = transferCages.map(c => ({ id: c.id, label: `${(c as any).number}번 케이지` }));
  const cageSectionOptions = cageSections.map(s => ({ id: s.id, label: s.name }));
  const cageCageOptions = cageCages.map(c => ({ id: c.id, label: `${(c as any).number}번 케이지` }));

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      {/* ── 헤더 ── */}
      <View style={S.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={S.backBtn}>
          <Text style={S.backText}>‹ 목록</Text>
        </TouchableOpacity>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity onPress={() => setQrModal(true)} style={S.qrBtn}>
            <Text style={S.qrBtnText}>QR</Text>
          </TouchableOpacity>
          {perms.dog_edit && (
            <TouchableOpacity onPress={() => setEditModal(true)} style={S.editBtn}>
              <Text style={S.editBtnText}>편집</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ── 프로필 ── */}
      <View style={S.profileCard}>
        <TouchableOpacity
          style={S.photoBox}
          onPress={() => perms.dog_edit && setPhotoModal(true)}
          disabled={!perms.dog_edit}
        >
          {photoLoading
            ? <ActivityIndicator color={c.tealLight} />
            : (() => { const photoUri = getDogPhotoUrl(dog); return photoUri
              ? <Image source={{ uri: photoUri }} style={S.dogPhoto} />
              : <Text style={{ fontSize: 40 }}>🐶</Text>; })()
          }
          {perms.dog_edit && !photoLoading && (
            <View style={S.cameraTag}><Text style={S.cameraTagText}>📷</Text></View>
          )}
        </TouchableOpacity>
        <View style={S.profileInfo}>
          <Text style={S.dogName}>{dog.name}</Text>
          <Text style={S.dogMeta}>{dog.breed || '혼합견'} · {dog.gender === 'MALE' ? '수컷' : '암컷'}</Text>
          <Text style={S.dogMeta}>{dog.shelter?.name}{dog.cage ? ` · ${(dog.cage as any).number}번` : ''}</Text>
          <View style={S.badgeRow}>
            <DogStatusBadge status={dog.status} />
            {dog.fosterEligible && (
              <View style={S.fosterBadge}><Text style={S.fosterBadgeText}>임시보호 가능</Text></View>
            )}
            {dog.specialCare && (
              <View style={S.specialBadge}><Text style={S.specialBadgeText}>특별관리</Text></View>
            )}
          </View>
        </View>
      </View>

      {/* ── 탭 ── */}
      <View style={S.tabs}>
        {(['info', 'health', 'history'] as const).map(t => (
          <TouchableOpacity key={t} style={[S.tab, activeTab === t && S.tabActive]} onPress={() => setActiveTab(t)}>
            <Text style={[S.tabText, activeTab === t && S.tabTextActive]}>
              {t === 'info' ? '기본 정보' : t === 'health' ? '건강 정보' : '히스토리'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView style={S.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 30 }}>
        {/* ── 기본 정보 탭 ── */}
        {activeTab === 'info' && (
          <View style={S.tabContent}>
            <InfoRow label="이름" value={dog.name} />
            <InfoRow label="등록번호" value={dog.registrationNumber || '-'} />
            <InfoRow label="품종" value={dog.breed || '-'} />
            <InfoRow label="성별" value={dog.gender === 'MALE' ? '수컷' : '암컷'} />
            <InfoRow label="나이" value={dog.age ? `${dog.age}살` : '-'} />
            <InfoRow label="체중" value={dog.weight ? `${dog.weight} kg` : '-'} />
            <InfoRow label="색상" value={dog.color || '-'} />
            <InfoRow label="보호소" value={dog.shelter?.name || '-'} />
            <InfoRow label="구역" value={dog.section?.name || '-'} />
            <InfoRow label="케이지" value={dog.cage ? `${(dog.cage as any).number}번` : '-'} />
            <InfoRow label="입소일" value={formatDate(dog.arrivalDate)} />
            {(dog as any).character && <InfoRow label="성격" value={(dog as any).character} />}
          </View>
        )}

        {/* ── 건강 정보 탭 ── */}
        {activeTab === 'health' && (
          <View style={S.tabContent}>
            <InfoRow label="건강 상태" value={dog.healthStatus || '-'} />
            <InfoRow label="백신 상태" value={dog.vaccineStatus || '-'} />
            <InfoRow label="중성화" value={dog.neutered ? '완료' : '미완료'} />
            <InfoRow label="특별 관리" value={dog.specialCare ? '필요' : '불필요'} />
            {dog.notes && <InfoRow label="비고" value={dog.notes} />}

            {/* 병원 기록 */}
            {(dog as any).hospitalRecords?.length > 0 && (
              <>
                <SectionHeader title="병원 기록" />
                {(dog as any).hospitalRecords.map((r: any) => (
                  <View key={r.id} style={S.recordCard}>
                    <Text style={S.recordTitle}>{r.reason || '사유 없음'}</Text>
                    <Text style={S.recordMeta}>
                      입원: {formatDate(r.hospitalDate)}
                      {r.returnDate ? ` · 퇴원: ${formatDate(r.returnDate)}` : ' · 재원 중'}
                    </Text>
                    {r.hospitalName && <Text style={S.recordMeta}>🏥 {r.hospitalName}</Text>}
                    {r.notes && <Text style={S.recordNotes}>{r.notes}</Text>}
                  </View>
                ))}
              </>
            )}
          </View>
        )}

        {/* ── 히스토리 탭 ── */}
        {activeTab === 'history' && (
          <View style={S.tabContent}>
            {(dog.statusLogs || []).length === 0
              ? <Text style={S.emptyText}>기록이 없습니다</Text>
              : (dog.statusLogs || []).map((log: StatusLog) => (
                  <View key={log.id} style={S.logRow}>
                    <View style={S.logDot} />
                    <View style={S.logInfo}>
                      <Text style={S.logStatus}>{log.toStatus}</Text>
                      {log.reason && <Text style={S.logReason}>{log.reason}</Text>}
                      <Text style={S.logDate}>
                        {formatDate(log.createdAt)} · {log.user?.name || '시스템'}
                      </Text>
                    </View>
                  </View>
                ))
            }
          </View>
        )}

        {/* ── 상태 액션 버튼들 ── */}
        {!isDeceased && (
          <View style={S.actionsSection}>
            <Text style={S.actionsTitle}>상태 관리</Text>

            {/* 병원으로 이동 */}
            {perms.hospital_admit && !isHospital && !isAdopted && (
              <ActionBtn
                emoji="🏥" label="병원으로 이동"
                color={c.amber}
                onPress={() => setHospitalModal(true)}
              />
            )}

            {/* 보호소로 복귀 */}
            {perms.hospital_discharge && isHospital && (
              <ActionBtn
                emoji="🏠" label="보호소로 복귀"
                color={c.green}
                onPress={handleReturn}
              />
            )}

            {/* 입양 처리 */}
            {perms.adoption_start && !isAdopted && (
              <ActionBtn
                emoji="❤️" label="입양 처리"
                color={c.purple}
                onPress={() => setAdoptionModal(true)}
              />
            )}

            {/* 임시 보호 가능 토글 */}
            {perms.foster_eligible_toggle && (
              <ActionBtn
                emoji={dog.fosterEligible ? '🔴' : '💚'}
                label={dog.fosterEligible ? '임시보호 가능 해제' : '임시보호 가능 설정'}
                color={dog.fosterEligible ? c.red : c.green}
                onPress={handleToggleFoster}
              />
            )}

            {/* 케이지 이동 */}
            {perms.cage_status_change && !isAdopted && (
              <ActionBtn
                emoji="🔀" label="케이지 변경"
                color={c.blue}
                onPress={() => setCageModal(true)}
              />
            )}

            {/* 보호소 이동 */}
            {perms.cage_transfer && (
              <ActionBtn
                emoji="🚚" label="보호소 이동"
                color={c.teal}
                onPress={() => { setTransferShelterId(''); setTransferModal(true); }}
              />
            )}

            {/* 사망 처리 */}
            {canDeceased && !isDeceased && (
              <ActionBtn
                emoji="💔" label="사망 처리"
                color={c.textMuted}
                onPress={() => setDeceasedModal(true)}
              />
            )}

            {/* 삭제 */}
            {perms.dog_delete && (
              <ActionBtn
                emoji="🗑️" label="강아지 삭제"
                color={c.red}
                onPress={handleDelete}
              />
            )}
          </View>
        )}
      </ScrollView>

      {/* ══════════ 모달들 ══════════ */}

      {/* 📷 사진 */}
      <BottomModal visible={photoModal} onClose={() => setPhotoModal(false)} title="사진 변경">
        <TouchableOpacity style={S.sheetOption} onPress={() => pickPhoto('camera')}>
          <Text style={S.sheetOptionText}>📷  카메라로 찍기</Text>
        </TouchableOpacity>
        <TouchableOpacity style={S.sheetOption} onPress={() => pickPhoto('gallery')}>
          <Text style={S.sheetOptionText}>🖼️  갤러리에서 선택</Text>
        </TouchableOpacity>
      </BottomModal>

      {/* 🏥 병원 */}
      <BottomModal visible={hospitalModal} onClose={() => setHospitalModal(false)} title="병원으로 이동">
        <FieldInput label="병원명" value={hospName} onChangeText={setHospName} placeholder="예: 서울 동물병원" />
        <FieldInput label="진료과 / 담당의" value={hospDept} onChangeText={setHospDept} placeholder="예: 외과, 내과" />
        <FieldInput label="입원 사유 *" value={hospReason} onChangeText={setHospReason} placeholder="예: 슬개골 수술, 피부병 치료" />
        <TouchableOpacity
          style={[S.submitBtn, hospLoading && S.submitBtnDisabled]}
          onPress={handleHospitalSubmit}
          disabled={hospLoading}
        >
          {hospLoading ? <ActivityIndicator color="white" /> : <Text style={S.submitBtnText}>병원으로 이동</Text>}
        </TouchableOpacity>
      </BottomModal>

      {/* 🚚 보호소 이동 */}
      <BottomModal visible={transferModal} onClose={() => setTransferModal(false)} title="보호소 이동">
        <SelectPicker
          label="이동할 보호소 *"
          value={transferShelterId}
          options={shelterOptions}
          onSelect={setTransferShelterId}
        />
        {transferSections.length > 0 && (
          <SelectPicker
            label="구역 *"
            value={transferSectionId}
            options={transferSectionOptions}
            onSelect={setTransferSectionId}
          />
        )}
        {transferSectionId && transferCages.length === 0 && (
          <Text style={S.warnText}>⚠️ 선택한 구역에 빈 케이지가 없습니다</Text>
        )}
        {transferCages.length > 0 && (
          <SelectPicker
            label="빈 케이지"
            value={transferCageId}
            options={transferCageOptions}
            onSelect={setTransferCageId}
          />
        )}
        <TouchableOpacity
          style={[S.submitBtn, transferLoading && S.submitBtnDisabled]}
          onPress={handleTransferSubmit}
          disabled={transferLoading}
        >
          {transferLoading ? <ActivityIndicator color="white" /> : <Text style={S.submitBtnText}>이동 확인</Text>}
        </TouchableOpacity>
      </BottomModal>

      {/* 🔀 케이지 변경 */}
      <BottomModal visible={cageModal} onClose={() => setCageModal(false)} title="케이지 변경">
        <SelectPicker label="구역" value={cageSectionId} options={cageSectionOptions} onSelect={setCageSectionId} />
        {cageSections.length > 0 && cageCages.length > 0 && (
          <SelectPicker label="케이지" value={cageCageId} options={cageCageOptions} onSelect={setCageCageId} />
        )}
        <TouchableOpacity style={S.submitBtn} onPress={handleCageSubmit}>
          <Text style={S.submitBtnText}>변경 확인</Text>
        </TouchableOpacity>
      </BottomModal>

      {/* ❤️ 입양 */}
      <BottomModal visible={adoptionModal} onClose={() => setAdoptionModal(false)} title="입양 처리">
        <FieldInput label="입양자 이름 *" value={adopterName} onChangeText={setAdopterName} placeholder="홍길동" />
        <FieldInput label="연락처" value={adopterContact} onChangeText={setAdopterContact} placeholder="010-0000-0000" keyboardType="phone-pad" />
        <TouchableOpacity style={S.submitBtn} onPress={handleAdoptionSubmit}>
          <Text style={S.submitBtnText}>입양 처리</Text>
        </TouchableOpacity>
      </BottomModal>

      {/* 💔 사망 */}
      <BottomModal visible={deceasedModal} onClose={() => setDeceasedModal(false)} title="사망 처리">
        <FieldInput label="사망일 *" value={deceasedDate} onChangeText={setDeceasedDate} placeholder="YYYY-MM-DD" />
        <FieldInput label="사망 원인" value={deceasedReason} onChangeText={setDeceasedReason} placeholder="예: 노환, 질병" />
        <FieldInput label="메모" value={deceasedNotes} onChangeText={setDeceasedNotes} placeholder="추가 내용" multiline />
        <TouchableOpacity style={[S.submitBtn, { backgroundColor: c.red }]} onPress={handleDeceasedSubmit}>
          <Text style={S.submitBtnText}>사망 처리</Text>
        </TouchableOpacity>
      </BottomModal>

      {/* ✏️ 편집 */}
      <Modal visible={editModal} animationType="slide" onRequestClose={() => setEditModal(false)}>
        <SafeAreaView style={S.safe} edges={['top']}>
          <View style={S.editHeader}>
            <TouchableOpacity onPress={() => setEditModal(false)}>
              <Text style={S.cancelText}>취소</Text>
            </TouchableOpacity>
            <Text style={S.editTitle}>정보 편집</Text>
            <TouchableOpacity onPress={handleEditSubmit}>
              <Text style={S.saveText}>저장</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={{ padding: 16 }} showsVerticalScrollIndicator={false}>
            <Text style={S.editSectionTitle}>기본 정보</Text>
            <FieldInput label="이름 *" value={editForm.name} onChangeText={(v: string) => setEditForm((f: any) => ({ ...f, name: v }))} placeholder="강아지 이름" />
            <FieldInput label="등록번호" value={editForm.registrationNumber} onChangeText={(v: string) => setEditForm((f: any) => ({ ...f, registrationNumber: v }))} placeholder="등록번호" />
            <FieldInput label="품종" value={editForm.breed} onChangeText={(v: string) => setEditForm((f: any) => ({ ...f, breed: v }))} placeholder="골든 리트리버" />
            <View style={S.fieldBox}>
              <Text style={S.fieldLabel}>성별</Text>
              <View style={S.genderRow}>
                {(['MALE', 'FEMALE'] as const).map(g => (
                  <TouchableOpacity key={g} style={[S.genderBtn, editForm.gender === g && S.genderActive]}
                    onPress={() => setEditForm((f: any) => ({ ...f, gender: g }))}>
                    <Text style={[S.genderText, editForm.gender === g && S.genderActiveText]}>{g === 'MALE' ? '수컷' : '암컷'}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <FieldInput label="나이 (살)" value={editForm.age} onChangeText={(v: string) => setEditForm((f: any) => ({ ...f, age: v }))} placeholder="2" keyboardType="numeric" />
            <FieldInput label="체중 (kg)" value={editForm.weight} onChangeText={(v: string) => setEditForm((f: any) => ({ ...f, weight: v }))} placeholder="24.5" keyboardType="decimal-pad" />
            <FieldInput label="색상" value={editForm.color} onChangeText={(v: string) => setEditForm((f: any) => ({ ...f, color: v }))} placeholder="갈색" />
            <FieldInput label="입소일" value={editForm.arrivalDate} onChangeText={(v: string) => setEditForm((f: any) => ({ ...f, arrivalDate: v }))} placeholder="YYYY-MM-DD" />

            <Text style={[S.editSectionTitle, { marginTop: 16 }]}>건강 정보</Text>
            <FieldInput label="건강 상태" value={editForm.healthStatus} onChangeText={(v: string) => setEditForm((f: any) => ({ ...f, healthStatus: v }))} placeholder="예: 건강, 치료 중" />
            <FieldInput label="백신 상태" value={editForm.vaccineStatus} onChangeText={(v: string) => setEditForm((f: any) => ({ ...f, vaccineStatus: v }))} placeholder="예: 완료, 부분" />
            <View style={S.checkRow}>
              <TouchableOpacity style={S.checkBox} onPress={() => setEditForm((f: any) => ({ ...f, neutered: !f.neutered }))}>
                <Text style={S.checkMark}>{editForm.neutered ? '☑' : '☐'}</Text>
                <Text style={S.checkLabel}>중성화 완료</Text>
              </TouchableOpacity>
              <TouchableOpacity style={S.checkBox} onPress={() => setEditForm((f: any) => ({ ...f, specialCare: !f.specialCare }))}>
                <Text style={S.checkMark}>{editForm.specialCare ? '☑' : '☐'}</Text>
                <Text style={S.checkLabel}>특별 관리 필요</Text>
              </TouchableOpacity>
            </View>
            <FieldInput label="비고" value={editForm.notes} onChangeText={(v: string) => setEditForm((f: any) => ({ ...f, notes: v }))} placeholder="특이사항" multiline />
            <View style={{ height: 40 }} />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* QR 코드 */}
      <DogQRCode
        dogId={dogId}
        dogName={dog.name}
        visible={qrModal}
        onClose={() => setQrModal(false)}
      />
    </SafeAreaView>
  );
}

function ActionBtn({ emoji, label, color, onPress }: { emoji: string; label: string; color: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[S.actionBtn, { backgroundColor: color + '18', borderColor: color + '50' }]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={S.actionEmoji}>{emoji}</Text>
      <Text style={[S.actionLabel, { color }]}>{label}</Text>
      <Text style={{ color, fontSize: 18, opacity: 0.5 }}>›</Text>
    </TouchableOpacity>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.bg },
    center: { flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' },
    // Header
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
      backgroundColor: c.surface,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
    },
    backBtn: { padding: 4 },
    backText: { fontSize: 16, color: c.tealLight, fontWeight: '700' },
    qrBtn: { backgroundColor: c.purple + '25', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
    qrBtnText: { color: c.purple, fontWeight: '700', fontSize: 14 },
    editBtn: { backgroundColor: c.teal + '25', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
    editBtnText: { color: c.tealLight, fontWeight: '700', fontSize: 14 },
    // Profile
    profileCard: {
      backgroundColor: c.tealDark,
      padding: 18,
      flexDirection: 'row',
      gap: 16,
      alignItems: 'center',
    },
    photoBox: {
      width: 80, height: 80,
      borderRadius: 20,
      backgroundColor: 'rgba(0,0,0,0.25)',
      alignItems: 'center', justifyContent: 'center',
      borderWidth: 2, borderColor: 'rgba(255,255,255,0.15)',
      overflow: 'hidden',
    },
    dogPhoto: { width: 80, height: 80 },
    cameraTag: {
      position: 'absolute', bottom: 4, right: 4,
      backgroundColor: 'rgba(0,0,0,0.55)',
      borderRadius: 8, padding: 3,
    },
    cameraTagText: { fontSize: 12 },
    profileInfo: { flex: 1, gap: 4 },
    dogName: { fontSize: 22, fontWeight: '900', color: 'white' },
    dogMeta: { fontSize: 13, color: 'rgba(255,255,255,0.65)' },
    badgeRow: { flexDirection: 'row', gap: 6, marginTop: 4, flexWrap: 'wrap' },
    fosterBadge: { backgroundColor: 'rgba(168,85,247,0.25)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
    fosterBadgeText: { fontSize: 11, color: '#a855f7', fontWeight: '700' },
    specialBadge: { backgroundColor: 'rgba(245,158,11,0.25)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
    specialBadgeText: { fontSize: 11, color: c.amber, fontWeight: '700' },
    // Tabs
    tabs: { flexDirection: 'row', backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.border },
    tab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
    tabActive: { borderBottomWidth: 2, borderBottomColor: c.tealLight },
    tabText: { fontSize: 13, fontWeight: '600', color: c.textMuted },
    tabTextActive: { color: c.tealLight, fontWeight: '700' },
    scroll: { flex: 1 },
    // Tab content
    tabContent: { padding: 14, gap: 0 },
    infoRow: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.border,
    },
    infoKey: { fontSize: 14, color: c.textMuted, fontWeight: '500' },
    infoVal: { fontSize: 14, color: c.text, fontWeight: '700', maxWidth: '60%', textAlign: 'right' },
    sectionHeader: {
      fontSize: 11, fontWeight: '700', color: c.tealLight,
      letterSpacing: 1.5, textTransform: 'uppercase',
      marginTop: 16, marginBottom: 8,
    },
    recordCard: {
      backgroundColor: c.surface2, borderRadius: 12,
      padding: 12, marginBottom: 8, gap: 4,
    },
    recordTitle: { fontSize: 14, fontWeight: '700', color: c.text },
    recordMeta: { fontSize: 12, color: c.textMuted },
    recordNotes: { fontSize: 12, color: c.textMuted, fontStyle: 'italic' },
    logRow: { flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border },
    logDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.tealLight, marginTop: 4 },
    logInfo: { flex: 1, gap: 3 },
    logStatus: { fontSize: 14, fontWeight: '700', color: c.text },
    logReason: { fontSize: 13, color: c.textMuted },
    logDate: { fontSize: 12, color: c.textMuted },
    emptyText: { color: c.textMuted, textAlign: 'center', marginTop: 30, fontSize: 14 },
    // Actions
    actionsSection: { margin: 14, gap: 8 },
    actionsTitle: {
      fontSize: 11, fontWeight: '700', color: c.textMuted,
      letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 4,
    },
    actionBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      padding: 16, borderRadius: 14, borderWidth: 1,
    },
    actionEmoji: { fontSize: 20 },
    actionLabel: { flex: 1, fontSize: 15, fontWeight: '700' },
    // Modal
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
    sheet: {
      backgroundColor: c.surface,
      borderTopLeftRadius: 24, borderTopRightRadius: 24,
      padding: 20, paddingBottom: 36, gap: 10,
    },
    sheetHandle: {
      width: 36, height: 4, backgroundColor: c.surface2,
      borderRadius: 2, alignSelf: 'center', marginBottom: 8,
    },
    sheetTitle: { fontSize: 18, fontWeight: '900', color: c.text, marginBottom: 6 },
    sheetOption: {
      backgroundColor: c.surface2, borderRadius: 12,
      padding: 16, marginBottom: 6,
    },
    sheetOptionText: { fontSize: 15, fontWeight: '700', color: c.text },
    // Fields
    fieldBox: { marginBottom: 10 },
    fieldLabel: { fontSize: 12, color: c.textMuted, fontWeight: '700', marginBottom: 6 },
    fieldInput: {
      backgroundColor: c.surface2, borderRadius: 11,
      padding: 13, fontSize: 14, color: c.text,
      borderWidth: 1, borderColor: c.border,
    },
    selectBtn: {
      backgroundColor: c.surface2, borderRadius: 11,
      padding: 13, borderWidth: 1, borderColor: c.border,
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    },
    selectText: { fontSize: 14, color: c.text, fontWeight: '600' },
    optionRow: {
      padding: 14, borderBottomWidth: 1, borderBottomColor: c.border,
      flexDirection: 'row', justifyContent: 'space-between',
    },
    optionRowActive: { backgroundColor: c.teal + '15' },
    optionText: { fontSize: 14, color: c.text },
    optionTextActive: { color: c.tealLight, fontWeight: '700' },
    warnText: { fontSize: 13, color: c.amber, marginVertical: 4 },
    submitBtn: {
      backgroundColor: c.tealDark, borderRadius: 13,
      padding: 16, alignItems: 'center', marginTop: 6,
    },
    submitBtnDisabled: { opacity: 0.6 },
    submitBtnText: { color: 'white', fontWeight: '900', fontSize: 15 },
    // Edit modal
    editHeader: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      padding: 16, backgroundColor: c.surface,
      borderBottomWidth: 1, borderBottomColor: c.border,
    },
    cancelText: { fontSize: 15, color: c.textMuted, fontWeight: '600' },
    editTitle: { fontSize: 17, fontWeight: '900', color: c.text },
    saveText: { fontSize: 15, color: c.tealLight, fontWeight: '900' },
    editSectionTitle: {
      fontSize: 12, fontWeight: '700', color: c.tealLight,
      letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 10,
    },
    genderRow: { flexDirection: 'row', gap: 8 },
    genderBtn: {
      flex: 1, padding: 12, backgroundColor: c.surface2,
      borderRadius: 11, alignItems: 'center',
      borderWidth: 1, borderColor: c.border,
    },
    genderActive: { backgroundColor: c.teal + '25', borderColor: c.teal },
    genderText: { color: c.textMuted, fontWeight: '700', fontSize: 14 },
    genderActiveText: { color: c.tealLight },
    checkRow: { flexDirection: 'row', gap: 12, marginBottom: 10 },
    checkBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: c.surface2, borderRadius: 11 },
    checkMark: { fontSize: 20, color: c.tealLight },
    checkLabel: { fontSize: 14, color: c.text, fontWeight: '600' },
  });
}
