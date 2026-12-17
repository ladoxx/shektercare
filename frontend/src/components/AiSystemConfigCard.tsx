'use client';

import React, { useEffect, useState } from 'react';
import api from '@/lib/api';
import {
  Sparkles,
  Key,
  ShieldCheck,
  Loader2,
  CheckCircle2,
  Zap,
  Eye,
  EyeOff,
  History,
  ChevronDown,
  ChevronUp,
  Save,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';

type AiProvider = 'gemini' | 'openai' | 'openrouter' | 'deepseek';

interface AiAuditEntry {
  id: string;
  at: string;
  userId: string;
  userName: string;
  userRole: string;
  provider: AiProvider;
  model: string;
  eventType: 'CHAT' | 'ACTION_PROPOSED' | 'ACTION_APPROVED' | 'ACTION_REJECTED' | 'ERROR';
  toolName?: string;
  summary: string;
}

const PROVIDERS: { id: AiProvider; name: string; badge: string; desc: string }[] = [
  { id: 'gemini', name: 'Google Gemini', badge: '비전 추천', desc: '한국어·사진(영수증/혈액검사) 분석 최강' },
  { id: 'openai', name: 'OpenAI ChatGPT', badge: '범용 안정', desc: 'GPT-4o / 4o-mini 도구 호출 안정성' },
  { id: 'openrouter', name: 'OpenRouter', badge: '멀티 모델', desc: 'Claude · Llama · Gemini 등 100+ 모델' },
  { id: 'deepseek', name: 'DeepSeek', badge: '초저비용', desc: '텍스트 추론 가성비 (사진 분석 미지원)' },
];

const FALLBACK_MODELS: Record<AiProvider, string[]> = {
  gemini: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
  openrouter: ['anthropic/claude-3.5-sonnet', 'google/gemini-2.5-flash', 'openai/gpt-4o-mini'],
  deepseek: ['deepseek-chat', 'deepseek-reasoner'],
};

const EVENT_BADGE: Record<string, { label: string; cls: string }> = {
  CHAT: { label: '대화', cls: 'bg-slate-100 text-slate-700' },
  ACTION_PROPOSED: { label: '승인 요청', cls: 'bg-amber-100 text-amber-800' },
  ACTION_APPROVED: { label: '승인 실행', cls: 'bg-emerald-100 text-emerald-800' },
  ACTION_REJECTED: { label: '사용자 거절', cls: 'bg-rose-100 text-rose-700' },
  ERROR: { label: '오류', cls: 'bg-red-100 text-red-700' },
};

export default function AiSystemConfigCard() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [enabled, setEnabled] = useState(false);
  const [provider, setProvider] = useState<AiProvider>('gemini');
  const [model, setModel] = useState('gemini-2.5-flash');
  const [availableModels, setAvailableModels] = useState<Record<AiProvider, string[]>>(FALLBACK_MODELS);

  const [hasKeys, setHasKeys] = useState<Record<AiProvider, boolean>>({
    gemini: false,
    openai: false,
    openrouter: false,
    deepseek: false,
  });
  const [maskedKeys, setMaskedKeys] = useState<Record<AiProvider, string>>({
    gemini: '',
    openai: '',
    openrouter: '',
    deepseek: '',
  });
  const [keyInputs, setKeyInputs] = useState<Record<AiProvider, string>>({
    gemini: '',
    openai: '',
    openrouter: '',
    deepseek: '',
  });
  const [showKey, setShowKey] = useState(false);

  const [customRules, setCustomRules] = useState('');
  const [requireWriteConfirm, setRequireWriteConfirm] = useState(true);
  const [requireSensitiveReadConfirm, setRequireSensitiveReadConfirm] = useState(false);
  const [dailyLimitPerUser, setDailyLimitPerUser] = useState(50);

  const [logsOpen, setLogsOpen] = useState(false);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logs, setLogs] = useState<AiAuditEntry[]>([]);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const res = await api.get('/ai/config');
      const d = res.data;
      setEnabled(Boolean(d.enabled));
      const p: AiProvider = d.provider || 'gemini';
      setProvider(p);
      setModel(d.model || FALLBACK_MODELS[p][0]);
      if (d.availableModels) setAvailableModels(d.availableModels);
      if (d.hasKeys) setHasKeys(d.hasKeys);
      if (d.maskedKeys) setMaskedKeys(d.maskedKeys);
      setCustomRules(d.customRules || '');
      setRequireWriteConfirm(d.requireWriteConfirm !== false);
      setRequireSensitiveReadConfirm(Boolean(d.requireSensitiveReadConfirm));
      setDailyLimitPerUser(Number(d.dailyLimitPerUser) || 50);
    } catch {
      toast.error('AI 설정을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const loadLogs = async () => {
    setLogsLoading(true);
    try {
      const res = await api.get('/ai/logs');
      setLogs(Array.isArray(res.data?.logs) ? res.data.logs : []);
    } catch {
      toast.error('AI 감사 로그를 불러오지 못했습니다.');
    } finally {
      setLogsLoading(false);
    }
  };

  const handleToggleLogs = () => {
    const next = !logsOpen;
    setLogsOpen(next);
    if (next) loadLogs();
  };

  const handleSelectProvider = (p: AiProvider) => {
    setProvider(p);
    const models = availableModels[p] || FALLBACK_MODELS[p];
    if (!models.includes(model)) {
      setModel(models[0] || '');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const apiKeysPayload: Partial<Record<AiProvider, string>> = {};
      (['gemini', 'openai', 'openrouter', 'deepseek'] as AiProvider[]).forEach((p) => {
        if (keyInputs[p] === '__CLEAR__' || keyInputs[p].trim()) {
          apiKeysPayload[p] = keyInputs[p].trim();
        }
      });

      await api.put('/ai/config', {
        enabled,
        provider,
        model: model.trim(),
        apiKeys: apiKeysPayload,
        customRules,
        requireWriteConfirm,
        requireSensitiveReadConfirm,
        dailyLimitPerUser: Number(dailyLimitPerUser) || 50,
      });

      setKeyInputs({ gemini: '', openai: '', openrouter: '', deepseek: '' });
      toast.success('CARE AI 설정이 저장되었습니다.');
      await loadConfig();
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'AI 설정 저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    try {
      const typed = keyInputs[provider] === '__CLEAR__' ? '' : keyInputs[provider].trim();
      const res = await api.post('/ai/test', {
        provider,
        model: model.trim(),
        apiKey: typed || undefined,
      });
      toast.success(`연결 성공 (${res.data?.provider?.toUpperCase()}): ${res.data?.reply || 'OK'}`);
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'AI 연결 테스트에 실패했습니다.');
    } finally {
      setTesting(false);
    }
  };

  const handleClearKey = (p: AiProvider) => {
    setKeyInputs((prev) => ({ ...prev, [p]: '__CLEAR__' }));
    setHasKeys((prev) => ({ ...prev, [p]: false }));
    setMaskedKeys((prev) => ({ ...prev, [p]: '' }));
    toast('저장 버튼을 누르면 해당 API 키가 삭제됩니다.');
  };

  const providerModels = availableModels[provider] || FALLBACK_MODELS[provider];

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-[#1d2268] to-[#0891b2] rounded-xl flex items-center justify-center shadow-sm">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="font-semibold text-gray-900">CARE AI 어시스턴트 설정</h2>
            <p className="text-xs text-gray-500">
              독립 모바일 앱(CARE AI)용 멀티 프로바이더 게이트웨이 · 보안 승인 정책 관리
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-gray-50 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="w-4 h-4 rounded border-gray-300 text-korean-600 focus:ring-korean-500"
          />
          <span className="text-sm font-semibold text-gray-800">
            {enabled ? 'AI 서비스 활성화됨' : 'AI 서비스 비활성화'}
          </span>
        </label>
      </div>

      {loading ? (
        <div className="py-10 flex items-center justify-center text-gray-400 text-sm gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> AI 설정 불러오는 중...
        </div>
      ) : (
        <div className="space-y-5">
          {/* Provider Selector */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">AI 프로바이더 선택</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {PROVIDERS.map((p) => {
                const active = provider === p.id;
                const registered = hasKeys[p.id];
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectProvider(p.id)}
                    className={`text-left p-3.5 rounded-xl border transition-all ${
                      active
                        ? 'border-korean-600 bg-korean-50/60 ring-2 ring-korean-500/20'
                        : 'border-gray-200 hover:border-gray-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold text-sm text-gray-900">{p.name}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          registered ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        {registered ? '키 등록됨' : '미등록'}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 leading-relaxed">{p.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* API Key + Model */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/70">
            <div>
              <label className="flex items-center justify-between text-sm font-medium text-gray-700 mb-1.5">
                <span className="flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-korean-600" />
                  {PROVIDERS.find((x) => x.id === provider)?.name} API 키
                </span>
                {hasKeys[provider] && (
                  <button
                    type="button"
                    onClick={() => handleClearKey(provider)}
                    className="text-xs text-rose-600 hover:underline flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" /> 키 삭제
                  </button>
                )}
              </label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={keyInputs[provider] === '__CLEAR__' ? '' : keyInputs[provider]}
                  onChange={(e) => setKeyInputs((prev) => ({ ...prev, [provider]: e.target.value }))}
                  placeholder={
                    hasKeys[provider]
                      ? `저장됨 (${maskedKeys[provider]}) — 변경 시 새 키 입력`
                      : `${provider.toUpperCase()} API Key 입력`
                  }
                  className="w-full border border-gray-300 bg-white rounded-xl pl-3 pr-10 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-gray-500 mt-1">
                API 키는 서버 DB에만 보관되며 모바일 앱으로 절대 전송되지 않습니다.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">모델 선택 (또는 직접 입력)</label>
              <div className="flex gap-2">
                <select
                  value={providerModels.includes(model) ? model : '__custom__'}
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') setModel(e.target.value);
                  }}
                  className="border border-gray-300 bg-white rounded-xl px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
                >
                  {providerModels.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                  <option value="__custom__">직접 입력</option>
                </select>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="예: gemini-2.5-flash"
                  className="flex-1 border border-gray-300 bg-white rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
                />
              </div>
            </div>
          </div>

          {/* Custom Rules */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-semibold text-gray-700">AI 행동 규칙 (System Rules)</label>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5" /> 무단 수정 금지 정책 서버 강제 적용 중
              </span>
            </div>
            <textarea
              rows={3}
              value={customRules}
              onChange={(e) => setCustomRules(e.target.value)}
              placeholder="예: 모든 응답은 존댓말 한국어로 작성하고, 작업 실행 전 항상 대상 강아지와 보호소를 재확인하세요."
              className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
            />
          </div>

          {/* Guardrails & Quota */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-gray-100">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={requireWriteConfirm}
                onChange={(e) => setRequireWriteConfirm(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-gray-300 text-korean-600 focus:ring-korean-500"
              />
              <div>
                <span className="text-sm font-semibold text-gray-800 block">쓰기/수정 전 필수 승인</span>
                <span className="text-[11px] text-gray-500">등록·이동·병원 기록 전 승인 카드 필수</span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={requireSensitiveReadConfirm}
                onChange={(e) => setRequireSensitiveReadConfirm(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-gray-300 text-korean-600 focus:ring-korean-500"
              />
              <div>
                <span className="text-sm font-semibold text-gray-800 block">민감 조회 전 확인</span>
                <span className="text-[11px] text-gray-500">전체 통계 등 대량 조회 시 안내 강화</span>
              </div>
            </label>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">1인당 일일 질문 한도</label>
              <input
                type="number"
                min={1}
                max={500}
                value={dailyLimitPerUser}
                onChange={(e) => setDailyLimitPerUser(Number(e.target.value))}
                className="w-full border border-gray-300 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2.5 bg-korean-600 hover:bg-korean-700 text-white rounded-xl text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              AI 설정 저장
            </button>

            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="flex items-center gap-2 px-4 py-2.5 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              연결 테스트
            </button>

            <button
              type="button"
              onClick={handleToggleLogs}
              className="ml-auto flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200/70 rounded-xl transition-colors"
            >
              <History className="w-3.5 h-3.5" />
              AI 감사 로그
              {logsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Collapsible Audit Logs */}
          {logsOpen && (
            <div className="mt-3 rounded-xl border border-gray-200 overflow-hidden">
              <div className="bg-gray-50 px-4 py-2.5 flex items-center justify-between border-b border-gray-200">
                <span className="text-xs font-bold text-gray-700">최근 AI 실행 · 승인 감사 이력 (최대 100건)</span>
                <button
                  type="button"
                  onClick={loadLogs}
                  className="text-xs text-korean-600 hover:underline font-medium"
                >
                  새로고침
                </button>
              </div>
              {logsLoading ? (
                <div className="p-6 text-center text-xs text-gray-400">불러오는 중...</div>
              ) : logs.length === 0 ? (
                <div className="p-6 text-center text-xs text-gray-400">기록된 AI 활동이 없습니다.</div>
              ) : (
                <div className="max-h-72 overflow-y-auto divide-y divide-gray-100">
                  {logs.map((l) => {
                    const b = EVENT_BADGE[l.eventType] || EVENT_BADGE.CHAT;
                    return (
                      <div key={l.id} className="px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs">
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${b.cls}`}>{b.label}</span>
                        <span className="font-semibold text-gray-800">{l.userName}</span>
                        <span className="text-gray-400">({l.provider})</span>
                        <span className="text-gray-700 flex-1 min-w-[160px]">{l.summary}</span>
                        <span className="text-[11px] text-gray-400 whitespace-nowrap">
                          {new Date(l.at).toLocaleString('ko-KR')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Quick hint */}
          <div className="flex items-center gap-2 text-xs text-gray-500 pt-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
            <span>
              직원별 사용 허용 여부는 <b>권한 관리 → CARE AI 어시스턴트</b> 항목에서 개별 설정할 수 있습니다.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
