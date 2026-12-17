import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { ShieldAlert, ShieldCheck, Clock, ArrowRight, CheckCircle2, XCircle, Lock } from 'lucide-react-native';
import { PendingActionCard } from '../api/ai';
import { AI_COLORS } from '../constants/colors';

export type ActionResolution =
  | { state: 'pending' }
  | { state: 'executing' }
  | { state: 'executed'; auditRef?: string; summary: string }
  | { state: 'rejected'; summary: string }
  | { state: 'error'; message: string };

interface ApprovalCardProps {
  action: PendingActionCard;
  resolution: ActionResolution;
  onDecision: (actionId: string, decision: 'approve' | 'reject') => void;
}

const PERM_LABELS: Record<string, string> = {
  dog_create: '강아지 등록 권한',
  dog_edit: '강아지 수정 권한',
  cage_transfer: '보호소 이동 권한',
  hospital_admit: '병원 입원 권한',
  hospital_notes: '진료·검사 기록 권한',
};

export default function ApprovalCard({ action, resolution, onDecision }: ApprovalCardProps) {
  const [remainingSec, setRemainingSec] = useState<number>(() =>
    Math.max(0, Math.floor((action.expiresAt - Date.now()) / 1000))
  );

  useEffect(() => {
    if (resolution.state !== 'pending') return;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.floor((action.expiresAt - Date.now()) / 1000));
      setRemainingSec(left);
      if (left <= 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [action.expiresAt, resolution.state]);

  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');
  const expired = resolution.state === 'pending' && remainingSec <= 0;

  // Executed Receipt Card
  if (resolution.state === 'executed') {
    return (
      <View style={styles.receiptCard}>
        <View style={styles.receiptHeader}>
          <CheckCircle2 size={18} color={AI_COLORS.emerald} />
          <Text style={styles.receiptTitle}>승인 및 실행 완료 영수증</Text>
          {resolution.auditRef && (
            <View style={styles.auditPill}>
              <Text style={styles.auditText}>{resolution.auditRef}</Text>
            </View>
          )}
        </View>
        <Text style={styles.receiptSummary}>{resolution.summary}</Text>
      </View>
    );
  }

  // Rejected Receipt Card
  if (resolution.state === 'rejected') {
    return (
      <View style={styles.rejectedCard}>
        <XCircle size={16} color={AI_COLORS.rose} />
        <Text style={styles.rejectedText}>사용자 거절됨 — {action.title} ({action.targetLabel})</Text>
      </View>
    );
  }

  const handlePress = (decision: 'approve' | 'reject') => {
    if (expired || resolution.state === 'executing') return;
    Haptics.impactAsync(
      decision === 'approve' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light
    ).catch(() => {});
    onDecision(action.id, decision);
  };

  return (
    <LinearGradient
      colors={['rgba(245, 158, 11, 0.72)', 'rgba(34, 211, 238, 0.55)', 'rgba(99, 102, 241, 0.6)']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.borderGradient}
    >
      <View style={styles.innerCard}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.shieldIcon}>
              <ShieldAlert size={16} color={AI_COLORS.amber} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>SECURITY APPROVAL GATE</Text>
              <Text style={styles.title}>{action.title}</Text>
            </View>
          </View>
          <View style={[styles.timerPill, expired && styles.timerExpired]}>
            <Clock size={11} color={expired ? AI_COLORS.rose : AI_COLORS.amber} />
            <Text style={[styles.timerText, expired && { color: AI_COLORS.rose }]}>
              {expired ? '만료' : `${mm}:${ss}`}
            </Text>
          </View>
        </View>

        {/* Target & Permission Verification Pill */}
        <View style={styles.metaBar}>
          <Text style={styles.targetLabel} numberOfLines={1}>
            대상: {action.targetLabel}
          </Text>
          <View style={styles.permChip}>
            <Lock size={10} color={AI_COLORS.cyan} />
            <Text style={styles.permText}>
              {PERM_LABELS[action.requiredPermission] || action.requiredPermission}
            </Text>
          </View>
        </View>

        {/* Diff Rows */}
        <View style={styles.diffBox}>
          {action.diffRows.map((row, idx) => (
            <View
              key={`${row.label}-${idx}`}
              style={[styles.diffRow, idx > 0 && styles.diffRowBorder]}
            >
              <Text style={styles.diffLabel}>{row.label}</Text>
              <View style={styles.diffValues}>
                {row.before ? (
                  <>
                    <Text style={styles.diffBefore} numberOfLines={2}>
                      {row.before}
                    </Text>
                    <ArrowRight size={12} color={AI_COLORS.amber} />
                  </>
                ) : null}
                <Text style={styles.diffAfter} numberOfLines={3}>
                  {row.after}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {resolution.state === 'error' && (
          <Text style={styles.errorText}>{resolution.message}</Text>
        )}

        {/* Action Buttons */}
        <View style={styles.btnRow}>
          <Pressable
            onPress={() => handlePress('reject')}
            disabled={expired || resolution.state === 'executing'}
            style={({ pressed }) => [
              styles.rejectBtn,
              (expired || resolution.state === 'executing') && styles.btnDisabled,
              pressed && { opacity: 0.75 },
            ]}
          >
            <Text style={styles.rejectText}>거절</Text>
          </Pressable>

          <Pressable
            onPress={() => handlePress('approve')}
            disabled={expired || resolution.state === 'executing'}
            style={({ pressed }) => [
              styles.approveBtnWrap,
              (expired || resolution.state === 'executing') && styles.btnDisabled,
              pressed && { opacity: 0.85 },
            ]}
          >
            <LinearGradient
              colors={['#F59E0B', '#EA580C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.approveBtn}
            >
              {resolution.state === 'executing' ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <ShieldCheck size={15} color="#FFFFFF" />
                  <Text style={styles.approveText}>{expired ? '시간 만료' : '승인 및 실행'}</Text>
                </>
              )}
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  borderGradient: {
    borderRadius: 20,
    padding: 1.5,
    marginTop: 10,
  },
  innerCard: {
    backgroundColor: '#0E142B',
    borderRadius: 18.5,
    padding: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  shieldIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: AI_COLORS.amber,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: AI_COLORS.textPrimary,
    marginTop: 1,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  timerExpired: {
    backgroundColor: 'rgba(244, 63, 94, 0.15)',
    borderColor: 'rgba(244, 63, 94, 0.35)',
  },
  timerText: {
    fontSize: 11,
    fontWeight: '800',
    color: AI_COLORS.amber,
    fontVariant: ['tabular-nums'],
  },
  metaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 10,
    marginBottom: 10,
  },
  targetLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: AI_COLORS.textSecondary,
    flex: 1,
  },
  permChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(34, 211, 238, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(34, 211, 238, 0.25)',
  },
  permText: {
    fontSize: 10,
    fontWeight: '700',
    color: AI_COLORS.cyan,
  },
  diffBox: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  diffRow: {
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  diffRowBorder: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  diffLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: AI_COLORS.textMuted,
    minWidth: 68,
  },
  diffValues: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 5,
  },
  diffBefore: {
    fontSize: 12,
    color: AI_COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  diffAfter: {
    fontSize: 12,
    fontWeight: '700',
    color: AI_COLORS.textPrimary,
  },
  errorText: {
    color: AI_COLORS.rose,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 8,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  rejectBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FDA4AF',
  },
  approveBtnWrap: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  approveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 16,
  },
  approveText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  receiptCard: {
    marginTop: 10,
    borderRadius: 16,
    padding: 13,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.42)',
  },
  receiptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 6,
  },
  receiptTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#6EE7B7',
    flex: 1,
  },
  auditPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.22)',
  },
  auditText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#A7F3D0',
    letterSpacing: 0.6,
  },
  receiptSummary: {
    fontSize: 13,
    color: AI_COLORS.textPrimary,
    lineHeight: 19,
  },
  rejectedCard: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: 'rgba(244, 63, 94, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.28)',
  },
  rejectedText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FDA4AF',
    flex: 1,
  },
});
