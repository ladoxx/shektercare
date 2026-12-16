import { appAlert } from './AppDialogModal';
import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { Camera, Image as ImageIcon, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../contexts/ThemeContext';
import { SpringPressable } from './AnimatedPrimitives';

type PhotoPickerCallback = (uri: string) => void;

type OpenListener = (cb: PhotoPickerCallback) => void;
let activeListener: OpenListener | null = null;

export function registerPhotoPickerListener(listener: OpenListener | null) {
  activeListener = listener;
}

export function triggerPhotoPickerSheet(onSelected: PhotoPickerCallback): boolean {
  if (activeListener) {
    activeListener(onSelected);
    return true;
  }
  return false;
}

export default function PhotoPickerSheet() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const callbackRef = useRef<PhotoPickerCallback | null>(null);
  const slideAnim = useRef(new Animated.Value(280)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    registerPhotoPickerListener((cb) => {
      callbackRef.current = cb;
      setVisible(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    });
    return () => registerPhotoPickerListener(null);
  }, []);

  useEffect(() => {
    if (visible) {
      slideAnim.setValue(280);
      fadeAnim.setValue(0);
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          damping: 22,
          stiffness: 240,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  const closeSheet = (afterClose?: () => void) => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 140,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 280,
        duration: 160,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setVisible(false);
      if (afterClose) setTimeout(afterClose, 220);
    });
  };

  const handleCamera = () => {
    const cb = callbackRef.current;
    closeSheet(async () => {
      try {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          appAlert('권한 필요', '카메라 접근 권한을 허용해 주세요.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.85,
        });
        if (!res.canceled && res.assets[0]?.uri && cb) {
          cb(res.assets[0].uri);
        }
      } catch {
        appAlert('오류', '카메라를 실행할 수 없습니다.');
      }
    });
  };

  const handleLibrary = () => {
    const cb = callbackRef.current;
    closeSheet(async () => {
      try {
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.85,
        });
        if (!res.canceled && res.assets[0]?.uri && cb) {
          cb(res.assets[0].uri);
        }
      } catch {
        appAlert('오류', '앨범을 열 수 없습니다.');
      }
    });
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => closeSheet()}
    >
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => closeSheet()} />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.bgElevated,
              borderColor: colors.glassBorder,
              paddingBottom: Math.max(insets.bottom, 16) + 12,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(45,48,130,0.18)' }]} />

          <View style={styles.headerRow}>
            <View>
              <Text style={[styles.title, { color: colors.text }]}>사진 추가</Text>
              <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                원하는 방식으로 사진을 등록하세요
              </Text>
            </View>
            <SpringPressable
              onPress={() => closeSheet()}
              style={[styles.closeBtn, { backgroundColor: colors.surface2 }]}
            >
              <X size={18} color={colors.textMuted} />
            </SpringPressable>
          </View>

          <View style={styles.optionsWrap}>
            <SpringPressable
              onPress={handleCamera}
              style={[
                styles.optionCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={[styles.iconBox, { backgroundColor: isDark ? 'rgba(79,86,232,0.22)' : 'rgba(45,48,130,0.1)' }]}>
                <Camera size={22} color={colors.brandLight} />
              </View>
              <View style={styles.optionTextWrap}>
                <Text style={[styles.optionTitle, { color: colors.text }]}>카메라로 촬영</Text>
                <Text style={[styles.optionDesc, { color: colors.textMuted }]}>
                  지금 바로 사진을 찍어 등록합니다
                </Text>
              </View>
            </SpringPressable>

            <SpringPressable
              onPress={handleLibrary}
              style={[
                styles.optionCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={[styles.iconBox, { backgroundColor: isDark ? 'rgba(20,184,166,0.2)' : 'rgba(13,148,136,0.1)' }]}>
                <ImageIcon size={22} color={colors.teal} />
              </View>
              <View style={styles.optionTextWrap}>
                <Text style={[styles.optionTitle, { color: colors.text }]}>앨범에서 선택</Text>
                <Text style={[styles.optionDesc, { color: colors.textMuted }]}>
                  기기에 저장된 사진 중 선택합니다
                </Text>
              </View>
            </SpringPressable>
          </View>

          <SpringPressable
            onPress={() => closeSheet()}
            style={[
              styles.cancelBtn,
              {
                backgroundColor: colors.surface2,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.cancelText, { color: colors.textMuted }]}>취소</Text>
          </SpringPressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 9, 24, 0.65)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 24,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 3,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionsWrap: {
    gap: 10,
    marginBottom: 14,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 18,
    borderWidth: 1,
    gap: 14,
  },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTextWrap: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  optionDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  cancelBtn: {
    height: 50,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
