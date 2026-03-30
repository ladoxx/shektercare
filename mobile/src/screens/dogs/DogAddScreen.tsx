import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, Alert, ActivityIndicator, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { dogsApi } from '../../api/dogs';
import { sheltersApi } from '../../api/shelters';
import { colors } from '../../constants/colors';
import { Shelter } from '../../types';

export default function DogAddScreen() {
  const navigation = useNavigation<any>();
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [loading, setLoading] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    breed: '',
    gender: 'MALE' as 'MALE' | 'FEMALE',
    age: '',
    weight: '',
    shelterId: '',
  });

  useEffect(() => {
    sheltersApi.getAll().then(data => {
      setShelters(data);
      if (data.length > 0) setForm(f => ({ ...f, shelterId: data[0].id }));
    });
  }, []);

  const pickPhoto = async (source: 'camera' | 'gallery') => {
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
    if (!form.name || !form.shelterId) {
      Alert.alert('오류', '이름과 보호소는 필수입니다.');
      return;
    }
    setLoading(true);
    try {
      const created = await dogsApi.create({
        ...form,
        age: form.age ? parseInt(form.age) : undefined,
        weight: form.weight ? parseFloat(form.weight) : undefined,
      });
      if (photoUri) {
        await dogsApi.uploadPhoto(created.id, photoUri);
      }
      navigation.goBack();
    } catch (e: any) {
      Alert.alert('오류', e.response?.data?.error || '등록에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.cancel}>취소</Text>
        </TouchableOpacity>
        <Text style={styles.title}>강아지 등록</Text>
        <TouchableOpacity onPress={handleSubmit} disabled={loading}>
          {loading
            ? <ActivityIndicator color={colors.tealLight} size="small" />
            : <Text style={styles.save}>저장</Text>
          }
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* 사진 */}
        <View style={styles.photoSection}>
          <TouchableOpacity
            style={styles.photoBox}
            onPress={() => Alert.alert('사진 추가', '', [
              { text: '카메라로 찍기', onPress: () => pickPhoto('camera') },
              { text: '갤러리에서 선택', onPress: () => pickPhoto('gallery') },
              { text: '취소', style: 'cancel' },
            ])}
          >
            {photoUri
              ? <Image source={{ uri: photoUri }} style={styles.photoPreview} />
              : <>
                  <Text style={{ fontSize: 32 }}>📷</Text>
                  <Text style={styles.photoHint}>사진 추가 (선택)</Text>
                </>
            }
          </TouchableOpacity>
        </View>

        {/* 이름 */}
        <Field label="이름 *" value={form.name} onChangeText={(v: string) => setForm(f => ({ ...f, name: v }))} placeholder="강아지 이름" />
        <Field label="품종" value={form.breed} onChangeText={(v: string) => setForm(f => ({ ...f, breed: v }))} placeholder="골든 리트리버" />
        <Field label="나이 (살)" value={form.age} onChangeText={(v: string) => setForm(f => ({ ...f, age: v }))} placeholder="2" keyboardType="numeric" />
        <Field label="체중 (kg)" value={form.weight} onChangeText={(v: string) => setForm(f => ({ ...f, weight: v }))} placeholder="24.5" keyboardType="decimal-pad" />

        {/* 성별 */}
        <View style={styles.fieldBox}>
          <Text style={styles.fieldLabel}>성별</Text>
          <View style={styles.genderRow}>
            {(['MALE', 'FEMALE'] as const).map(g => (
              <TouchableOpacity
                key={g}
                style={[styles.genderBtn, form.gender === g && styles.genderActive]}
                onPress={() => setForm(f => ({ ...f, gender: g }))}
              >
                <Text style={[styles.genderText, form.gender === g && styles.genderActiveText]}>
                  {g === 'MALE' ? '수컷' : '암컷'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* 보호소 */}
        <View style={styles.fieldBox}>
          <Text style={styles.fieldLabel}>보호소 *</Text>
          <View style={styles.shelterList}>
            {shelters.map(s => (
              <TouchableOpacity
                key={s.id}
                style={[styles.shelterBtn, form.shelterId === s.id && styles.shelterActive]}
                onPress={() => setForm(f => ({ ...f, shelterId: s.id }))}
              >
                <Text style={[styles.shelterText, form.shelterId === s.id && styles.shelterActiveText]}>
                  {s.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ label, value, onChangeText, placeholder, keyboardType }: any) {
  return (
    <View style={styles.fieldBox}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.fieldInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={keyboardType}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  cancel: { color: colors.textMuted, fontSize: 14, fontWeight: '600' },
  title: { fontSize: 15, fontWeight: '900', color: colors.text },
  save: { color: colors.tealLight, fontSize: 14, fontWeight: '900' },
  scroll: { flex: 1, padding: 14 },
  photoSection: { alignItems: 'center', marginBottom: 16 },
  photoBox: {
    width: 100,
    height: 100,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.surface2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoPreview: { width: 100, height: 100 },
  photoHint: { fontSize: 10, color: colors.textMuted, marginTop: 6 },
  fieldBox: { marginBottom: 12 },
  fieldLabel: { fontSize: 11, color: colors.textMuted, fontWeight: '700', marginBottom: 6 },
  fieldInput: {
    backgroundColor: colors.surface,
    borderRadius: 11,
    padding: 11,
    fontSize: 13,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  genderRow: { flexDirection: 'row', gap: 8 },
  genderBtn: {
    flex: 1,
    padding: 11,
    backgroundColor: colors.surface,
    borderRadius: 11,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  genderActive: { backgroundColor: colors.teal + '25', borderColor: colors.teal },
  genderText: { color: colors.textMuted, fontWeight: '700', fontSize: 13 },
  genderActiveText: { color: colors.tealLight },
  shelterList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  shelterBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: colors.surface,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  shelterActive: { backgroundColor: colors.teal + '25', borderColor: colors.teal },
  shelterText: { color: colors.textMuted, fontWeight: '700', fontSize: 12 },
  shelterActiveText: { color: colors.tealLight },
});
