import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../contexts/AuthContext';
import { colors } from '../../constants/colors';
import { UserRole, getRoleText, getRoleColor } from '../../constants/roles';

export default function ManagementScreen() {
  const { user, logout } = useAuth();

  const handleLogout = () => {
    Alert.alert('로그아웃', '정말 로그아웃하시겠습니까?', [
      { text: '취소', style: 'cancel' },
      { text: '로그아웃', style: 'destructive', onPress: logout },
    ]);
  };

  const isAdmin = user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.SHELTER_ADMIN;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>관리</Text>
      </View>

      <View style={styles.content}>
        {/* 사용자 정보 */}
        <View style={styles.profileCard}>
          <View style={[styles.avatar, { backgroundColor: getRoleColor(user?.role || '') + '40' }]}>
            <Text style={[styles.avatarText, { color: getRoleColor(user?.role || '') }]}>
              {user?.name?.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>{user?.name}</Text>
            <Text style={styles.profileEmail}>{user?.email}</Text>
            <View style={[styles.roleBadge, { backgroundColor: getRoleColor(user?.role || '') + '25' }]}>
              <Text style={[styles.roleText, { color: getRoleColor(user?.role || '') }]}>
                {getRoleText(user?.role || '')}
              </Text>
            </View>
          </View>
        </View>

        {/* 관리 메뉴 항목들 */}
        {isAdmin && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>시스템 관리</Text>
            <MenuItem emoji="👥" label="사용자 관리" description="사용자 추가/편집/삭제" onPress={() => {}} />
            <MenuItem emoji="🔐" label="권한 관리" description="역할별 권한 설정" onPress={() => {}} />
            <MenuItem emoji="💾" label="백업 관리" description="DB 백업 및 복원" onPress={() => {}} />
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>계정</Text>
          <MenuItem
            emoji="🚪"
            label="로그아웃"
            description="현재 세션 종료"
            onPress={handleLogout}
            danger
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

function MenuItem({ emoji, label, description, onPress, danger }: {
  emoji: string; label: string; description: string; onPress: () => void; danger?: boolean;
}) {
  return (
    <TouchableOpacity style={styles.menuItem} onPress={onPress}>
      <View style={[styles.menuIcon, { backgroundColor: danger ? colors.red + '20' : colors.surface2 }]}>
        <Text style={{ fontSize: 18 }}>{emoji}</Text>
      </View>
      <View style={styles.menuInfo}>
        <Text style={[styles.menuLabel, danger && { color: colors.red }]}>{label}</Text>
        <Text style={styles.menuDesc}>{description}</Text>
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 16 }}>›</Text>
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
  title: { fontSize: 16, fontWeight: '900', color: colors.text },
  content: { padding: 14, gap: 16 },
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
  avatarText: { fontSize: 22, fontWeight: '900' },
  profileInfo: { flex: 1, gap: 3 },
  profileName: { fontSize: 16, fontWeight: '900', color: colors.text },
  profileEmail: { fontSize: 11, color: colors.textMuted },
  roleBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, alignSelf: 'flex-start', marginTop: 4 },
  roleText: { fontSize: 10, fontWeight: '700' },
  section: { gap: 8 },
  sectionTitle: { fontSize: 9, fontWeight: '700', color: colors.textMuted, letterSpacing: 1.5, textTransform: 'uppercase' },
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
  menuLabel: { fontSize: 13, fontWeight: '700', color: colors.text },
  menuDesc: { fontSize: 10, color: colors.textMuted, marginTop: 2 },
});
