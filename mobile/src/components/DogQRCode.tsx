import { appAlert } from './ui/AppDialogModal';
import React, { useRef, useMemo } from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet, Pressable, Share, Alert, Linking } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useColors } from '../contexts/ThemeContext';
import { WEB_BASE_URL } from '../api/client';

interface Props {
  dogId: string;
  dogName: string;
  visible: boolean;
  onClose: () => void;
}

export default function DogQRCode({ dogId, dogName, visible, onClose }: Props) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const svgRef = useRef<any>(null);

  // QR 내용: 웹사이트 URL — 브라우저에서 바로 열림
  const qrValue = `${WEB_BASE_URL}/shelter/dogs?dog=${dogId}`;

  const handleShare = async () => {
    try {
      await Share.share({
        title: `${dogName} QR 코드`,
        message: `강아지 "${dogName}" 정보 보기:\n${qrValue}`,
        url: qrValue,
      });
    } catch {
      appAlert('오류', '공유에 실패했습니다.');
    }
  };

  const handleOpenBrowser = () => {
    Linking.openURL(qrValue).catch(() => appAlert('오류', '브라우저를 열 수 없습니다.'));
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

          <Text style={styles.urlText} numberOfLines={1}>{qrValue}</Text>

          {/* 버튼 */}
          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.browserBtn} onPress={handleOpenBrowser}>
              <Text style={styles.shareBtnText}>브라우저</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.shareBtn} onPress={handleShare}>
              <Text style={styles.shareBtnText}>공유</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeBtnText}>닫기</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    overlay: {
      flex: 1, backgroundColor: 'rgba(0,0,0,0.7)',
      justifyContent: 'center', alignItems: 'center',
    },
    card: {
      backgroundColor: c.surface,
      borderRadius: 24, padding: 24,
      alignItems: 'center', gap: 12,
      width: '85%',
      borderWidth: 1, borderColor: c.border,
    },
    handle: {
      width: 36, height: 4, borderRadius: 2,
      backgroundColor: c.border, marginBottom: 4,
    },
    title: { fontSize: 20, fontWeight: '900', color: c.text },
    subtitle: { fontSize: 13, color: c.textMuted, textAlign: 'center' },
    qrBox: {
      backgroundColor: 'white',
      borderRadius: 16, padding: 16,
      marginVertical: 8,
    },
    urlText: {
      fontSize: 10, color: c.textMuted,
      fontFamily: 'monospace', textAlign: 'center',
    },
    btnRow: { flexDirection: 'row', gap: 8, marginTop: 8, width: '100%' },
    browserBtn: {
      flex: 1, backgroundColor: c.blue + 'cc',
      paddingVertical: 12, borderRadius: 12, alignItems: 'center',
    },
    shareBtn: {
      flex: 1, backgroundColor: c.teal,
      paddingVertical: 12, borderRadius: 12, alignItems: 'center',
    },
    shareBtnText: { color: 'white', fontWeight: '800', fontSize: 15 },
    closeBtn: {
      width: '100%', backgroundColor: c.surface2,
      paddingVertical: 11, borderRadius: 12, alignItems: 'center',
    },
    closeBtnText: { color: c.textMuted, fontWeight: '700', fontSize: 15 },
  });
}
