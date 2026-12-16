import { appAlert } from '../../components/ui/AppDialogModal';
import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  Modal,
  TextInput,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Building2,
  Pill,
  CheckCircle2,
  Plus,
  Trash2,
  PawPrint,
  Lock,
  Calendar,
  X,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react-native';
import { sheltersApi } from '../../api/shelters';
import { dogsApi } from '../../api/dogs';
import { resolveMediaUrl } from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { Shelter, ShelterMedicationItem, Dog } from '../../types';
import {
  FadeSlideIn,
  PulseDot,
  ShimmerBlock,
  SpringPressable,
  hapticTap,
} from '../../components/ui/AnimatedPrimitives';

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addCycle(dateStr: string, cycle: 'MONTHLY' | 'YEARLY'): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? new Date(`${dateStr}T00:00:00`) : new Date();
  if (cycle === 'YEARLY') base.setFullYear(base.getFullYear() + 1);
  else base.setMonth(base.getMonth() + 1);
  return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;
}

function getDaysUntil(dateStr: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateStr}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export default function ShelterListScreen() {
  const { user, permissions } = useAuth();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const canManageMeds = Boolean(permissions?.shelter_medication_manage) || user?.role === 'SUPER_ADMIN';

  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [selectedShelterId, setSelectedShelterId] = useState<string | null>(null);
  const [medications, setMedications] = useState<ShelterMedicationItem[]>([]);
  const [shelterDogs, setShelterDogs] = useState<Dog[]>([]);
  const [dogSearch, setDogSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Add Medication Modal (Admin / Permitted only)
  const [showAddMed, setShowAddMed] = useState(false);
  const [medName, setMedName] = useState('');
  const [medCycle, setMedCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [medDate, setMedDate] = useState(todayStr());
  const [medNote, setMedNote] = useState('');
  const [savingMed, setSavingMed] = useState(false);

  const loadShelterDetails = useCallback(async (sid: string) => {
    try {
      const [medRes, dogRes] = await Promise.all([
        sheltersApi.getMedications(sid).catch(() => ({ medications: [] })),
        dogsApi.getAll({ shelterId: sid, limit: 60 }).catch(() => ({ dogs: [] })),
      ]);
      const sortedMeds = [...(medRes.medications || [])].sort((a, b) => a.nextDate.localeCompare(b.nextDate));
      setMedications(sortedMeds);
      setShelterDogs(dogRes.dogs || dogRes || []);
    } catch {}
  }, []);

  const selectedShelterRef = useRef<string | null>(null);
  selectedShelterRef.current = selectedShelterId;

  const loadShelters = useCallback(async () => {
    try {
      const data: Shelter[] = await sheltersApi.getAll();
      setShelters(data);
      const prev = selectedShelterRef.current;
      const targetId = prev && data.some((s) => s.id === prev)
        ? prev
        : data[0]?.id || null;
      setSelectedShelterId(targetId);
      if (targetId) {
        await loadShelterDetails(targetId);
      }
    } catch {} finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadShelterDetails]);

  useFocusEffect(
    useCallback(() => {
      loadShelters();
    }, [loadShelters])
  );

  const handleSelectShelter = async (sid: string) => {
    setSelectedShelterId(sid);
    await loadShelterDetails(sid);
  };

  const handleMarkDone = async (item: ShelterMedicationItem) => {
    if (!selectedShelterId || !canManageMeds) return;
    const today = todayStr();
    const nextDate = addCycle(today, item.cycle);
    const updated = medications.map((m) =>
      m.id === item.id ? { ...m, lastGivenDate: today, nextDate } : m
    );
    try {
      const res = await sheltersApi.saveMedications(selectedShelterId, updated);
      setMedications([...(res.medications || [])].sort((a, b) => a.nextDate.localeCompare(b.nextDate)));
      hapticTap('success');
      appAlert('투약 완료', `"${item.name}" 투약 완료!\n다음 예정일: ${nextDate}`);
    } catch {
      hapticTap('warning');
      appAlert('오류', '투약 일정을 저장하지 못했습니다.');
    }
  };

  const handleAddMedication = async () => {
    if (!selectedShelterId || !medName.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(medDate.trim())) {
      hapticTap('warning');
      appAlert('입력 확인', '약품 이름과 날짜(YYYY-MM-DD)를 정확히 입력해 주세요.');
      return;
    }
    setSavingMed(true);
    try {
      const nextList: ShelterMedicationItem[] = [
        ...medications,
        {
          id: `med_${Date.now()}`,
          name: medName.trim(),
          cycle: medCycle,
          nextDate: medDate.trim(),
          dosageNote: medNote.trim(),
        },
      ];
      const res = await sheltersApi.saveMedications(selectedShelterId, nextList);
      setMedications([...(res.medications || [])].sort((a, b) => a.nextDate.localeCompare(b.nextDate)));
      hapticTap('success');
      setMedName('');
      setMedNote('');
      setMedDate(todayStr());
      setShowAddMed(false);
    } catch {
      hapticTap('warning');
      appAlert('저장 실패', '관리자 권한이 없거나 네트워크 오류입니다.');
    } finally {
      setSavingMed(false);
    }
  };

  const handleDeleteMed = (item: ShelterMedicationItem) => {
    if (!selectedShelterId || !canManageMeds) return;
    appAlert('일정 삭제', `"${item.name}" 일정을 삭제하시겠습니까?`, [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: async () => {
          try {
            const nextList = medications.filter((m) => m.id !== item.id);
            const res = await sheltersApi.saveMedications(selectedShelterId, nextList);
            setMedications(res.medications || []);
            hapticTap('medium');
          } catch {}
        },
      },
    ]);
  };

  const selectedShelter = shelters.find((s) => s.id === selectedShelterId);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <LinearGradient
        colors={['#15184c', '#2d3082']}
        style={[styles.header, { paddingTop: Math.max(insets.top + 14, 46) }]}
      >
        <View style={styles.headerRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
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
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>보호소 관리</Text>
              <Text style={styles.headerSub}>보호소별 정기 투약 일정 및 강아지 현황</Text>
            </View>
          </View>
          <View style={styles.countBadge}>
            <Building2 size={14} color="#2dd4bf" />
            <Text style={styles.countBadgeText}>{shelters.length}곳</Text>
          </View>
        </View>

        {/* Horizontal Shelter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, marginTop: 14 }}
        >
          {shelters.map((s) => {
            const active = s.id === selectedShelterId;
            return (
              <SpringPressable
                key={s.id}
                onPress={() => handleSelectShelter(s.id)}
                style={[
                  styles.shelterPill,
                  active
                    ? { backgroundColor: '#ffffff' }
                    : { backgroundColor: 'rgba(255,255,255,0.14)' },
                ]}
              >
                <Text
                  style={[
                    styles.shelterPillText,
                    { color: active ? '#1e2163' : '#e0e7ff' },
                  ]}
                >
                  {s.name} ({s._count?.dogs ?? 0})
                </Text>
              </SpringPressable>
            );
          })}
        </ScrollView>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 110 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadShelters();
            }}
            tintColor={colors.brandLight}
          />
        }
      >
        {loading ? (
          <View style={{ gap: 12 }}>
            <ShimmerBlock height={110} borderRadius={20} isDark={isDark} />
            <ShimmerBlock height={82} borderRadius={18} isDark={isDark} />
            <ShimmerBlock height={82} borderRadius={18} isDark={isDark} />
          </View>
        ) : (
          <>
            {/* Shelter Monthly & Yearly Medication Schedule Banner */}
            <FadeSlideIn index={0}>
              <View style={[styles.medCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.medHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <View style={[styles.medIconBox, { backgroundColor: colors.brandSoft }]}>
                      <Pill size={17} color={colors.brandLight} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.medTitle, { color: colors.text }]}>정기 투약 · 예방 일정</Text>
                      <Text style={[styles.medSub, { color: colors.textMuted }]}>
                        {selectedShelter?.name || '보호소'} · 월간 / 연간 약품 안내
                      </Text>
                    </View>
                  </View>
                  {canManageMeds ? (
                    <SpringPressable
                      onPress={() => setShowAddMed(true)}
                      style={[styles.addMedBtn, { backgroundColor: colors.brand }]}
                    >
                      <Plus size={14} color="#fff" />
                      <Text style={styles.addMedBtnText}>추가</Text>
                    </SpringPressable>
                  ) : (
                    <View style={[styles.lockPill, { backgroundColor: colors.surface2 }]}>
                      <Lock size={11} color={colors.textMuted} />
                      <Text style={[styles.lockText, { color: colors.textMuted }]}>조회 전용</Text>
                    </View>
                  )}
                </View>

                {medications.length === 0 ? (
                  <Text style={[styles.emptyMed, { color: colors.textMuted }]}>
                    등록된 정기 투약 일정이 없습니다.
                  </Text>
                ) : (
                  <View style={{ gap: 10, marginTop: 12 }}>
                    {medications.map((item) => {
                      const diff = getDaysUntil(item.nextDate);
                      const isUrgent = diff <= 3;
                      const badgeColor = diff < 0 ? '#f43f5e' : diff === 0 ? '#f59e0b' : diff <= 3 ? '#fb923c' : '#14b8a6';
                      const ddayLabel =
                        diff < 0 ? `${Math.abs(diff)}일 지남` : diff === 0 ? '오늘 투약' : `D-${diff}`;

                      return (
                        <View
                          key={item.id}
                          style={[
                            styles.medItem,
                            {
                              backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#f8f9fd',
                              borderColor: isUrgent ? `${badgeColor}66` : colors.border,
                            },
                          ]}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                              {isUrgent && <PulseDot color={badgeColor} size={8} />}
                              <Text style={[styles.medItemName, { color: colors.text }]} numberOfLines={1}>
                                {item.name}
                              </Text>
                              <View style={[styles.cycleTag, { backgroundColor: item.cycle === 'YEARLY' ? '#a855f722' : '#3b82f622' }]}>
                                <Text style={{ fontSize: 10, fontWeight: '800', color: item.cycle === 'YEARLY' ? '#c084fc' : '#60a5fa' }}>
                                  {item.cycle === 'YEARLY' ? '연간' : '월간'}
                                </Text>
                              </View>
                            </View>
                            <View style={[styles.ddayBadge, { backgroundColor: `${badgeColor}24` }]}>
                              <Text style={{ fontSize: 11, fontWeight: '800', color: badgeColor }}>{ddayLabel}</Text>
                            </View>
                          </View>

                          <View style={styles.medItemBottom}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                              <Calendar size={13} color={colors.textMuted} />
                              <Text style={{ fontSize: 12, color: colors.textMuted, fontWeight: '600' }}>
                                {item.nextDate}
                                {item.dosageNote ? ` · ${item.dosageNote}` : ''}
                              </Text>
                            </View>
                            {canManageMeds && (
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <SpringPressable
                                  onPress={() => handleMarkDone(item)}
                                  style={styles.doneMedBtn}
                                >
                                  <CheckCircle2 size={13} color="#22c55e" />
                                  <Text style={styles.doneMedText}>투약 완료</Text>
                                </SpringPressable>
                                <SpringPressable onPress={() => handleDeleteMed(item)}>
                                  <Trash2 size={15} color={colors.red} />
                                </SpringPressable>
                              </View>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </FadeSlideIn>

            {/* Shelter Dogs List (No Cages — Clean Direct Shelter View) */}
            <View style={styles.dogsHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                {selectedShelter?.name || '보호소'} 강아지 ({shelterDogs.length}마리)
              </Text>
              <TextInput
                value={dogSearch}
                onChangeText={setDogSearch}
                placeholder="보호소 내 강아지 이름 검색..."
                placeholderTextColor={colors.textMuted}
                style={[styles.mInput, { marginTop: 8, marginBottom: 4, color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
              />
            </View>

            <View style={{ gap: 10 }}>
              {shelterDogs
                .filter((d) => !dogSearch.trim() || d.name.toLowerCase().includes(dogSearch.trim().toLowerCase()))
                .map((dog, idx) => {
                const photo = resolveMediaUrl(dog.photo || dog.photoUrl);
                return (
                  <FadeSlideIn key={dog.id} index={Math.min(idx + 1, 8)}>
                    <SpringPressable
                      onPress={() => navigation.navigate('Dogs', { screen: 'DogDetail', params: { dogId: dog.id }, initial: false })}
                      style={[styles.dogRow, { backgroundColor: colors.surface, borderColor: colors.border }]}
                    >
                      {photo ? (
                        <Image source={{ uri: photo }} style={styles.dogAvatar} />
                      ) : (
                        <View style={[styles.dogAvatar, { backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }]}>
                          <PawPrint size={20} color={colors.textMuted} />
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.dogName, { color: colors.text }]}>{dog.name}</Text>
                        <Text style={[styles.dogMeta, { color: colors.textMuted }]}>
                          {[dog.breed, dog.gender === 'MALE' ? '수컷' : '암컷', dog.age ? `${dog.age}살` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      </View>
                      <ChevronRight size={18} color={colors.textMuted} />
                    </SpringPressable>
                  </FadeSlideIn>
                );
              })}
              {shelterDogs.length === 0 && (
                <Text style={{ textAlign: 'center', color: colors.textMuted, paddingVertical: 24, fontSize: 13 }}>
                  등록된 강아지가 없습니다.
                </Text>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Admin Add Medication Modal */}
      <Modal visible={showAddMed} transparent animationType="fade" onRequestClose={() => setShowAddMed(false)}>
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior="padding">
          <View style={[styles.modalBox, { backgroundColor: colors.surface, borderColor: colors.border, maxHeight: '85%' }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>정기 투약 일정 추가</Text>
              <SpringPressable onPress={() => setShowAddMed(false)}>
                <X size={20} color={colors.textMuted} />
              </SpringPressable>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <Text style={[styles.mLabel, { color: colors.textMuted }]}>약품명 *</Text>
            <TextInput
              value={medName}
              onChangeText={setMedName}
              placeholder="예: 하트가드 (심장사상충)"
              placeholderTextColor={colors.textMuted}
              style={[styles.mInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]}
            />

            <Text style={[styles.mLabel, { color: colors.textMuted }]}>주기</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              {(['MONTHLY', 'YEARLY'] as const).map((c) => (
                <SpringPressable
                  key={c}
                  onPress={() => setMedCycle(c)}
                  style={[
                    styles.cycleChoice,
                    {
                      backgroundColor: medCycle === c ? colors.brand : colors.surface2,
                      borderColor: medCycle === c ? colors.brand : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: medCycle === c ? '#fff' : colors.text, fontWeight: '700', fontSize: 13 }}>
                    {c === 'MONTHLY' ? '매월 (월간)' : '매년 (연간)'}
                  </Text>
                </SpringPressable>
              ))}
            </View>

            <Text style={[styles.mLabel, { color: colors.textMuted }]}>다음 투약 날짜 (YYYY-MM-DD) *</Text>
            <TextInput
              value={medDate}
              onChangeText={setMedDate}
              placeholder="2026-12-20"
              placeholderTextColor={colors.textMuted}
              style={[styles.mInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]}
            />

            <Text style={[styles.mLabel, { color: colors.textMuted }]}>용량 / 메모 (선택)</Text>
            <TextInput
              value={medNote}
              onChangeText={setMedNote}
              placeholder="예: 전 개체 1정씩 급여"
              placeholderTextColor={colors.textMuted}
              style={[styles.mInput, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface2 }]}
            />

            <SpringPressable
              onPress={handleAddMedication}
              disabled={savingMed}
              style={[styles.saveMedBtn, { backgroundColor: colors.brand }]}
            >
              <Text style={styles.saveMedBtnText}>{savingMed ? '저장 중...' : '일정 저장'}</Text>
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
  headerTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#fff',
  },
  headerSub: {
    fontSize: 12,
    color: 'rgba(199,210,254,0.82)',
    marginTop: 2,
  },
  countBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  countBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  shelterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
  },
  shelterPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  medCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
  },
  medHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  medIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  medSub: {
    fontSize: 11,
    marginTop: 1,
  },
  addMedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 12,
  },
  addMedBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  lockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
  },
  lockText: {
    fontSize: 11,
    fontWeight: '600',
  },
  emptyMed: {
    textAlign: 'center',
    paddingVertical: 16,
    fontSize: 13,
  },
  medItem: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  medItemName: {
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 1,
  },
  cycleTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  ddayBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  medItemBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  doneMedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(34,197,94,0.16)',
  },
  doneMedText: {
    color: '#22c55e',
    fontSize: 11,
    fontWeight: '800',
  },
  dogsHeader: {
    marginTop: 20,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  dogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  dogAvatar: {
    width: 52,
    height: 52,
    borderRadius: 15,
  },
  dogName: {
    fontSize: 15,
    fontWeight: '800',
  },
  dogMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: {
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
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  mLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  mInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 14,
    marginBottom: 12,
  },
  cycleChoice: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  saveMedBtn: {
    marginTop: 6,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveMedBtnText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
  },
});
