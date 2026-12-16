import { appAlert } from '../../components/ui/AppDialogModal';
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  StyleSheet,
  Alert,
  Image,
  Switch,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Camera } from 'lucide-react-native';
import { dogsApi } from '../../api/dogs';
import { sheltersApi } from '../../api/shelters';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { Shelter } from '../../types';
import { SpringPressable, hapticTap } from '../../components/ui/AnimatedPrimitives';
import { pickImageWithChoice } from '../../utils/pickImage';

export default function DogAddScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { colors } = useTheme();

  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [shelterId, setShelterId] = useState('');
  const [name, setName] = useState('');
  const [breed, setBreed] = useState('');
  const [gender, setGender] = useState<'MALE' | 'FEMALE'>('MALE');
  const [age, setAge] = useState('');
  const [weight, setWeight] = useState('');
  const [neutered, setNeutered] = useState(false);
  const [notes, setNotes] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    sheltersApi.getAll().then((list: Shelter[]) => {
      if (Array.isArray(list) && list.length > 0) {
        setShelters(list);
        setShelterId(list[0].id);
      } else if (user?.shelter) {
        setShelters([user.shelter as Shelter]);
        setShelterId(user.shelter.id);
      }
    }).catch(() => {
      if (user?.shelter) {
        setShelters([user.shelter as Shelter]);
        setShelterId(user.shelter.id);
      }
    });
  }, []);

  const handlePickPhoto = () => {
    pickImageWithChoice((uri) => {
      setPhotoUri(uri);
      hapticTap('light');
    });
  };

  const handleSave = async () => {
    if (!name.trim()) {
      hapticTap('warning');
      appAlert('입력 오류', '강아지 이름을 입력해 주세요.');
      return;
    }
    if (!shelterId) {
      hapticTap('warning');
      appAlert('입력 오류', '보호소를 선택해 주세요.');
      return;
    }

    setSaving(true);
    try {
      const created = await dogsApi.create({
        name: name.trim(),
        breed: breed.trim() || undefined,
        gender,
        age: age ? Number(age) : undefined,
        weight: weight ? Number(weight) : undefined,
        neutered,
        notes: notes.trim() || undefined,
        shelterId,
        status: 'IN_SHELTER',
      });

      if (photoUri && created?.id) {
        try {
          await dogsApi.uploadPhoto(created.id, photoUri);
        } catch {}
      }

      hapticTap('success');
      appAlert('등록 완료', `"${name.trim()}" 강아지가 등록되었습니다.`);
      navigation.goBack();
    } catch (e: any) {
      hapticTap('warning');
      appAlert('등록 실패', e?.response?.data?.error || '등록 중 오류가 발생했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <LinearGradient
        colors={['#15184c', '#2d3082']}
        style={[styles.header, { paddingTop: Math.max(insets.top + 12, 44) }]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <SpringPressable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <ArrowLeft size={20} color="#fff" />
          </SpringPressable>
          <View>
            <Text style={styles.title}>새 강아지 등록</Text>
            <Text style={styles.sub}>보호소 및 기본 정보를 입력하세요</Text>
          </View>
        </View>
      </LinearGradient>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={Platform.OS === 'android' ? 16 : 0}>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 160, gap: 14 }} keyboardShouldPersistTaps="handled">
        <SpringPressable
          onPress={handlePickPhoto}
          style={[styles.photoPicker, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={{ width: '100%', height: '100%', borderRadius: 20 }} />
          ) : (
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Camera size={28} color={colors.brandLight} />
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textMuted }}>
                사진 선택 (선택사항)
              </Text>
            </View>
          )}
        </SpringPressable>

        <View>
          <Text style={[styles.label, { color: colors.textMuted }]}>보호소 선택 *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {shelters.map((s) => (
              <SpringPressable
                key={s.id}
                onPress={() => setShelterId(s.id)}
                style={[
                  styles.pill,
                  {
                    backgroundColor: shelterId === s.id ? colors.brand : colors.surface,
                    borderColor: shelterId === s.id ? colors.brand : colors.border,
                  },
                ]}
              >
                <Text style={{ color: shelterId === s.id ? '#fff' : colors.text, fontWeight: '700', fontSize: 13 }}>
                  {s.name}
                </Text>
              </SpringPressable>
            ))}
          </ScrollView>
        </View>

        <View>
          <Text style={[styles.label, { color: colors.textMuted }]}>이름 *</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="예: 보리"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          />
        </View>

        <View>
          <Text style={[styles.label, { color: colors.textMuted }]}>품종</Text>
          <TextInput
            value={breed}
            onChangeText={setBreed}
            placeholder="예: 진도 믹스"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          />
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {(['MALE', 'FEMALE'] as const).map((g) => (
            <SpringPressable
              key={g}
              onPress={() => setGender(g)}
              style={[
                styles.genderBtn,
                {
                  backgroundColor: gender === g ? colors.brand : colors.surface,
                  borderColor: gender === g ? colors.brand : colors.border,
                },
              ]}
            >
              <Text style={{ color: gender === g ? '#fff' : colors.text, fontWeight: '800' }}>
                {g === 'MALE' ? '수컷' : '암컷'}
              </Text>
            </SpringPressable>
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.textMuted }]}>나이 (살)</Text>
            <TextInput
              value={age}
              onChangeText={setAge}
              keyboardType="numeric"
              placeholder="2"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.label, { color: colors.textMuted }]}>체중 (kg)</Text>
            <TextInput
              value={weight}
              onChangeText={setWeight}
              keyboardType="decimal-pad"
              placeholder="12.5"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
            />
          </View>
        </View>

        <View style={[styles.switchRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>중성화 완료</Text>
          <Switch value={neutered} onValueChange={setNeutered} trackColor={{ false: colors.surface2, true: '#14b8a6' }} thumbColor="#fff" />
        </View>

        <View>
          <Text style={[styles.label, { color: colors.textMuted }]}>특이사항 / 메모</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={3}
            placeholder="성격, 건강 상태 등 메모..."
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { height: 92, paddingTop: 12, textAlignVertical: 'top', color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
          />
        </View>

        <SpringPressable onPress={handleSave} disabled={saving} haptic="medium">
          <LinearGradient colors={['#4f56e8', '#14b8a6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.submitBtn}>
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800' }}>
              {saving ? '등록 중...' : '강아지 등록하기'}
            </Text>
          </LinearGradient>
        </SpringPressable>
      </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingHorizontal: 18,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 20, fontWeight: '800', color: '#fff' },
  sub: { fontSize: 12, color: 'rgba(199,210,254,0.8)', marginTop: 2 },
  photoPicker: {
    height: 150,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 14,
  },
  genderBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  submitBtn: {
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
