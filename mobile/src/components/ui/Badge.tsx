import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface BadgeProps {
  label: string;
  color: string;
  bgColor: string;
}

export function Badge({ label, color, bgColor }: BadgeProps) {
  return (
    <View style={[styles.badge, { backgroundColor: bgColor }]}>
      <Text style={[styles.label, { color }]}>{label}</Text>
    </View>
  );
}

export function DogStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; color: string; bg: string }> = {
    IN_SHELTER: { label: '보호 중', color: '#22c55e', bg: 'rgba(34,197,94,0.15)' },
    HOSPITAL:   { label: '병원',    color: '#f59e0b', bg: 'rgba(245,158,11,0.15)' },
    TREATMENT:  { label: '치료 중', color: '#f59e0b', bg: 'rgba(245,158,11,0.15)' },
    ADOPTED:    { label: '입양',    color: '#3b82f6', bg: 'rgba(59,130,246,0.15)' },
    FOSTER:     { label: '임시보호', color: '#a855f7', bg: 'rgba(168,85,247,0.15)' },
    QUARANTINE: { label: '격리',    color: '#ef4444', bg: 'rgba(239,68,68,0.15)' },
    DECEASED:   { label: '사망',    color: '#94a3b8', bg: 'rgba(148,163,184,0.15)' },
  };
  const s = map[status] || { label: status, color: '#94a3b8', bg: 'rgba(148,163,184,0.15)' };
  return <Badge label={s.label} color={s.color} bgColor={s.bg} />;
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
});
