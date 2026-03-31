import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../contexts/AuthContext';
import { useColors } from '../../contexts/ThemeContext';

const REMEMBER_KEY = 'remember_email';

export default function LoginScreen() {
  const c = useColors();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const passwordRef = useRef<TextInput>(null);

  const styles = useMemo(() => createStyles(c), [c]);

  // 저장된 이메일 불러오기
  useEffect(() => {
    AsyncStorage.getItem(REMEMBER_KEY).then(saved => {
      if (saved) { setEmail(saved); setRemember(true); }
    });
  }, []);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert('오류', '이메일과 비밀번호를 입력하세요.');
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password);
      if (remember) {
        await AsyncStorage.setItem(REMEMBER_KEY, email.trim());
      } else {
        await AsyncStorage.removeItem(REMEMBER_KEY);
      }
    } catch (e: any) {
      Alert.alert('로그인 실패', e.response?.data?.error || '이메일 또는 비밀번호를 확인하세요.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 로고 */}
          <View style={styles.logoBox}>
            <Text style={styles.logoEmoji}>🐾</Text>
          </View>
          <Text style={styles.title}>보호소 관리</Text>
          <Text style={styles.subtitle}>ShelterCare 관리 시스템{'\n'}로그인하여 시작하세요</Text>

          {/* 이메일 */}
          <View style={[styles.field, email.length > 0 && styles.fieldActive]}>
            <Text style={styles.fieldIcon}>✉️</Text>
            <TextInput
              style={styles.input}
              placeholder="이메일 주소"
              placeholderTextColor={c.textMuted}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              blurOnSubmit={false}
            />
          </View>

          {/* 비밀번호 */}
          <View style={[styles.field, password.length > 0 && styles.fieldActive]}>
            <Text style={styles.fieldIcon}>🔒</Text>
            <TextInput
              ref={passwordRef}
              style={styles.input}
              placeholder="비밀번호"
              placeholderTextColor={c.textMuted}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPw}
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />
            <TouchableOpacity onPress={() => setShowPw(v => !v)} style={styles.eyeBtn}>
              <Text style={styles.eyeText}>{showPw ? '🙈' : '👁️'}</Text>
            </TouchableOpacity>
          </View>

          {/* 이메일 기억 */}
          <TouchableOpacity
            style={styles.rememberRow}
            onPress={() => setRemember(v => !v)}
            activeOpacity={0.7}
          >
            <View style={[styles.checkbox, remember && styles.checkboxActive]}>
              {remember && <Text style={styles.checkmark}>✓</Text>}
            </View>
            <Text style={styles.rememberText}>이메일 기억하기</Text>
          </TouchableOpacity>

          {/* 로그인 버튼 */}
          <TouchableOpacity
            style={[styles.btn, loading && styles.btnDisabled]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading
              ? <ActivityIndicator color="white" />
              : <Text style={styles.btnText}>로그인</Text>
            }
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.bg },
    container: {
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 28,
      paddingTop: 60,
      paddingBottom: 60,
    },
    logoBox: {
      width: 84,
      height: 84,
      backgroundColor: c.tealDark,
      borderRadius: 26,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 18,
      shadowColor: c.teal,
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.45,
      shadowRadius: 20,
      elevation: 10,
    },
    logoEmoji: { fontSize: 40 },
    title: { fontSize: 26, fontWeight: '900', color: c.text },
    subtitle: {
      fontSize: 14,
      color: c.textMuted,
      textAlign: 'center',
      marginTop: 6,
      marginBottom: 36,
      lineHeight: 22,
    },
    field: {
      width: '100%',
      backgroundColor: c.surface,
      borderWidth: 1.5,
      borderColor: c.surface2,
      borderRadius: 14,
      paddingHorizontal: 16,
      paddingVertical: 14,
      marginBottom: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    fieldActive: { borderColor: c.teal },
    fieldIcon: { fontSize: 18, opacity: 0.7 },
    input: {
      flex: 1,
      fontSize: 16,
      color: c.text,
    },
    eyeBtn: { padding: 4 },
    eyeText: { fontSize: 18 },
    rememberRow: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 10,
      marginBottom: 20,
      marginTop: 4,
    },
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: c.surface2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
    },
    checkboxActive: {
      backgroundColor: c.teal,
      borderColor: c.teal,
    },
    checkmark: { color: 'white', fontSize: 13, fontWeight: '900' },
    rememberText: { fontSize: 15, color: c.textMuted, fontWeight: '600' },
    btn: {
      width: '100%',
      backgroundColor: c.teal,
      borderRadius: 14,
      padding: 17,
      alignItems: 'center',
      shadowColor: c.teal,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.4,
      shadowRadius: 12,
      elevation: 8,
    },
    btnDisabled: { opacity: 0.7 },
    btnText: { color: 'white', fontWeight: '900', fontSize: 17 },
  });
}
