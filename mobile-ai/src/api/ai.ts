import client from './client';

export type AiProvider = 'gemini' | 'openai' | 'openrouter' | 'deepseek';

export interface AiStatus {
  enabled: boolean;
  configured: boolean;
  hasPermission: boolean;
  provider: AiProvider;
  model: string;
  requireWriteConfirm: boolean;
  requireSensitiveReadConfirm: boolean;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
}

export interface AiDogCard {
  id: string;
  name: string;
  photo?: string | null;
  breed?: string | null;
  gender: string;
  age?: number | null;
  weight?: number | null;
  status: string;
  shelterName?: string | null;
  healthStatus?: string | null;
  neutered?: boolean;
}

export interface PendingActionDiffRow {
  label: string;
  before?: string;
  after: string;
}

export interface PendingActionCard {
  id: string;
  toolName: string;
  title: string;
  targetLabel: string;
  requiredPermission: string;
  diffRows: PendingActionDiffRow[];
  expiresAt: number;
}

export interface AiChatHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiChatResponse {
  reply: string;
  provider: AiProvider;
  model: string;
  dogs: AiDogCard[];
  pendingActions: PendingActionCard[];
  warnings: string[];
  remainingToday: number;
}

export interface AiConfirmResponse {
  ok: boolean;
  status: 'EXECUTED' | 'REJECTED';
  auditRef?: string;
  summary: string;
}

export async function getAiStatus(): Promise<AiStatus> {
  const res = await client.get('/ai/status', { timeout: 15000 });
  return res.data;
}

export async function sendAiChat(payload: {
  message: string;
  history: AiChatHistoryItem[];
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<AiChatResponse> {
  const res = await client.post('/ai/chat', payload, { timeout: 65000 });
  return res.data;
}

export async function confirmAiAction(actionId: string, decision: 'approve' | 'reject'): Promise<AiConfirmResponse> {
  const res = await client.post('/ai/confirm', { actionId, decision }, { timeout: 30000 });
  return res.data;
}
