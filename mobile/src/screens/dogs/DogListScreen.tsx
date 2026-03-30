import React, { useEffect, useState } from 'react';
import {
  View, Text, FlatList, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, RefreshControl, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { dogsApi } from '../../api/dogs';
import { colors } from '../../constants/colors';
import { DogStatusBadge } from '../../components/ui/Badge';
import { useAuth } from '../../contexts/AuthContext';
import { Dog } from '../../types';

export default function DogListScreen() {
  const navigation = useNavigation<any>();
  const { permissions, user } = useAuth();
  const [dogs, setDogs] = useState<Dog[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const data = await dogsApi.getAll({ search: search || undefined });
      setDogs(data.dogs || data);
    } catch {}
    finally { setLoading(false); setRefreshing(false); }
  };

  useEffect(() => { load(); }, [search]);

  const canCreate = permissions?.dog_create;

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>강아지 관리</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => navigation.navigate('QRScan')}
          >
            <Text style={{ fontSize: 20 }}>📷</Text>
          </TouchableOpacity>
          {canCreate && (
            <TouchableOpacity
              style={styles.addBtn}
              onPress={() => navigation.navigate('DogAdd')}
            >
              <Text style={styles.addBtnText}>+</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Search */}
      <View style={styles.search}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="강아지 검색..."
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.tealLight} />
        </View>
      ) : (
        <FlatList
          data={dogs}
          keyExtractor={d => d.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.tealLight} />
          }
          renderItem={({ item: dog }) => (
            <TouchableOpacity
              style={styles.row}
              onPress={() => navigation.navigate('DogDetail', { dogId: dog.id })}
            >
              <View style={[styles.dogIcon, { backgroundColor: colors.teal + '25' }]}>
                {dog.photoUrl
                  ? <Image source={{ uri: dog.photoUrl }} style={styles.dogPhoto} />
                  : <Text style={{ fontSize: 20 }}>🐶</Text>
                }
              </View>
              <View style={styles.dogInfo}>
                <Text style={styles.dogName}>{dog.name}</Text>
                <Text style={styles.dogMeta}>
                  {dog.breed || '혼합견'} · {dog.shelter?.name}
                  {dog.cage ? ` · ${dog.cage.number}번` : ''}
                </Text>
              </View>
              <DogStatusBadge status={dog.status} />
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={{ color: colors.textMuted, fontSize: 13 }}>강아지가 없습니다</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    backgroundColor: colors.surface,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { fontSize: 16, fontWeight: '900', color: colors.text },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { padding: 4 },
  addBtn: {
    width: 30,
    height: 30,
    backgroundColor: colors.tealDark,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: { color: 'white', fontSize: 18, fontWeight: '900', lineHeight: 22 },
  search: {
    margin: 10,
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchIcon: { fontSize: 14, opacity: 0.4 },
  searchInput: { flex: 1, fontSize: 12, color: colors.text },
  list: { padding: 10, gap: 8, paddingBottom: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  row: {
    backgroundColor: colors.surface,
    borderRadius: 13,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dogIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  dogPhoto: { width: 42, height: 42 },
  dogInfo: { flex: 1 },
  dogName: { fontSize: 13, fontWeight: '700', color: colors.text },
  dogMeta: { fontSize: 10, color: colors.textMuted, marginTop: 2 },
});
