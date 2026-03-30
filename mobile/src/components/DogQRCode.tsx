import React, { useRef } from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet, Pressable, Share, Alert } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { colors } from '../constants/colors';

interface Props {
  dogId: string;
  dogName: string;
  visible: boolean;
  onClose: () => void;
}

export default function DogQRCode({ dogId, dogName, visible, onClose }: Props) {
  const svgRef = useRef<any>(null);

  // QR 내용: {"dogId":"xxx"}
  const qrValue = JSON.stringify({ dogId });

  const handleShare = async () => {
    try {
      if (svgRef.current) {
        svgRef.current.toDataURL((dataURL: string) => {
          Share.share({
            title: `${dogName} QR 코드`,
            message: `강아지 "${dogName}"의 QR 코드\nID: ${dogId}`,
          }).catch(() => {});
        });
      } else {
        await Share.share({
          title: `${dogName} QR 코드`,
          message: `강아지 "${dogName}"의 QR 코드\nID: ${dogId}`,
        });
      }
    } catch {
      Alert.alert('오류', '공유에 실패했습니다.');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.card} onPress={e => e.stopPropagation()}>
          {/* 핸들 */}
          <View style={styles.handle} />

          <Text style={styles.title}>{dogName}</Text>
          <Text style={styles.subtitle}>QR 코드를 스캔하면 강아지 정보로 이동합니다</Text>

          {/* QR 코드 */}
          <View style={styles.qrBox}>
            <QRCode
              value={qrValue}
              size={220}
              color="#0f172a"
              backgroundColor="white"
              getRef={ref => { svgRef.current = ref; }}
            />
          </View>

          <Text style={styles.dogId}>ID: {dogId}</Text>

          {/* 버튼 */}
          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.shareBtn} onPress={handleShare}>
              <Text style={styles.shareBtnText}>공유</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>닫기</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center', alignItems: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24, padding: 24,
    alignItems: 'center', gap: 12,
    width: '85%',
    borderWidth: 1, borderColor: colors.border,
  },
  handle: {
    width: 36, height: 4, borderRadius: 2,
    backgroundColor: colors.border, marginBottom: 4,
  },
  title: { fontSize: 20, fontWeight: '900', color: colors.text },
  subtitle: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  qrBox: {
    backgroundColor: 'white',
    borderRadius: 16, padding: 16,
    marginVertical: 8,
  },
  dogId: {
    fontSize: 11, color: colors.textMuted,
    fontFamily: 'monospace',
  },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 8, width: '100%' },
  shareBtn: {
    flex: 1, backgroundColor: colors.teal,
    paddingVertical: 12, borderRadius: 12, alignItems: 'center',
  },
  shareBtnText: { color: 'white', fontWeight: '800', fontSize: 15 },
  closeBtn: {
    flex: 1, backgroundColor: colors.surface2,
    paddingVertical: 12, borderRadius: 12, alignItems: 'center',
  },
  closeBtnText: { color: colors.textMuted, fontWeight: '700', fontSize: 15 },
});
