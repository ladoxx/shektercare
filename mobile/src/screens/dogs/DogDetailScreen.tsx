import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, Image, Modal, Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { dogsApi } from '../../api/dogs';
import { colors } from '../../constants/colors';
import { DogStatusBadge } from '../../components/ui/Badge';
import { useAuth } from '../../contexts/AuthContext';
import { Dog } from '../../types';

export default function DogDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { permissions } = useAuth();
  const { dogId } = route.params;

  const [dog, setDog] = useState<Dog | null>(null);
  const [loading, setLoading] = useState(true);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoModalVisible, setPhotoModalVisible] = useState(false);

  const load = async () => {
    try {
      const data = await dogsApi.getById(dogId);
      setDog(data);
    } catch { Alert.alert('오류', '강아지 정보를 불러올 수 없습니다.'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [dogId]);

  const handlePhotoOption = (source: 'camera' | 'gallery') => {
    setPhotoModalVisible(false);
    setTimeout(() => pickPhoto(source), 300);
  };

  const pickPhoto = async (source: 'camera' | 'gallery') => {
    const result = source === 'camera'
      ? await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.9 })
      : await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.9 });

    if (result.canceled) return;

    // 800px'e küçült + JPEG compress
    const manipulated = await ImageManipulator.manipulateAsync(
      result.assets[0].uri,
      [{ resize: { width: 800 } }],
      { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
    );

    setPhotoLoading(true);
    try {
      const updated = await dogsApi.uploadPhoto(dogId, manipulated.uri);
      setDog(updated);
    } catch {
      Alert.alert('오류', '사진 업로드에 실패했습니다.');
    } finally {
      setPhotoLoading(false);
    }
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color={colors.tealLight} size="large" /></View>;
  }

  if (!dog) return null;

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.detailHead}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>← 강아지 목록</Text>
        </TouchableOpacity>
        <View style={styles.hero}>
          {/* 사진 영역 */}
          <TouchableOpacity
            style={styles.bigIcon}
            onPress={() => permissions?.dog_edit && setPhotoModalVisible(true)}
            disabled={!permissions?.dog_edit}
          >
            {photoLoading
              ? <ActivityIndicator color={colors.tealLight} />
              : dog.photoUrl
                ? <Image source={{ uri: dog.photoUrl }} style={styles.dogPhoto} />
                : <Text style={{ fontSize: 36 }}>🐶</Text>
            }
            {permissions?.dog_edit && !photoLoading && (
              <View style={styles.cameraOverlay}>
                <Text style={{ fontSize: 14 }}>📷</Text>
              </View>
            )}
          </TouchableOpacity>

          <View style={styles.heroInfo}>
            <Text style={styles.dogName}>{dog.name}</Text>
            <Text style={styles.dogSub}>
              {dog.shelter?.name}{dog.cage ? ` · ${dog.cage.number}번` : ''}
            </Text>
            <View style={styles.badges}>
              <DogStatusBadge status={dog.status} />
              {dog.fosterEligible && (
                <View style={{ backgroundColor: 'rgba(168,85,247,0.15)', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 20 }}>
                  <Text style={{ fontSize: 9, color: '#a855f7', fontWeight: '700' }}>임시보호 가능</Text>
                </View>
              )}
            </View>
          </View>
        </View>
      </View>

      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* 기본 정보 */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>📋 기본 정보</Text>
          <InfoRow label="품종" value={dog.breed || '-'} />
          <InfoRow label="성별" value={dog.gender === 'MALE' ? '수컷' : '암컷'} />
          <InfoRow label="나이" value={dog.age ? `${dog.age}살` : '-'} />
          <InfoRow label="체중" value={dog.weight ? `${dog.weight} kg` : '-'} />
          <InfoRow label="중성화" value={dog.neutered ? '완료' : '미완료'} />
          <InfoRow label="등록일" value={dog.arrivalDate ? new Date(dog.arrivalDate).toLocaleDateString('ko-KR') : '-'} />
        </View>

        {/* 건강 정보 */}
        {(dog.healthStatus || dog.vaccineStatus) && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>🏥 건강 정보</Text>
            {dog.healthStatus && <InfoRow label="건강 상태" value={dog.healthStatus} />}
            {dog.vaccineStatus && <InfoRow label="백신 상태" value={dog.vaccineStatus} />}
          </View>
        )}

        {/* 액션 버튼들 */}
        {permissions?.hospital_admit && dog.status === 'IN_SHELTER' && (
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.amber + '20', borderColor: colors.amber + '40' }]}
            onPress={() => Alert.alert('병원 입원', '입원 처리하시겠습니까?', [
              { text: '취소', style: 'cancel' },
              { text: '확인', onPress: async () => {
                await dogsApi.sendToHospital(dogId, {});
                load();
              }},
            ])}
          >
            <Text style={{ fontSize: 16 }}>🏥</Text>
            <Text style={[styles.actionText, { color: colors.amber }]}>병원 입원</Text>
          </TouchableOpacity>
        )}

        {permissions?.cage_transfer && (
          <View style={[styles.actionBtn, { backgroundColor: colors.teal + '20', borderColor: colors.teal + '40' }]}>
            <Text style={{ fontSize: 16 }}>🏠</Text>
            <Text style={[styles.actionText, { color: colors.tealLight }]}>케이지 이동</Text>
          </View>
        )}
      </ScrollView>

      {/* 사진 선택 모달 */}
      <Modal
        visible={photoModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPhotoModalVisible(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setPhotoModalVisible(false)}>
          <View style={styles.bottomSheet}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>사진 변경</Text>
            <TouchableOpacity style={styles.sheetOption} onPress={() => handlePhotoOption('camera')}>
              <Text style={styles.sheetOptionIcon}>📷</Text>
              <Text style={styles.sheetOptionText}>카메라로 찍기</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.sheetOption} onPress={() => handlePhotoOption('gallery')}>
              <Text style={styles.sheetOptionIcon}>🖼️</Text>
              <Text style={styles.sheetOptionText}>갤러리에서 선택</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.sheetOption, { marginTop: 4 }]} onPress={() => setPhotoModalVisible(false)}>
              <Text style={[styles.sheetOptionText, { color: colors.textMuted }]}>취소</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoKey}>{label}</Text>
      <Text style={styles.infoVal}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  detailHead: {
    backgroundColor: colors.tealDark,
    padding: 14,
    gap: 10,
  },
  back: { fontSize: 11, color: 'rgba(255,255,255,0.6)', fontWeight: '700' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4 },
  bigIcon: {
    width: 68,
    height: 68,
    backgroundColor: 'rgba(0,0,0,0.25)',
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
  },
  dogPhoto: { width: 68, height: 68 },
  cameraOverlay: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 8,
    padding: 3,
  },
  heroInfo: { flex: 1 },
  dogName: { fontSize: 20, fontWeight: '900', color: 'white' },
  dogSub: { fontSize: 11, color: 'rgba(255,255,255,0.55)', marginTop: 2 },
  badges: { flexDirection: 'row', gap: 5, marginTop: 6, flexWrap: 'wrap' },
  scroll: { flex: 1, padding: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTitle: { fontSize: 10, fontWeight: '700', color: colors.tealLight, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 10 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  infoKey: { fontSize: 11, color: colors.textMuted, fontWeight: '500' },
  infoVal: { fontSize: 11, color: colors.text, fontWeight: '700' },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 13,
    borderWidth: 1,
    marginBottom: 8,
  },
  actionText: { fontSize: 13, fontWeight: '700' },
  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  bottomSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 36,
    gap: 4,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    backgroundColor: colors.surface2,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 15, fontWeight: '900', color: colors.text, marginBottom: 8 },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: colors.surface2,
    borderRadius: 12,
    marginBottom: 6,
  },
  sheetOptionIcon: { fontSize: 20 },
  sheetOptionText: { fontSize: 14, fontWeight: '700', color: colors.text },
});
