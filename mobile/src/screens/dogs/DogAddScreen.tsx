import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, Alert, ActivityIndicator, Image, FlatList,
  Modal, Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { dogsApi } from '../../api/dogs';
import { sheltersApi, sectionsApi, cagesApi } from '../../api/shelters';
import { useColors } from '../../contexts/ThemeContext';

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.bg },
    header: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      padding: 16, backgroundColor: c.surface,
      borderBottomWidth: 1, borderBottomColor: c.border,
    },
    cancelText: { fontSize: 15, color: c.textMuted, fontWeight: '600' },
    title: { fontSize: 17, fontWeight: '900', color: c.text },
    saveText: { fontSize: 15, color: c.tealLight, fontWeight: '900' },
    scroll: { flex: 1, paddingHorizontal: 16 },
    sectionTitle: {
      fontSize: 12, fontWeight: '700', color: c.tealLight,
      letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 10, marginTop: 8,
    },
    photoSection: { alignItems: 'center', paddingVertical: 20 },
    photoBox: {
      width: 110, height: 110, borderRadius: 20,
      backgroundColor: c.surface, borderWidth: 2, borderColor: c.surface2,
      borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    },
    photoPreview: { width: 110, height: 110 },
    photoHint: { fontSize: 11, color: c.textMuted, marginTop: 6 },
    fieldBox: { marginBottom: 12 },
    fieldLabel: { fontSize: 13, color: c.textMuted, fontWeight: '700', marginBottom: 6 },
    fieldInput: {
      backgroundColor: c.surface, borderRadius: 12,
      padding: 14, fontSize: 15, color: c.text,
      borderWidth: 1, borderColor: c.surface2,
    },
    selectBtn: {
      backgroundColor: c.surface, borderRadius: 12,
      padding: 14, borderWidth: 1, borderColor: c.surface2,
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    },
    selectBtnDisabled: { opacity: 0.4 },
    selectText: { fontSize: 15, color: c.text, fontWeight: '600' },
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
    sheet: {
      backgroundColor: c.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
      padding: 20, paddingBottom: 36, gap: 10,
    },
    sheetHandle: { width: 36, height: 4, backgroundColor: c.surface2, borderRadius: 2, alignSelf: 'center', marginBottom: 8 },
    sheetTitle: { fontSize: 18, fontWeight: '900', color: c.text, marginBottom: 6 },
    sheetOption: { backgroundColor: c.surface2, borderRadius: 12, padding: 16, marginBottom: 6 },
    sheetOptionText: { fontSize: 15, fontWeight: '700', color: c.text },
    optionRow: { padding: 14, borderBottomWidth: 1, borderBottomColor: c.border, flexDirection: 'row', justifyContent: 'space-between' },
    optionActive: { backgroundColor: c.teal + '15' },
    optionText: { fontSize: 15, color: c.text },
    optionTextActive: { color: c.tealLight, fontWeight: '700' },
    genderRow: { flexDirection: 'row', gap: 10 },
    genderBtn: {
      flex: 1, padding: 14, backgroundColor: c.surface, borderRadius: 12,
      alignItems: 'center', borderWidth: 1, borderColor: c.surface2,
    },
    genderActive: { backgroundColor: c.teal + '25', borderColor: c.teal },
    genderText: { color: c.textMuted, fontWeight: '700', fontSize: 15 },
    genderActiveText: { color: c.tealLight },
    checkRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
    checkBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: c.surface, borderRadius: 12, borderWidth: 1, borderColor: c.surface2 },
    checkMark: { fontSize: 22, color: c.tealLight },
    checkLabel: { fontSize: 14, color: c.text, fontWeight: '600' },
    warnText: { fontSize: 13, color: c.amber, marginBottom: 12 },
  });
}

function FieldInput({ label, value, onChangeText, placeholder, multiline, keyboardType, required }: any) {
  const c = useColors();
  const S = createStyles(c);
  return (
    <View style={S.fieldBox}>
      <Text style={S.fieldLabel}>{label}{required ? ' *' : ''}</Text>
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

function SelectPicker({ label, value, options, onSelect, disabled, required }: any) {
  const c = useColors();
  const S = createStyles(c);
  const [open, setOpen] = useState(false);
  const selected = options.find((o: any) => o.id === value);
  return (
    <View style={S.fieldBox}>
      <Text style={S.fieldLabel}>{label}{required ? ' *' : ''}</Text>
      <TouchableOpacity
        style={[S.selectBtn, disabled && S.selectBtnDisabled]}
        onPress={() => !disabled && setOpen(true)}
      >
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
              keyExtractor={(o: any) => o.id}
              renderItem={({ item }: any) => (
                <TouchableOpacity
                  style={[S.optionRow, item.id === value && S.optionActive]}
                  onPress={() => { onSelect(item.id); setOpen(false); }}
                >
                  <Text style={[S.optionText, item.id === value && S.optionTextActive]}>{item.label}</Text>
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

export default function DogAddScreen() {
  const navigation = useNavigation<any>();
  const c = useColors();
  const S = useMemo(() => createStyles(c), [c]);
  const [loading, setLoading] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoModal, setPhotoModal] = useState(false);

  const [shelters, setShelters] = useState<any[]>([]);
  const [sections, setSections] = useState<any[]>([]);
  const [cages, setCages] = useState<any[]>([]);

  const today = new Date().toISOString().split('T')[0];

  const [form, setForm] = useState({
    name: '',
    registrationNumber: '',
    breed: '',
    gender: 'MALE' as 'MALE' | 'FEMALE',
    age: '',
    weight: '',
    color: '',
    arrivalDate: today,
    healthStatus: '',
    vaccineStatus: '',
    neutered: false,
    specialCare: false,
    shelterId: '',
    sectionId: '',
    cageId: '',
    character: '',
    notes: '',
  });

  const set = (key: string, val: any) => setForm(f => ({ ...f, [key]: val }));

  useEffect(() => {
    sheltersApi.getAll().then(data => {
      setShelters(data);
      if (data.length === 1) set('shelterId', data[0].id);
    });
  }, []);

  useEffect(() => {
    if (!form.shelterId) { setSections([]); set('sectionId', ''); setCages([]); set('cageId', ''); return; }
    sectionsApi.getByShelter(form.shelterId).then(data => {
      setSections(data);
      set('sectionId', '');
      setCages([]);
      set('cageId', '');
    });
  }, [form.shelterId]);

  useEffect(() => {
    if (!form.sectionId) { setCages([]); set('cageId', ''); return; }
    cagesApi.getBySection(form.sectionId).then(data => {
      const empty = data.filter((c: any) => c.status === 'EMPTY');
      setCages(empty);
      set('cageId', '');
    });
  }, [form.sectionId]);

  const pickPhoto = async (source: 'camera' | 'gallery') => {
    setPhotoModal(false);
    const result = source === 'camera'
      ? await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.9 })
      : await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.9 });
    if (!result.canceled) {
      const m = await ImageManipulator.manipulateAsync(
        result.assets[0].uri,
        [{ resize: { width: 800 } }],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
      );
      setPhotoUri(m.uri);
    }
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) { Alert.alert('오류', '이름을 입력하세요.'); return; }
    if (!form.shelterId) { Alert.alert('오류', '보호소를 선택하세요.'); return; }
    setLoading(true);
    try {
      const payload: any = {
        name: form.name.trim(),
        gender: form.gender,
        shelterId: form.shelterId,
        neutered: form.neutered,
        specialCare: form.specialCare,
        arrivalDate: form.arrivalDate || today,
      };
      if (form.registrationNumber) payload.registrationNumber = form.registrationNumber;
      if (form.breed) payload.breed = form.breed;
      if (form.age) payload.age = parseInt(form.age);
      if (form.weight) payload.weight = parseFloat(form.weight);
      if (form.color) payload.color = form.color;
      if (form.healthStatus) payload.healthStatus = form.healthStatus;
      if (form.vaccineStatus) payload.vaccineStatus = form.vaccineStatus;
      if (form.sectionId) payload.sectionId = form.sectionId;
      if (form.cageId) payload.cageId = form.cageId;
      if (form.character) payload.character = form.character;
      if (form.notes) payload.notes = form.notes;

      const created = await dogsApi.create(payload);
      if (photoUri) await dogsApi.uploadPhoto(created.id, photoUri);
      navigation.goBack();
    } catch (e: any) {
      Alert.alert('오류', e.response?.data?.error || '등록에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const shelterOptions = shelters.map(s => ({ id: s.id, label: s.name }));
  const sectionOptions = sections.map(s => ({ id: s.id, label: s.name }));
  const cageOptions = cages.map(c => ({ id: c.id, label: `${c.number}번 케이지` }));

  return (
    <SafeAreaView style={S.safe} edges={['top']}>
      {/* Header */}
      <View style={S.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={S.cancelText}>취소</Text>
        </TouchableOpacity>
        <Text style={S.title}>강아지 등록</Text>
        <TouchableOpacity onPress={handleSubmit} disabled={loading}>
          {loading
            ? <ActivityIndicator color={c.tealLight} size="small" />
            : <Text style={S.saveText}>저장</Text>
          }
        </TouchableOpacity>
      </View>

      <ScrollView style={S.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>

        {/* 사진 */}
        <View style={S.photoSection}>
          <TouchableOpacity style={S.photoBox} onPress={() => setPhotoModal(true)}>
            {photoUri
              ? <Image source={{ uri: photoUri }} style={S.photoPreview} />
              : <><Text style={{ fontSize: 36 }}>📷</Text><Text style={S.photoHint}>사진 추가 (선택)</Text></>
            }
          </TouchableOpacity>
        </View>

        {/* 기본 정보 */}
        <Text style={S.sectionTitle}>기본 정보</Text>
        <FieldInput required label="이름" value={form.name} onChangeText={(v: string) => set('name', v)} placeholder="강아지 이름" />
        <FieldInput label="등록번호" value={form.registrationNumber} onChangeText={(v: string) => set('registrationNumber', v)} placeholder="등록번호" />
        <FieldInput label="품종" value={form.breed} onChangeText={(v: string) => set('breed', v)} placeholder="골든 리트리버, 믹스 등" />
        <FieldInput label="색상" value={form.color} onChangeText={(v: string) => set('color', v)} placeholder="갈색, 흰색 등" />
        <FieldInput label="나이 (살)" value={form.age} onChangeText={(v: string) => set('age', v)} placeholder="2" keyboardType="numeric" />
        <FieldInput label="체중 (kg)" value={form.weight} onChangeText={(v: string) => set('weight', v)} placeholder="24.5" keyboardType="decimal-pad" />
        <FieldInput label="입소일" value={form.arrivalDate} onChangeText={(v: string) => set('arrivalDate', v)} placeholder="YYYY-MM-DD" />

        {/* 성별 */}
        <View style={S.fieldBox}>
          <Text style={S.fieldLabel}>성별</Text>
          <View style={S.genderRow}>
            {(['MALE', 'FEMALE'] as const).map(g => (
              <TouchableOpacity key={g} style={[S.genderBtn, form.gender === g && S.genderActive]}
                onPress={() => set('gender', g)}>
                <Text style={[S.genderText, form.gender === g && S.genderActiveText]}>{g === 'MALE' ? '수컷' : '암컷'}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* 건강 정보 */}
        <Text style={[S.sectionTitle, { marginTop: 16 }]}>건강 정보</Text>
        <FieldInput label="건강 상태" value={form.healthStatus} onChangeText={(v: string) => set('healthStatus', v)} placeholder="예: 건강, 치료 중" />
        <FieldInput label="백신 상태" value={form.vaccineStatus} onChangeText={(v: string) => set('vaccineStatus', v)} placeholder="예: 완료, 부분 접종" />
        <View style={S.checkRow}>
          <TouchableOpacity style={S.checkBox} onPress={() => set('neutered', !form.neutered)}>
            <Text style={S.checkMark}>{form.neutered ? '☑' : '☐'}</Text>
            <Text style={S.checkLabel}>중성화 완료</Text>
          </TouchableOpacity>
          <TouchableOpacity style={S.checkBox} onPress={() => set('specialCare', !form.specialCare)}>
            <Text style={S.checkMark}>{form.specialCare ? '☑' : '☐'}</Text>
            <Text style={S.checkLabel}>특별 관리 필요</Text>
          </TouchableOpacity>
        </View>

        {/* 보호소 / 구역 / 케이지 */}
        <Text style={[S.sectionTitle, { marginTop: 16 }]}>배치 정보</Text>
        <SelectPicker required label="보호소" value={form.shelterId} options={shelterOptions} onSelect={(v: string) => set('shelterId', v)} />
        <SelectPicker label="구역" value={form.sectionId} options={sectionOptions} onSelect={(v: string) => set('sectionId', v)} disabled={!form.shelterId || sections.length === 0} />
        {form.sectionId && cages.length === 0
          ? <Text style={S.warnText}>⚠️ 선택한 구역에 빈 케이지가 없습니다</Text>
          : <SelectPicker label="케이지 (빈 케이지만)" value={form.cageId} options={cageOptions} onSelect={(v: string) => set('cageId', v)} disabled={!form.sectionId || cages.length === 0} />
        }

        {/* 성격 / 비고 */}
        <Text style={[S.sectionTitle, { marginTop: 16 }]}>추가 정보</Text>
        <FieldInput label="성격" value={form.character} onChangeText={(v: string) => set('character', v)} placeholder="성격 설명을 입력하세요" multiline />
        <FieldInput label="비고" value={form.notes} onChangeText={(v: string) => set('notes', v)} placeholder="특이사항을 입력하세요" multiline />
      </ScrollView>

      {/* 사진 모달 */}
      <Modal visible={photoModal} transparent animationType="slide" onRequestClose={() => setPhotoModal(false)}>
        <Pressable style={S.overlay} onPress={() => setPhotoModal(false)}>
          <View style={S.sheet}>
            <View style={S.sheetHandle} />
            <Text style={S.sheetTitle}>사진 추가</Text>
            <TouchableOpacity style={S.sheetOption} onPress={() => pickPhoto('camera')}>
              <Text style={S.sheetOptionText}>📷  카메라로 찍기</Text>
            </TouchableOpacity>
            <TouchableOpacity style={S.sheetOption} onPress={() => pickPhoto('gallery')}>
              <Text style={S.sheetOptionText}>🖼️  갤러리에서 선택</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
