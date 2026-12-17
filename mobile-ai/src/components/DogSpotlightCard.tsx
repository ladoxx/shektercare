import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Building2, PawPrint, HeartPulse, Sparkles } from 'lucide-react-native';
import { AiDogCard } from '../api/ai';
import { resolveImageUrl } from '../api/client';
import { AI_COLORS, STATUS_LABELS } from '../constants/colors';

interface DogSpotlightCardProps {
  dog: AiDogCard;
  onQuickPrompt?: (prompt: string) => void;
}

export default function DogSpotlightCard({ dog, onQuickPrompt }: DogSpotlightCardProps) {
  const imageUri = resolveImageUrl(dog.photo);
  const statusInfo = STATUS_LABELS[dog.status] || {
    label: dog.status,
    color: AI_COLORS.textSecondary,
    bg: AI_COLORS.bgGlass,
  };
  const genderLabel = dog.gender === 'FEMALE' ? '암컷 ♀' : '수컷 ♂';

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={styles.photo} resizeMode="cover" />
        ) : (
          <View style={[styles.photo, styles.photoPlaceholder]}>
            <PawPrint size={24} color={AI_COLORS.cyan} />
          </View>
        )}

        <View style={styles.info}>
          <View style={styles.titleRow}>
            <Text style={styles.name} numberOfLines={1}>
              {dog.name}
            </Text>
            <View style={[styles.statusBadge, { backgroundColor: statusInfo.bg }]}>
              <Text style={[styles.statusText, { color: statusInfo.color }]}>{statusInfo.label}</Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <Building2 size={12} color={AI_COLORS.cyan} />
            <Text style={styles.metaText} numberOfLines={1}>
              {dog.shelterName || '보호소 미지정'}
            </Text>
            <Text style={styles.dot}>·</Text>
            <Text style={styles.metaText} numberOfLines={1}>
              {dog.breed || '믹스'}
            </Text>
          </View>

          <View style={styles.chipsRow}>
            <View style={styles.chip}>
              <Text style={styles.chipText}>{genderLabel}</Text>
            </View>
            {dog.age != null && (
              <View style={styles.chip}>
                <Text style={styles.chipText}>{dog.age}살</Text>
              </View>
            )}
            {dog.weight != null && (
              <View style={styles.chip}>
                <Text style={styles.chipText}>{dog.weight}kg</Text>
              </View>
            )}
            {dog.neutered && (
              <View style={[styles.chip, styles.chipEmerald]}>
                <Text style={[styles.chipText, { color: '#34D399' }]}>중성화</Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {!!dog.healthStatus && (
        <View style={styles.healthRow}>
          <HeartPulse size={13} color={AI_COLORS.amber} />
          <Text style={styles.healthText} numberOfLines={2}>
            {dog.healthStatus}
          </Text>
        </View>
      )}

      {onQuickPrompt && (
        <View style={styles.actionsRow}>
          <Pressable
            onPress={() => onQuickPrompt(`${dog.name}의 상세 정보와 최근 진료 기록을 알려줘`)}
            style={({ pressed }) => [styles.actionChip, pressed && styles.actionChipPressed]}
          >
            <Sparkles size={11} color={AI_COLORS.cyan} />
            <Text style={styles.actionText}>상세·진료 조회</Text>
          </Pressable>
          <Pressable
            onPress={() => onQuickPrompt(`${dog.name}을(를) 다른 보호소로 이동하고 싶어`)}
            style={({ pressed }) => [styles.actionChip, pressed && styles.actionChipPressed]}
          >
            <Text style={styles.actionText}>보호소 이동 요청</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(15, 22, 46, 0.92)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(34, 211, 238, 0.25)',
    padding: 12,
    marginTop: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  photo: {
    width: 68,
    height: 68,
    borderRadius: 14,
    backgroundColor: '#161F3E',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  photoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: {
    fontSize: 16,
    fontWeight: '800',
    color: AI_COLORS.textPrimary,
    flexShrink: 1,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  metaText: {
    fontSize: 12,
    color: AI_COLORS.textSecondary,
    flexShrink: 1,
  },
  dot: {
    color: AI_COLORS.textMuted,
    fontSize: 12,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 6,
  },
  chip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  chipEmerald: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
  },
  chipText: {
    fontSize: 11,
    fontWeight: '600',
    color: AI_COLORS.textSecondary,
  },
  healthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 9,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.07)',
  },
  healthText: {
    fontSize: 12,
    color: AI_COLORS.textSecondary,
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(34, 211, 238, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(34, 211, 238, 0.25)',
  },
  actionChipPressed: {
    opacity: 0.72,
  },
  actionText: {
    fontSize: 11,
    fontWeight: '700',
    color: AI_COLORS.cyan,
  },
});
