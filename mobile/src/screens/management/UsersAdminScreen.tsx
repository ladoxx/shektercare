import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  RefreshControl,
  StyleSheet,
  Linking,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Users,
  Search,
  Building2,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react-native';
import client, { WEB_BASE_URL } from '../../api/client';
import { useTheme } from '../../contexts/ThemeContext';
import { getRoleLabel } from '../../constants/roles';
import {
  FadeSlideIn,
  ShimmerBlock,
  SpringPressable,
} from '../../components/ui/AnimatedPrimitives';

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: string;
  isActive: boolean;
  shelter?: { id: string; name: string } | null;
}

const ROLE_COLORS: Record<string, string> = {
  SUPER_ADMIN: '#f59e0b',
  SHELTER_ADMIN: '#818cf8',
  SHELTER_MANAGER: '#14b8a6',
  ADOPTION_TEAM: '#ec4899',
  STAFF: '#94a3b8',
};

export default function UsersAdminScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');

  const loadUsers = useCallback(async () => {
    try {
      const res = await client.get('/users');
      setUsers(Array.isArray(res.data) ? res.data : res.data?.users || []);
    } catch {
      setUsers([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadUsers();
    }, [loadUsers])
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.shelter?.name?.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <LinearGradient
        colors={['#15184c', '#2d3082', '#312e81']}
        style={[styles.header, { paddingTop: Math.max(insets.top + 14, 46) }]}
      >
        <View style={styles.headerRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <SpringPressable onPress={() => navigation.goBack()} style={styles.backBtn}>
              <ArrowLeft size={18} color="#fff" />
            </SpringPressable>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>사용자 관리</Text>
              <Text style={styles.sub}>총 {users.length}명 · 역할 및 담당 보호소 현황</Text>
            </View>
          </View>
          <SpringPressable
            onPress={() => Linking.openURL(`${WEB_BASE_URL}/shelter/users`)}
            style={styles.webBtn}
          >
            <ExternalLink size={14} color="#fff" />
            <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>웹 편집</Text>
          </SpringPressable>
        </View>

        <View style={styles.searchBox}>
          <Search size={15} color="rgba(255,255,255,0.65)" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="이름, 이메일, 보호소 검색..."
            placeholderTextColor="rgba(255,255,255,0.5)"
            style={styles.searchInput}
          />
        </View>
      </LinearGradient>

      {/* Role Filter Pills */}
      <View style={styles.filterRow}>
        {[
          { key: 'ALL', label: '전체' },
          { key: 'SUPER_ADMIN', label: '최고' },
          { key: 'SHELTER_ADMIN', label: '관리자' },
          { key: 'SHELTER_MANAGER', label: '매니저' },
          { key: 'ADOPTION_TEAM', label: '입양팀' },
          { key: 'STAFF', label: '직원' },
        ].map((r) => {
          const active = roleFilter === r.key;
          return (
            <SpringPressable
              key={r.key}
              onPress={() => setRoleFilter(r.key)}
              style={[
                styles.filterPill,
                {
                  backgroundColor: active ? colors.brand : colors.surface,
                  borderColor: active ? colors.brand : colors.border,
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#fff' : colors.textMuted }}>
                {r.label}
              </Text>
            </SpringPressable>
          );
        })}
      </View>

      {loading ? (
        <View style={{ padding: 16, gap: 10 }}>
          <ShimmerBlock height={78} borderRadius={18} isDark={isDark} />
          <ShimmerBlock height={78} borderRadius={18} isDark={isDark} />
          <ShimmerBlock height={78} borderRadius={18} isDark={isDark} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingTop: 6, paddingBottom: 115, gap: 10 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadUsers();
              }}
              tintColor={colors.brandLight}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Users size={36} color={colors.textMuted} />
              <Text style={{ color: colors.textMuted, marginTop: 10, fontSize: 14 }}>
                조회 가능한 사용자가 없습니다.
              </Text>
            </View>
          }
          renderItem={({ item, index }) => {
            const roleColor = ROLE_COLORS[item.role] || '#94a3b8';
            return (
              <FadeSlideIn index={Math.min(index, 8)}>
                <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={[styles.avatar, { backgroundColor: `${roleColor}22`, borderColor: `${roleColor}55` }]}>
                    <Text style={{ color: roleColor, fontWeight: '900', fontSize: 16 }}>
                      {item.name?.[0] || 'U'}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text }}>{item.name}</Text>
                      <View style={[styles.roleTag, { backgroundColor: `${roleColor}22` }]}>
                        <ShieldCheck size={11} color={roleColor} />
                        <Text style={{ fontSize: 10.5, fontWeight: '800', color: roleColor }}>
                          {getRoleLabel(item.role)}
                        </Text>
                      </View>
                      {!item.isActive && (
                        <Text style={{ fontSize: 10, fontWeight: '700', color: colors.red }}>비활성</Text>
                      )}
                    </View>
                    <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 2 }}>{item.email}</Text>
                    {item.shelter?.name && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                        <Building2 size={11} color={colors.teal} />
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.teal }}>
                          {item.shelter.name}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              </FadeSlideIn>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    paddingHorizontal: 18,
    paddingBottom: 16,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 20, fontWeight: '900', color: '#fff', letterSpacing: -0.3 },
  sub: { fontSize: 12, color: 'rgba(224,231,255,0.8)', marginTop: 2 },
  webBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 13,
    height: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.13)',
  },
  searchInput: { flex: 1, color: '#fff', fontSize: 13.5 },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  filterPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
});
