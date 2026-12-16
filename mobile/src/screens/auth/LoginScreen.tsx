import { appAlert } from '../../components/ui/AppDialogModal';
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { Mail, Lock, Fingerprint, ShieldCheck, Eye, EyeOff } from 'lucide-react-native';
import { useAuth } from '../../contexts/AuthContext';
import { AmbientOrbs, SpringPressable, hapticTap } from '../../components/ui/AnimatedPrimitives';

export default function LoginScreen() {
  const { login, loginWithBiometrics, biometricAvailable, biometricEnabled } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const passwordRef = useRef<TextInput>(null);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subShow = Keyboard.addListener(showEvent, () => {
      setKeyboardOpen(true);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    });
    const subHide = Keyboard.addListener(hideEvent, () => {
      setKeyboardOpen(false);
    });
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      hapticTap('warning');
      appAlert('입력 오류', '이메일과 비밀번호를 입력해 주세요.');
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password);
      hapticTap('success');
    } catch (e: any) {
      hapticTap('warning');
      const msg = e?.response?.data?.error || '이메일 또는 비밀번호가 올바르지 않습니다.';
      appAlert('로그인 실패', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleBiometricLogin = async () => {
    setLoading(true);
    try {
      const ok = await loginWithBiometrics();
      if (ok) {
        hapticTap('success');
      } else {
        hapticTap('warning');
        appAlert('생체 인증', '먼저 이메일과 비밀번호로 1회 로그인해 주세요.');
      }
    } catch {
      hapticTap('warning');
      appAlert('로그인 실패', '생체 인증 로그인에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <LinearGradient colors={['#0f1238', '#1e2163', '#2d3082']} style={styles.root}>
      <AmbientOrbs />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'android' ? 12 : 0}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.scrollContent,
            keyboardOpen && styles.scrollContentKeyboard,
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* CARE Logo Hero */}
          <Animated.View
            entering={ZoomIn.springify().damping(15)}
            style={[styles.logoWrap, keyboardOpen && styles.logoWrapCompact]}
          >
            <View style={[styles.logoRing, keyboardOpen && styles.logoRingCompact]}>
              <Image
                source={require('../../../assets/icon.png')}
                style={styles.logoImg}
                resizeMode="cover"
              />
            </View>
            <Text style={styles.brandBadge}>CARE INTERNAL · V2</Text>
            <Text style={[styles.title, keyboardOpen && { fontSize: 22 }]}>보호소 통합 관리</Text>
            {!keyboardOpen && (
              <Text style={styles.subtitle}>동물권단체 케어 직원 · 관리자 전용 앱</Text>
            )}
          </Animated.View>

          {/* Glassmorphism Login Card */}
          <Animated.View entering={FadeInDown.delay(140).springify().damping(18)} style={styles.cardOuter}>
            <BlurView intensity={45} tint="dark" style={styles.glassCard}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>이메일</Text>
                <View style={styles.inputRow}>
                  <Mail size={18} color="#a5b4fc" />
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="name@carekorea.cloud"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>비밀번호</Text>
                <View style={styles.inputRow}>
                  <Lock size={18} color="#a5b4fc" />
                  <TextInput
                    ref={passwordRef}
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="비밀번호 입력"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    secureTextEntry={!showPw}
                    returnKeyType="done"
                    onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100)}
                    onSubmitEditing={handleLogin}
                  />
                  <SpringPressable onPress={() => setShowPw((v) => !v)} haptic="light">
                    {showPw ? (
                      <EyeOff size={18} color="#a5b4fc" />
                    ) : (
                      <Eye size={18} color="#a5b4fc" />
                    )}
                  </SpringPressable>
                </View>
              </View>

              <SpringPressable
                onPress={handleLogin}
                disabled={loading}
                haptic="medium"
                style={{ marginTop: 8 }}
              >
                <LinearGradient
                  colors={['#4f56e8', '#2dd4bf']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.loginBtn, loading && { opacity: 0.65 }]}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.loginBtnText}>로그인</Text>
                  )}
                </LinearGradient>
              </SpringPressable>

              {biometricAvailable && biometricEnabled && (
                <SpringPressable
                  onPress={handleBiometricLogin}
                  disabled={loading}
                  style={styles.bioBtn}
                >
                  <Fingerprint size={20} color="#2dd4bf" />
                  <Text style={styles.bioBtnText}>Face ID / 지문으로 빠른 로그인</Text>
                </SpringPressable>
              )}

              <View style={styles.securityNote}>
                <ShieldCheck size={14} color="#2dd4bf" />
                <Text style={styles.securityText}>
                  암호화 키체인 저장 · 권한 관리 시스템 연동
                </Text>
              </View>
            </BlurView>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 40,
  },
  scrollContentKeyboard: {
    justifyContent: 'flex-start',
    paddingTop: 28,
    paddingBottom: 32,
  },
  logoWrap: {
    alignItems: 'center',
    marginBottom: 28,
  },
  logoWrapCompact: {
    marginBottom: 14,
  },
  logoRing: {
    width: 88,
    height: 88,
    borderRadius: 28,
    padding: 3,
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 10,
  },
  logoRingCompact: {
    width: 56,
    height: 56,
    borderRadius: 18,
    marginBottom: 8,
  },
  logoImg: {
    width: '100%',
    height: '100%',
    borderRadius: 25,
  },
  brandBadge: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.8,
    color: '#2dd4bf',
    marginBottom: 6,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 13,
    color: 'rgba(224,231,255,0.78)',
    marginTop: 4,
  },
  cardOuter: {
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  glassCard: {
    padding: 22,
    backgroundColor: 'rgba(15, 20, 56, 0.52)',
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#c7d2fe',
    marginBottom: 7,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderRadius: 15,
    paddingHorizontal: 14,
    height: 52,
  },
  input: {
    flex: 1,
    color: '#ffffff',
    fontSize: 15,
  },
  loginBtn: {
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  bioBtn: {
    marginTop: 12,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.35)',
    backgroundColor: 'rgba(45, 212, 191, 0.10)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  bioBtnText: {
    color: '#99f6e4',
    fontSize: 14,
    fontWeight: '700',
  },
  securityNote: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  securityText: {
    color: 'rgba(199,210,254,0.68)',
    fontSize: 11,
    fontWeight: '500',
  },
});
