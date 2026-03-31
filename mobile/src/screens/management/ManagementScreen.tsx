import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../contexts/AuthContext';
import { useFontSize, FontSizeLevel } from '../../contexts/FontSizeContext';
import { useColors } from '../../contexts/ThemeContext';
import { useTheme, ThemeMode } from '../../contexts/ThemeContext';
import { UserRole, getRoleText, getRoleColor } from '../../constants/roles';

const THEME_LABELS: Record<ThemeMode, string> = {
  dark: '다크',
  light: '라이트',
  system: '시스템',
};
const THEME_MODES: ThemeMode[] = ['dark', 'light', 'system'];

export default function ManagementScreen() {
  const c = useColors();
  const { mode, setMode } = useTheme();
  const { user, logout } = useAuth();
  const { level, setLevel, fs, LABEL, LEVELS } = useFontSize();

  const styles = useMemo(() => createStyles(c), [c]);

  const handleLogout = () => {
    Alert.alert('로그아웃', '정말 로그아웃하시겠습니까?', [
      { text: '취소', style: 'cancel' },
      { text: '로그아웃', style: 'destructive', onPress: logout },
    ]);
  };

  const isAdmin = user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.SHELTER_ADMIN;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={[styles.title, { fontSize: fs(20) }]}>관리</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 사용자 정보 */}
        <View style={styles.profileCard}>
          <View style={[styles.avatar, { backgroundColor: getRoleColor(user?.role || '') + '40' }]}>
            <Text style={[styles.avatarText, { color: getRoleColor(user?.role || ''), fontSize: fs(22) }]}>
              {user?.name?.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={[styles.profileName, { fontSize: fs(16) }]}>{user?.name}</Text>
            <Text style={[styles.profileEmail, { fontSize: fs(11) }]}>{user?.email}</Text>
            <View style={[styles.roleBadge, { backgroundColor: getRoleColor(user?.role || '') + '25' }]}>
              <Text style={[styles.roleText, { color: getRoleColor(user?.role || ''), fontSize: fs(10) }]}>
                {getRoleText(user?.role || '')}
              </Text>
            </View>
          </View>
        </View>

        {/* 화면 설정 */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { fontSize: fs(9) }]}>화면 설정</Text>

          {/* 글자 크기 */}
          <View style={styles.settingCard}>
            <Text style={[styles.settingLabel, { fontSize: fs(15) }]}>글자 크기</Text>
            <Text style={[styles.settingCurrent, { fontSize: fs(13) }]}>현재: {LABEL[level]}</Text>
            <View style={styles.settingBtns}>
              {(LEVELS as FontSizeLevel[]).map(l => (
                <TouchableOpacity
                  key={l}
                  style={[styles.settingBtn, level === l && styles.settingBtnActive]}
                  onPress={() => setLevel(l)}
                >
                  <Text style={[
                    styles.settingBtnText,
                    level === l && styles.settingBtnTextActive,
                    { fontSize: l === 'small' ? 11 : l === 'medium' ? 13 : l === 'large' ? 15 : 17 },
                  ]}>
                    {LABEL[l]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.settingPreview, { fontSize: fs(14) }]}>
              미리보기: 강아지 이름, 품종 정보
            </Text>
          </View>

          {/* 테마 */}
          <View style={styles.settingCard}>
            <Text style={[styles.settingLabel, { fontSize: fs(15) }]}>테마</Text>
            <Text style={[styles.settingCurrent, { fontSize: fs(13) }]}>현재: {THEME_LABELS[mode]}</Text>
            <View style={styles.settingBtns}>
              {THEME_MODES.map(m => (
                <TouchableOpacity
                  key={m}
                  style={[styles.settingBtn, mode === m && styles.settingBtnActive]}
                  onPress={() => setMode(m)}
                >
                  <Text style={[
                    styles.settingBtnText,
                    mode === m && styles.settingBtnTextActive,
                    { fontSize: fs(13) },
                  ]}>
                    {THEME_LABELS[m]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        {/* 시스템 관리 */}
        {isAdmin && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { fontSize: fs(9) }]}>시스템 관리</Text>
            <MenuItem emoji="👥" label="사용자 관리" description="사용자 추가/편집/삭제" onPress={() => {}} fs={fs} />
            <MenuItem emoji="🔐" label="권한 관리" description="역할별 권한 설정" onPress={() => {}} fs={fs} />
            <MenuItem emoji="💾" label="백업 관리" description="DB 백업 및 복원" onPress={() => {}} fs={fs} />
          </View>
        )}

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { fontSize: fs(9) }]}>계정</Text>
          <MenuItem
            emoji="🚪"
            label="로그아웃"
            description="현재 세션 종료"
            onPress={handleLogout}
            danger
            fs={fs}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function MenuItem({ emoji, label, description, onPress, danger, fs }: {
  emoji: string; label: string; description: string; onPress: () => void; danger?: boolean; fs: (n: number) => number;
}) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress}>
      <View style={[styles.menuIcon, { backgroundColor: danger ? c.red + '20' : c.surface2 }]}>
        <Text style={{ fontSize: fs(18) }}>{emoji}</Text>
      </View>
      <View style={styles.menuInfo}>
        <Text style={[styles.menuLabel, danger && { color: c.red }, { fontSize: fs(15) }]}>{label}</Text>
        <Text style={[styles.menuDesc, { fontSize: fs(12) }]}>{description}</Text>
      </View>
      <Text style={{ color: c.textMuted, fontSize: fs(16) }}>›</Text>
    </TouchableOpacity>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.bg },
    header: {
      backgroundColor: c.surface,
      padding: 16,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
    },
    title: { fontWeight: '900', color: c.text },
    content: { padding: 14, gap: 16, paddingBottom: 40 },
    profileCard: {
      backgroundColor: c.surface,
      borderRadius: 16,
      padding: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      borderWidth: 1,
      borderColor: c.border,
    },
    avatar: {
      width: 52,
      height: 52,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { fontWeight: '900' },
    profileInfo: { flex: 1, gap: 3 },
    profileName: { fontWeight: '900', color: c.text },
    profileEmail: { color: c.textMuted },
    roleBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, alignSelf: 'flex-start', marginTop: 4 },
    roleText: { fontWeight: '700' },
    section: { gap: 8 },
    sectionTitle: { fontWeight: '700', color: c.textMuted, letterSpacing: 1.5, textTransform: 'uppercase' },
    settingCard: {
      backgroundColor: c.surface,
      borderRadius: 14, borderWidth: 1, borderColor: c.border,
      padding: 16, gap: 10,
    },
    settingLabel: { fontWeight: '700', color: c.text },
    settingCurrent: { color: c.textMuted },
    settingBtns: { flexDirection: 'row', gap: 8 },
    settingBtn: {
      flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center',
      backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border,
    },
    settingBtnActive: {
      backgroundColor: c.teal + '30', borderColor: c.tealLight,
    },
    settingBtnText: { color: c.textMuted, fontWeight: '700' },
    settingBtnTextActive: { color: c.tealLight },
    settingPreview: { color: c.textMuted, fontStyle: 'italic', marginTop: 4 },
    menuItem: {
      backgroundColor: c.surface,
      borderRadius: 14,
      padding: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderWidth: 1,
      borderColor: c.border,
    },
    menuIcon: { width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
    menuInfo: { flex: 1 },
    menuLabel: { fontWeight: '700', color: c.text },
    menuDesc: { color: c.textMuted, marginTop: 2 },
  });
}
