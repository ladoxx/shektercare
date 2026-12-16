import { appAlert } from '../../components/ui/AppDialogModal';
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useNavigation } from '@react-navigation/native';
import { colors } from '../../constants/colors';

export default function QRScanScreen() {
  const navigation = useNavigation<any>();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);

  useEffect(() => {
    if (!permission?.granted) requestPermission();
  }, []);

  const handleBarCodeScanned = ({ data }: { data: string }) => {
    if (scanned) return;
    setScanned(true);

    let dogId: string | null = null;

    // Format 1: URL — http://host/shelter/dogs?dog=xxx
    try {
      const url = new URL(data);
      const param = url.searchParams.get('dog');
      if (param) dogId = param;
    } catch {}

    // Format 2: JSON — {"dogId":"xxx"} (legacy)
    if (!dogId) {
      try {
        const parsed = JSON.parse(data);
        if (parsed.dogId) dogId = parsed.dogId;
      } catch {}
    }

    if (dogId) {
      navigation.replace('DogDetail', { dogId });
    } else {
      appAlert('인식 실패', '올바른 강아지 QR 코드가 아닙니다.', [
        { text: '다시 시도', onPress: () => setScanned(false) },
        { text: '돌아가기', onPress: () => navigation.goBack() },
      ]);
    }
  };

  if (!permission) return <View style={styles.container} />;

  if (!permission.granted) {
    return (
      <View style={styles.container}>
        <Text style={styles.msg}>카메라 권한이 필요합니다</Text>
        <TouchableOpacity style={styles.btn} onPress={requestPermission}>
          <Text style={styles.btnText}>권한 허용</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={[styles.btnText, { color: colors.textMuted, marginTop: 12 }]}>돌아가기</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFillObject}
        onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
      />
      {/* 스캔 오버레이 */}
      <View style={styles.overlay}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>← 돌아가기</Text>
        </TouchableOpacity>
        <View style={styles.frame} />
        <Text style={styles.hint}>강아지 QR 코드를 프레임 안에 맞추세요</Text>
        {scanned && (
          <TouchableOpacity style={styles.rescanBtn} onPress={() => setScanned(false)}>
            <Text style={styles.btnText}>다시 스캔</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  msg: { color: colors.text, fontSize: 15, marginBottom: 20 },
  btn: { backgroundColor: colors.tealDark, padding: 14, borderRadius: 12 },
  btnText: { color: 'white', fontWeight: '700', fontSize: 13 },
  overlay: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  backBtn: {
    position: 'absolute',
    top: 60,
    left: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 10,
    borderRadius: 10,
  },
  backText: { color: 'white', fontWeight: '700' },
  frame: {
    width: 220,
    height: 220,
    borderWidth: 2,
    borderColor: colors.tealLight,
    borderRadius: 16,
    backgroundColor: 'transparent',
  },
  hint: {
    color: 'white',
    fontSize: 13,
    fontWeight: '600',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  rescanBtn: {
    backgroundColor: colors.tealDark,
    padding: 14,
    borderRadius: 12,
  },
});
