import React, { useEffect, useState, useMemo } from 'react';
import {
  View, Text, FlatList, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, RefreshControl, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { dogsApi } from '../../api/dogs';
import { useColors } from '../../contexts/ThemeContext';
import { getDogPhotoUrl } from '../../utils/photo';
import { DogStatusBadge } from '../../components/ui/Badge';
import { useFontSize } from '../../contexts/FontSizeContext';
import { useAuth } from '../../contexts/AuthContext';
import { Dog } from '../../types';

export default function DogListScreen() {
  const c = useColors();
  const navigation = useNavigation<any>();
  const { permissions } = useAuth();
  const { fs } = useFontSize();
  const [dogs, setDogs] = useState<Dog[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const styles = useMemo(() => createStyles(c), [c]);

  const load = async () => {
    try {
      const data = await dogsApi.getAll({ search: search || undefined, limit: 100 });
      setDogs(data.dogs || data);
    } catch {}
    finally { setLoading(false); setRefreshing(false); }
  };

  useEffect(() => { load(); }, [search]);

  const canCreate = permissions?.dog_create;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* 헤더 */}
      <View style={styles.header}>
        <Text style={[styles.title, { fontSize: fs(20) }]}>강아지 관리</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.navigate('QRScan')}>
            <Text style={{ fontSize: fs(22) }}>📷</Text>
          </TouchableOpacity>
          {canCreate && (
            <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate('DogAdd')}>
              <Text style={[styles.addBtnText, { fontSize: fs(20) }]}>+</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* 검색 */}
      <View style={styles.searchBox}>
        <Text style={{ fontSize: fs(16), opacity: 0.5 }}>🔍</Text>
        <TextInput
          style={[styles.searchInput, { fontSize: fs(15) }]}
          placeholder="이름, 품종, 등록번호 검색..."
          placeholderTextColor={c.textMuted}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Text style={{ fontSize: fs(16), color: c.textMuted }}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={c.tealLight} size="large" />
        </View>
      ) : (
        <FlatList
          style={styles.flex}
          data={dogs}
          keyExtractor={d => d.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); load(); }}
              tintColor={c.tealLight}
            />
          }
          renderItem={({ item: dog }) => {
            const photoUri = getDogPhotoUrl(dog);
            return (
              <TouchableOpacity
                style={styles.row}
                onPress={() => navigation.navigate('DogDetail', { dogId: dog.id })}
                activeOpacity={0.75}
              >
                <View style={styles.dogAvatar}>
                  {photoUri
                    ? <Image source={{ uri: photoUri }} style={styles.dogPhoto} />
                    : <Text style={{ fontSize: fs(24) }}>🐶</Text>
                  }
                </View>
                <View style={styles.dogInfo}>
                  <Text style={[styles.dogName, { fontSize: fs(17) }]}>{dog.name}</Text>
                  <Text style={[styles.dogMeta, { fontSize: fs(13) }]}>
                    {dog.breed || '혼합견'}
                    {dog.shelter?.name ? ` · ${dog.shelter.name}` : ''}
                    {dog.cage ? ` · ${dog.cage.number}번` : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <DogStatusBadge status={dog.status} />
                  <Text style={{ color: c.textMuted, fontSize: fs(18) }}>›</Text>
                </View>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={{ fontSize: 48 }}>🐕</Text>
              <Text style={[{ color: c.textMuted }, { fontSize: fs(16) }]}>
                {search ? '검색 결과가 없습니다' : '등록된 강아지가 없습니다'}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.bg },
    header: {
      backgroundColor: c.surface,
      paddingHorizontal: 18, paddingVertical: 14,
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      borderBottomWidth: 1, borderBottomColor: c.border,
    },
    title: { fontWeight: '900', color: c.text },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    iconBtn: { padding: 4 },
    addBtn: {
      width: 36, height: 36,
      backgroundColor: c.teal,
      borderRadius: 10,
      alignItems: 'center', justifyContent: 'center',
    },
    addBtnText: { color: 'white', fontWeight: '900', lineHeight: 26 },
    searchBox: {
      margin: 12,
      backgroundColor: c.surface,
      borderRadius: 14,
      paddingHorizontal: 14, paddingVertical: 12,
      flexDirection: 'row', alignItems: 'center', gap: 10,
      borderWidth: 1, borderColor: c.border,
    },
    searchInput: { flex: 1, color: c.text },
    list: { padding: 12, gap: 10, paddingBottom: 30 },
    flex: { flex: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 12 },
    row: {
      backgroundColor: c.surface,
      borderRadius: 16, padding: 13,
      flexDirection: 'row', alignItems: 'center', gap: 12,
      borderWidth: 1, borderColor: c.border,
    },
    dogAvatar: {
      width: 52, height: 52, borderRadius: 14,
      backgroundColor: c.teal + '20',
      alignItems: 'center', justifyContent: 'center',
      overflow: 'hidden',
    },
    dogPhoto: { width: 52, height: 52 },
    dogInfo: { flex: 1, gap: 4 },
    dogName: { fontWeight: '800', color: c.text },
    dogMeta: { color: c.textMuted },
  });
}
