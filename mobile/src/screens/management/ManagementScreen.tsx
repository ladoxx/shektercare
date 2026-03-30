import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../contexts/AuthContext';
import { useFontSize, FontSizeLevel } from '../../contexts/FontSizeContext';
import { colors } from '../../constants/colors';
import { UserRole, getRoleText, getRoleColor } from '../../constants/roles';

export default function ManagementScreen() {
  const { user, logout } = useAuth();
  const { level, setLevel, fs, LABEL, LEVELS } = useFontSize();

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

        {/* 글자 크기 설정 */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { fontSize: fs(9) }]}>화면 설정</Text>
          <View style={styles.fontSizeCard}>
            <Text style={[styles.fontSizeLabel, { fontSize: fs(15) }]}>글자 크기</Text>
            <Text style={[styles.fontSizeCurrent, { fontSize: fs(13) }]}>현재: {LABEL[level]}</Text>
            <View style={styles.fontSizeBtns}>
              {(LEVELS as FontSizeLevel[]).map(l => (
                <TouchableOpacity
                  key={l}
                  style={[styles.fontSizeBtn, level === l && styles.fontSizeBtnActive]}
                  onPress={() => setLevel(l)}
                >
                  <Text style={[
                    styles.fontSizeBtnText,
                    level === l && styles.fontSizeBtnTextActive,
                    { fontSize: l === 'small' ? 11 : l === 'medium' ? 13 : l === 'large' ? 15 : 17 },
                  ]}>
                    {LABEL[l]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.fontSizePreview, { fontSize: fs(14) }]}>
              미리보기: 강아지 이름, 품종 정보
            </Text>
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
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress}>
      <View style={[styles.menuIcon, { backgroundColor: danger ? colors.red + '20' : colors.surface2 }]}>
        <Text style={{ fontSize: fs(18) }}>{emoji}</Text>
      </View>
      <View style={styles.menuInfo}>
        <Text style={[styles.menuLabel, danger && { color: colors.red }, { fontSize: fs(15) }]}>{label}</Text>
        <Text style={[styles.menuDesc, { fontSize: fs(12) }]}>{description}</Text>
      </View>
      <Text style={{ color: colors.textMuted, fontSize: fs(16) }}>›</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    backgroundColor: colors.surface,
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { fontWeight: '900', color: colors.text },
  content: { padding: 14, gap: 16, paddingBottom: 40 },
  profileCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: colors.border,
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
  profileName: { fontWeight: '900', color: colors.text },
  profileEmail: { color: colors.textMuted },
  roleBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, alignSelf: 'flex-start', marginTop: 4 },
  roleText: { fontWeight: '700' },
  section: { gap: 8 },
  sectionTitle: { fontWeight: '700', color: colors.textMuted, letterSpacing: 1.5, textTransform: 'uppercase' },
  fontSizeCard: {
    backgroundColor: colors.surface,
    borderRadius: 14, borderWidth: 1, borderColor: colors.border,
    padding: 16, gap: 10,
  },
  fontSizeLabel: { fontWeight: '700', color: colors.text },
  fontSizeCurrent: { color: colors.textMuted },
  fontSizeBtns: { flexDirection: 'row', gap: 8 },
  fontSizeBtn: {
    flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center',
    backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border,
  },
  fontSizeBtnActive: {
    backgroundColor: colors.teal + '30', borderColor: colors.tealLight,
  },
  fontSizeBtnText: { color: colors.textMuted, fontWeight: '700' },
  fontSizeBtnTextActive: { color: colors.tealLight },
  fontSizePreview: { color: colors.textMuted, fontStyle: 'italic', marginTop: 4 },
  menuItem: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  menuIcon: { width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  menuInfo: { flex: 1 },
  menuLabel: { fontWeight: '700', color: colors.text },
  menuDesc: { color: colors.textMuted, marginTop: 2 },
});
