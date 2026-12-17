import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import {
  Camera,
  Image as ImageIcon,
  Send,
  ShieldCheck,
  ShieldAlert,
  RotateCcw,
  LogOut,
  Search,
  Stethoscope,
  FileScan,
  ArrowRightLeft,
  X,
  RefreshCw,
  AlertTriangle,
  Sparkles,
} from 'lucide-react-native';
import AuroraOrb, { OrbState } from '../components/AuroraOrb';
import DogSpotlightCard from '../components/DogSpotlightCard';
import ApprovalCard, { ActionResolution } from '../components/ApprovalCard';
import { useAuth } from '../contexts/AuthContext';
import {
  AiChatHistoryItem,
  AiDogCard,
  AiStatus,
  confirmAiAction,
  getAiStatus,
  PendingActionCard,
  sendAiChat,
} from '../api/ai';
import { AI_COLORS, ROLE_LABELS } from '../constants/colors';

interface FeedItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageUri?: string;
  provider?: string;
  model?: string;
  dogs?: AiDogCard[];
  pendingActions?: PendingActionCard[];
  warnings?: string[];
  createdAt: string;
}

const COMMAND_DECK = [
  {
    id: 'find',
    title: '강아지 검색',
    subtitle: '이름·보호소·건강 즉시 조회',
    prompt: '현재 보호 중인 강아지 현황과 최근 등록된 아이들을 요약해줘',
    icon: Search,
    color: '#22D3EE',
  },
  {
    id: 'meds',
    title: '투약 · 병원 현황',
    subtitle: '정기 투약 일정 & 입원 현황',
    prompt: '전체 보호소 투약 일정과 현재 병원 입원 중인 강아지 목록을 알려줘',
    icon: Stethoscope,
    color: '#F59E0B',
  },
  {
    id: 'receipt',
    title: '영수증 · 검사 스캔',
    subtitle: '사진 찍어 진료 기록 초안 생성',
    action: 'camera' as const,
    icon: FileScan,
    color: '#A78BFA',
  },
  {
    id: 'transfer',
    title: '이동 · 등록 요청',
    subtitle: '승인 카드 확인 후 안전 반영',
    prompt: '강아지 보호소 이동이나 신규 등록을 진행하고 싶어. 어떤 정보를 알려주면 될까?',
    icon: ArrowRightLeft,
    color: '#34D399',
  },
];

export default function AIChatScreen() {
  const { user, logout } = useAuth();
  const listRef = useRef<FlatList<FeedItem>>(null);

  const [status, setStatus] = useState<AiStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [resolutions, setResolutions] = useState<Record<string, ActionResolution>>({});

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [attachedImage, setAttachedImage] = useState<{
    uri: string;
    base64: string;
    mimeType: string;
  } | null>(null);

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const s = await getAiStatus();
      setStatus(s);
    } catch {
      setStatus(null);
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  // Compute live orb state
  const hasPendingApproval = Object.values(resolutions).some((r) => r.state === 'pending');
  const hasRecentSuccess =
    !sending &&
    !hasPendingApproval &&
    Object.values(resolutions).some((r) => r.state === 'executed');
  const orbState: OrbState = sending
    ? 'thinking'
    : hasPendingApproval
    ? 'approval'
    : hasRecentSuccess
    ? 'success'
    : 'idle';

  const scrollToEnd = () => {
    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 90);
  };

  const pickImage = async (source: 'camera' | 'gallery') => {
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              quality: 0.85,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              quality: 0.85,
            });

      if (result.canceled || !result.assets?.[0]?.uri) return;
      const asset = result.assets[0];

      // Resize to max 1280px width & compress JPEG for fast Vision API transfer
      const manipulated = await ImageManipulator.manipulateAsync(
        asset.uri,
        asset.width && asset.width > 1280 ? [{ resize: { width: 1280 } }] : [],
        { compress: 0.78, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );
      if (manipulated.base64) {
        setAttachedImage({
          uri: manipulated.uri,
          base64: manipulated.base64,
          mimeType: 'image/jpeg',
        });
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    } catch {
      // ignore picker cancellation
    }
  };

  const handleSend = async (overrideText?: string) => {
    const textToSend = (overrideText ?? input).trim();
    if ((!textToSend && !attachedImage) || sending) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    const currentImage = attachedImage;
    if (!overrideText) setInput('');
    setAttachedImage(null);

    const userItem: FeedItem = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: textToSend || '첨부한 사진을 분석해 주세요.',
      imageUri: currentImage?.uri,
      createdAt: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }),
    };

    const history: AiChatHistoryItem[] = feed.slice(-10).map((f) => ({
      role: f.role,
      content: f.text,
    }));

    setFeed((prev) => [...prev, userItem]);
    setSending(true);
    scrollToEnd();

    try {
      const resp = await sendAiChat({
        message: textToSend,
        history,
        imageBase64: currentImage?.base64,
        imageMimeType: currentImage?.mimeType,
      });

      const assistantItem: FeedItem = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: resp.reply,
        provider: resp.provider,
        model: resp.model,
        dogs: resp.dogs,
        pendingActions: resp.pendingActions,
        warnings: resp.warnings,
        createdAt: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }),
      };

      if (resp.pendingActions?.length) {
        setResolutions((prev) => {
          const next = { ...prev };
          resp.pendingActions.forEach((a) => {
            next[a.id] = { state: 'pending' };
          });
          return next;
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      }

      setFeed((prev) => [...prev, assistantItem]);
      setStatus((prev) => (prev ? { ...prev, remainingToday: resp.remainingToday } : prev));
      scrollToEnd();
    } catch (e: any) {
      const errMsg =
        e?.response?.data?.error || e?.message || 'AI 응답을 받지 못했습니다. 잠시 후 다시 시도해 주세요.';
      setFeed((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          text: errMsg,
          warnings: ['요청 처리 중 오류가 발생했습니다.'],
          createdAt: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      scrollToEnd();
    } finally {
      setSending(false);
    }
  };

  const handleActionDecision = async (actionId: string, decision: 'approve' | 'reject') => {
    setResolutions((prev) => ({ ...prev, [actionId]: { state: 'executing' } }));
    try {
      const res = await confirmAiAction(actionId, decision);
      if (res.status === 'EXECUTED') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setResolutions((prev) => ({
          ...prev,
          [actionId]: { state: 'executed', auditRef: res.auditRef, summary: res.summary },
        }));
      } else {
        setResolutions((prev) => ({
          ...prev,
          [actionId]: { state: 'rejected', summary: res.summary },
        }));
      }
    } catch (e: any) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setResolutions((prev) => ({
        ...prev,
        [actionId]: {
          state: 'error',
          message: e?.response?.data?.error || '승인 처리에 실패했습니다.',
        },
      }));
    }
  };

  const handleResetSession = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setFeed([]);
    setResolutions({});
    setAttachedImage(null);
  };

  const aiUnavailable = !statusLoading && (!status || !status.enabled || !status.hasPermission);

  const renderFeedItem = ({ item }: { item: FeedItem }) => {
    if (item.role === 'user') {
      return (
        <View style={styles.directiveWrap}>
          <View style={styles.directiveCard}>
            <View style={styles.directiveHeader}>
              <Text style={styles.directiveTag}>COMMAND · {user?.name || '직원'}</Text>
              <Text style={styles.timeText}>{item.createdAt}</Text>
            </View>
            {item.imageUri && (
              <Image source={{ uri: item.imageUri }} style={styles.attachedThumb} resizeMode="cover" />
            )}
            <Text style={styles.directiveText}>{item.text}</Text>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.briefingWrap}>
        <View style={styles.briefingAccentBar} />
        <View style={styles.briefingBody}>
          <View style={styles.briefingHeader}>
            <View style={styles.briefingTitleRow}>
              <Sparkles size={13} color={AI_COLORS.cyan} />
              <Text style={styles.briefingTag}>
                CARE AI {item.provider ? `· ${item.provider.toUpperCase()}` : ''}
              </Text>
            </View>
            <Text style={styles.timeText}>{item.createdAt}</Text>
          </View>

          {item.warnings && item.warnings.length > 0 && (
            <View style={styles.warnBox}>
              <AlertTriangle size={13} color={AI_COLORS.amber} />
              <Text style={styles.warnText}>{item.warnings.join('\n')}</Text>
            </View>
          )}

          <Text style={styles.briefingText}>{item.text}</Text>

          {item.dogs && item.dogs.length > 0 && (
            <View style={{ marginTop: 4 }}>
              {item.dogs.map((dog) => (
                <DogSpotlightCard
                  key={dog.id}
                  dog={dog}
                  onQuickPrompt={(p) => handleSend(p)}
                />
              ))}
            </View>
          )}

          {item.pendingActions && item.pendingActions.length > 0 && (
            <View style={{ marginTop: 4 }}>
              {item.pendingActions.map((act) => (
                <ApprovalCard
                  key={act.id}
                  action={act}
                  resolution={resolutions[act.id] || { state: 'pending' }}
                  onDecision={handleActionDecision}
                />
              ))}
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <LinearGradient colors={['#050711', '#0A0F22', '#0E142E']} style={styles.root}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        {/* Security Shield Top Bar */}
        <View style={styles.topBar}>
          <View style={styles.topLeft}>
            <AuroraOrb state={orbState} size={38} />
            <View>
              <View style={styles.topTitleRow}>
                <Text style={styles.topTitle}>CARE AI</Text>
                <View style={styles.shieldPill}>
                  <ShieldCheck size={10} color={AI_COLORS.emerald} />
                  <Text style={styles.shieldPillText}>승인 필수</Text>
                </View>
              </View>
              <Text style={styles.topSub} numberOfLines={1}>
                {status?.enabled
                  ? `${status.provider.toUpperCase()} · ${status.model} · 잔여 ${status.remainingToday}회`
                  : ROLE_LABELS[user?.role || ''] || '보호소 직원'}
              </Text>
            </View>
          </View>

          <View style={styles.topActions}>
            {feed.length > 0 && (
              <Pressable onPress={handleResetSession} style={styles.iconBtn} hitSlop={8}>
                <RotateCcw size={16} color={AI_COLORS.textSecondary} />
              </Pressable>
            )}
            <Pressable onPress={logout} style={styles.iconBtn} hitSlop={8}>
              <LogOut size={16} color={AI_COLORS.textSecondary} />
            </Pressable>
          </View>
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'ios' ? 4 : 0}
        >
          {/* Guard Banner when AI is disabled or user lacks permission */}
          {aiUnavailable ? (
            <View style={styles.guardWrap}>
              <AuroraOrb state="approval" size={84} />
              <Text style={styles.guardTitle}>
                {!status
                  ? '서버 연결 확인 필요'
                  : !status.hasPermission
                  ? 'AI 사용 권한이 필요합니다'
                  : 'AI 어시스턴트가 아직 비활성화 상태입니다'}
              </Text>
              <Text style={styles.guardDesc}>
                {!status
                  ? 'CARE 서버 상태를 불러오지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.'
                  : !status.hasPermission
                  ? '웹 관리자 → 권한 관리 → CARE AI 어시스턴트 항목에서 권한을 부여받아야 사용할 수 있습니다.'
                  : '시스템 관리자(SUPER_ADMIN)가 웹 → 시스템 관리 → CARE AI 어시스턴트 설정에서 API 키를 등록하고 활성화해 주세요.'}
              </Text>
              <Pressable onPress={refreshStatus} style={styles.refreshBtn}>
                <RefreshCw size={15} color="#FFFFFF" />
                <Text style={styles.refreshBtnText}>상태 새로고침</Text>
              </Pressable>
            </View>
          ) : feed.length === 0 ? (
            /* Empty State: Tactical Bioluminescent Command Deck */
            <View style={styles.emptyWrap}>
              <View style={styles.orbCenter}>
                <AuroraOrb state={orbState} size={96} />
                <Text style={styles.heroGreeting}>
                  안녕하세요, {user?.name || '직원'}님
                </Text>
                <Text style={styles.heroRole}>
                  {ROLE_LABELS[user?.role || ''] || user?.role}
                  {user?.shelter?.name ? ` · ${user.shelter.name} 보호소` : ' · 전체 보호소'}
                </Text>
              </View>

              <View style={styles.deckGrid}>
                {COMMAND_DECK.map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <Pressable
                      key={tile.id}
                      onPress={() => {
                        if (tile.action === 'camera') {
                          pickImage('camera');
                        } else if (tile.prompt) {
                          handleSend(tile.prompt);
                        }
                      }}
                      style={({ pressed }) => [styles.deckTile, pressed && styles.deckTilePressed]}
                    >
                      <View style={[styles.deckIconWrap, { backgroundColor: `${tile.color}20` }]}>
                        <Icon size={18} color={tile.color} />
                      </View>
                      <Text style={styles.deckTitle}>{tile.title}</Text>
                      <Text style={styles.deckSub}>{tile.subtitle}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.safetyStrip}>
                <ShieldAlert size={14} color={AI_COLORS.amber} />
                <Text style={styles.safetyText}>
                  AI는 무단으로 데이터를 수정하지 않습니다. 모든 등록·이동·진료 추가는 승인 카드 확인 후 실행됩니다.
                </Text>
              </View>
            </View>
          ) : (
            /* Mission Telemetry Stream */
            <FlatList
              ref={listRef}
              data={feed}
              keyExtractor={(item) => item.id}
              renderItem={renderFeedItem}
              contentContainerStyle={styles.feedContent}
              showsVerticalScrollIndicator={false}
              ListFooterComponent={
                sending ? (
                  <View style={styles.thinkingRow}>
                    <ActivityIndicator size="small" color={AI_COLORS.cyan} />
                    <Text style={styles.thinkingText}>보호소 데이터 조회 및 분석 중...</Text>
                  </View>
                ) : null
              }
            />
          )}

          {/* Attached Vision Photo Preview */}
          {attachedImage && (
            <View style={styles.attachBar}>
              <Image source={{ uri: attachedImage.uri }} style={styles.attachPreview} />
              <View style={{ flex: 1 }}>
                <Text style={styles.attachTitle}>분석용 사진 첨부됨</Text>
                <Text style={styles.attachSub}>병원 영수증·혈액검사·강아지 사진을 AI가 읽습니다</Text>
              </View>
              <Pressable onPress={() => setAttachedImage(null)} style={styles.attachClose}>
                <X size={15} color={AI_COLORS.textSecondary} />
              </Pressable>
            </View>
          )}

          {/* Floating Capsule Command Bar */}
          {!aiUnavailable && (
            <View style={styles.composerOuter}>
              <View style={styles.composerCapsule}>
                <Pressable
                  onPress={() => pickImage('camera')}
                  disabled={sending}
                  style={styles.mediaBtn}
                  hitSlop={6}
                >
                  <Camera size={19} color={AI_COLORS.cyan} />
                </Pressable>
                <Pressable
                  onPress={() => pickImage('gallery')}
                  disabled={sending}
                  style={styles.mediaBtn}
                  hitSlop={6}
                >
                  <ImageIcon size={19} color={AI_COLORS.violet} />
                </Pressable>

                <TextInput
                  value={input}
                  onChangeText={setInput}
                  placeholder="강아지 이름, 이동, 병원 기록을 지시하세요..."
                  placeholderTextColor={AI_COLORS.textMuted}
                  multiline
                  maxLength={1200}
                  style={styles.composerInput}
                />

                <Pressable
                  onPress={() => handleSend()}
                  disabled={sending || (!input.trim() && !attachedImage)}
                  style={({ pressed }) => [
                    styles.sendBtnWrap,
                    (sending || (!input.trim() && !attachedImage)) && { opacity: 0.4 },
                    pressed && { transform: [{ scale: 0.94 }] },
                  ]}
                >
                  <LinearGradient
                    colors={['#06B6D4', '#4F46E5']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.sendBtn}
                  >
                    <Send size={16} color="#FFFFFF" />
                  </LinearGradient>
                </Pressable>
              </View>
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(7, 9, 20, 0.72)',
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  topTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  topTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: AI_COLORS.textPrimary,
    letterSpacing: 0.4,
  },
  shieldPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.35)',
  },
  shieldPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#6EE7B7',
  },
  topSub: {
    fontSize: 11,
    color: AI_COLORS.textMuted,
    marginTop: 2,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Guard state
  guardWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  guardTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: AI_COLORS.textPrimary,
    marginTop: 18,
    textAlign: 'center',
  },
  guardDesc: {
    fontSize: 13,
    color: AI_COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
  },
  refreshBtn: {
    marginTop: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: AI_COLORS.indigo,
  },
  refreshBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },

  // Empty Command Deck
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  orbCenter: {
    alignItems: 'center',
    marginBottom: 22,
  },
  heroGreeting: {
    fontSize: 21,
    fontWeight: '900',
    color: AI_COLORS.textPrimary,
    marginTop: 14,
  },
  heroRole: {
    fontSize: 12,
    color: AI_COLORS.cyan,
    fontWeight: '600',
    marginTop: 4,
  },
  deckGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  deckTile: {
    width: '48.3%',
    backgroundColor: 'rgba(18, 25, 52, 0.85)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    padding: 14,
  },
  deckTilePressed: {
    borderColor: AI_COLORS.borderGlow,
    backgroundColor: 'rgba(34, 211, 238, 0.1)',
  },
  deckIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  deckTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: AI_COLORS.textPrimary,
  },
  deckSub: {
    fontSize: 11,
    color: AI_COLORS.textMuted,
    marginTop: 3,
    lineHeight: 15,
  },
  safetyStrip: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(245, 158, 11, 0.09)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
  },
  safetyText: {
    flex: 1,
    fontSize: 11,
    color: '#FDE68A',
    lineHeight: 16,
  },

  // Mission Telemetry Stream
  feedContent: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 16,
    gap: 14,
  },
  directiveWrap: {
    alignItems: 'flex-end',
  },
  directiveCard: {
    maxWidth: '88%',
    backgroundColor: 'rgba(45, 48, 130, 0.55)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.45)',
    padding: 12,
  },
  directiveHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 5,
  },
  directiveTag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: '#C7D2FE',
  },
  directiveText: {
    fontSize: 14,
    color: AI_COLORS.textPrimary,
    lineHeight: 20,
  },
  attachedThumb: {
    width: 190,
    height: 128,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  briefingWrap: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  briefingAccentBar: {
    width: 3,
    borderRadius: 3,
    backgroundColor: AI_COLORS.cyan,
    marginVertical: 2,
  },
  briefingBody: {
    flex: 1,
    backgroundColor: 'rgba(15, 22, 46, 0.78)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 13,
  },
  briefingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  briefingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  briefingTag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: AI_COLORS.cyan,
  },
  timeText: {
    fontSize: 10,
    color: AI_COLORS.textMuted,
  },
  briefingText: {
    fontSize: 14,
    color: AI_COLORS.textPrimary,
    lineHeight: 21,
  },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    marginBottom: 8,
  },
  warnText: {
    flex: 1,
    fontSize: 12,
    color: '#FDE68A',
  },
  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  thinkingText: {
    fontSize: 12,
    color: AI_COLORS.cyan,
    fontWeight: '600',
  },

  // Attach Bar & Floating Capsule Composer
  attachBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 14,
    marginBottom: 8,
    padding: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(18, 25, 52, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(34, 211, 238, 0.35)',
  },
  attachPreview: {
    width: 44,
    height: 44,
    borderRadius: 10,
  },
  attachTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: AI_COLORS.cyan,
  },
  attachSub: {
    fontSize: 11,
    color: AI_COLORS.textMuted,
    marginTop: 1,
  },
  attachClose: {
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerOuter: {
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 10,
  },
  composerCapsule: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    backgroundColor: 'rgba(16, 23, 48, 0.94)',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(34, 211, 238, 0.28)',
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  mediaBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerInput: {
    flex: 1,
    color: AI_COLORS.textPrimary,
    fontSize: 14,
    maxHeight: 100,
    paddingHorizontal: 6,
    paddingVertical: Platform.OS === 'ios' ? 8 : 6,
  },
  sendBtnWrap: {
    borderRadius: 20,
    overflow: 'hidden',
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
