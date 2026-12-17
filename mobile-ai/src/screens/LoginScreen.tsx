import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Mail, Lock, Eye, EyeOff, Fingerprint, ShieldCheck, ArrowRight } from 'lucide-react-native';
import AuroraOrb from '../components/AuroraOrb';
import { useAuth } from '../contexts/AuthContext';
import { AI_COLORS } from '../constants/colors';

export default function LoginScreen() {
  const { login, loginWithBiometric, biometricReady } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError('이메일과 비밀번호를 모두 입력해 주세요.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setError(e?.response?.data?.error || '로그인에 실패했습니다. 계정 정보를 확인해 주세요.');
    } finally {
      setLoading(false);
    }
  };

  const handleBiometric = async () => {
    setError('');
    try {
      const ok = await loginWithBiometric();
      if (!ok) setError('생체 인증이 취소되었거나 만료되었습니다.');
    } catch {
      setError('생체 인증 중 오류가 발생했습니다.');
    }
  };

  return (
    <LinearGradient colors={['#050711', '#0B1024', '#101736']} style={styles.root}>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Living Neural Hero */}
            <View style={styles.hero}>
              <AuroraOrb state={loading ? 'thinking' : 'idle'} size={102} />
              <View style={styles.badge}>
                <ShieldCheck size={12} color={AI_COLORS.cyan} />
                <Text style={styles.badgeText}>CARE INTERNAL · AI COMMAND</Text>
              </View>
              <Text style={styles.title}>CARE AI</Text>
              <Text style={styles.subtitle}>
                동물권단체 케어 보호소 직원·관리자 전용{'\n'}승인 기반 지능형 어시스턴트
              </Text>
            </View>

            {/* Glass Auth Card */}
            <View style={styles.card}>
              <Text style={styles.label}>이메일</Text>
              <View style={styles.inputWrap}>
                <Mail size={16} color={AI_COLORS.textMuted} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="name@carekorea.cloud"
                  placeholderTextColor={AI_COLORS.textMuted}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoCorrect={false}
                  style={styles.input}
                />
              </View>

              <Text style={[styles.label, { marginTop: 14 }]}>비밀번호</Text>
              <View style={styles.inputWrap}>
                <Lock size={16} color={AI_COLORS.textMuted} />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="비밀번호 입력"
                  placeholderTextColor={AI_COLORS.textMuted}
                  secureTextEntry={!showPw}
                  autoCapitalize="none"
                  onSubmitEditing={handleLogin}
                  style={styles.input}
                />
                <Pressable onPress={() => setShowPw((s) => !s)} hitSlop={10}>
                  {showPw ? (
                    <EyeOff size={16} color={AI_COLORS.textMuted} />
                  ) : (
                    <Eye size={16} color={AI_COLORS.textMuted} />
                  )}
                </Pressable>
              </View>

              {!!error && <Text style={styles.errorText}>{error}</Text>}

              <Pressable
                onPress={handleLogin}
                disabled={loading}
                style={({ pressed }) => [styles.loginBtnWrap, pressed && { opacity: 0.86 }]}
              >
                <LinearGradient
                  colors={['#06B6D4', '#4F46E5']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.loginBtn}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <>
                      <Text style={styles.loginBtnText}>보안 접속</Text>
                      <ArrowRight size={17} color="#FFFFFF" />
                    </>
                  )}
                </LinearGradient>
              </Pressable>

              {biometricReady && (
                <Pressable
                  onPress={handleBiometric}
                  style={({ pressed }) => [styles.bioBtn, pressed && { opacity: 0.75 }]}
                >
                  <Fingerprint size={18} color={AI_COLORS.cyan} />
                  <Text style={styles.bioText}>생체 인증으로 빠른 접속</Text>
                </Pressable>
              )}
            </View>

            <Text style={styles.footerNote}>
              기존 CARE 보호소 계정으로 로그인합니다 · 모든 AI 실행은 권한 및 사전 승인을 거칩니다
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 42,
  },
  hero: {
    alignItems: 'center',
    marginBottom: 26,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(34, 211, 238, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(34, 211, 238, 0.28)',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    color: AI_COLORS.cyan,
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    color: AI_COLORS.textPrimary,
    marginTop: 10,
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: 13,
    color: AI_COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 6,
  },
  card: {
    backgroundColor: 'rgba(15, 22, 46, 0.85)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 20,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: AI_COLORS.textSecondary,
    marginBottom: 7,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
  },
  input: {
    flex: 1,
    color: AI_COLORS.textPrimary,
    fontSize: 14,
  },
  errorText: {
    color: '#FDA4AF',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 12,
  },
  loginBtnWrap: {
    marginTop: 18,
    borderRadius: 14,
    overflow: 'hidden',
  },
  loginBtn: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loginBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  bioBtn: {
    marginTop: 12,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(34, 211, 238, 0.3)',
    backgroundColor: 'rgba(34, 211, 238, 0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  bioText: {
    color: AI_COLORS.cyan,
    fontSize: 13,
    fontWeight: '700',
  },
  footerNote: {
    fontSize: 11,
    color: AI_COLORS.textMuted,
    textAlign: 'center',
    marginTop: 20,
    lineHeight: 17,
  },
});
