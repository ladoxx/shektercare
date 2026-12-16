import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

export function pickImageWithChoice(onSelected: (uri: string) => void) {
  Alert.alert('사진 추가', '촬영하거나 앨범에서 선택하세요.', [
    {
      text: '카메라로 촬영',
      onPress: async () => {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('권한 필요', '카메라 접근 권한을 허용해 주세요.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.85,
        });
        if (!res.canceled && res.assets[0]?.uri) {
          onSelected(res.assets[0].uri);
        }
      },
    },
    {
      text: '앨범에서 선택',
      onPress: async () => {
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.85,
        });
        if (!res.canceled && res.assets[0]?.uri) {
          onSelected(res.assets[0].uri);
        }
      },
    },
    { text: '취소', style: 'cancel' },
  ]);
}
