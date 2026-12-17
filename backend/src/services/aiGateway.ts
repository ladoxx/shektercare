import { v4 as uuidv4 } from 'uuid';

export type AiProvider = 'gemini' | 'openai' | 'openrouter' | 'deepseek';

export interface AiImageInput {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
  base64: string;
}

export interface AiToolSchema {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface AiToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface AiMessage {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  images?: AiImageInput[];
  toolCalls?: AiToolCall[];
  toolCallId?: string;
  toolName?: string;
}

export interface AiGatewayRequest {
  provider: AiProvider;
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: AiMessage[];
  tools?: AiToolSchema[];
  temperature?: number;
  maxTokens?: number;
}

export interface AiGatewayResponse {
  text: string;
  toolCalls: AiToolCall[];
  warnings: string[];
  usage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
}

export const DEFAULT_MODELS: Record<AiProvider, string[]> = {
  gemini: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
  openrouter: [
    'google/gemini-2.5-flash',
    'openai/gpt-4o-mini',
    'anthropic/claude-3.5-sonnet',
    'deepseek/deepseek-chat-v3-0324',
  ],
  deepseek: ['deepseek-chat', 'deepseek-reasoner'],
};

function normalizeHttpError(status: number, raw: string): Error {
  if (status === 401 || status === 403) {
    return new Error('AI API 키가 유효하지 않거나 권한이 없습니다.');
  }
  if (status === 429) {
    return new Error('AI API 요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.');
  }
  const clean = raw.replace(/Bearer\s+\S+/gi, '[REDACTED]').slice(0, 260);
  return new Error(`AI 서버 오류 (HTTP ${status}): ${clean}`);
}

async function callGemini(req: AiGatewayRequest): Promise<AiGatewayResponse> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(req.model)}:generateContent`;

  const contents = req.messages.map((m) => {
    if (m.role === 'tool') {
      let parsed: unknown = { result: m.content };
      try {
        parsed = { result: JSON.parse(m.content) };
      } catch {
        parsed = { result: m.content };
      }
      return {
        role: 'user',
        parts: [
          {
            functionResponse: {
              name: m.toolName || 'tool',
              response: parsed,
            },
          },
        ],
      };
    }

    if (m.role === 'assistant') {
      const parts: any[] = [];
      if (m.content) parts.push({ text: m.content });
      if (m.toolCalls?.length) {
        for (const tc of m.toolCalls) {
          parts.push({ functionCall: { name: tc.name, args: tc.arguments } });
        }
      }
      return { role: 'model', parts: parts.length ? parts : [{ text: '' }] };
    }

    const parts: any[] = [];
    if (m.content) parts.push({ text: m.content });
    if (m.images?.length) {
      for (const img of m.images) {
        parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
      }
    }
    return { role: 'user', parts: parts.length ? parts : [{ text: '' }] };
  });

  const body: any = {
    systemInstruction: { parts: [{ text: req.systemPrompt }] },
    contents,
    generationConfig: {
      temperature: req.temperature ?? 0.2,
      maxOutputTokens: req.maxTokens ?? 2048,
    },
  };

  if (req.tools?.length) {
    body.tools = [{ functionDeclarations: req.tools }];
    body.toolConfig = { functionCallingConfig: { mode: 'AUTO' } };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': req.apiKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    throw normalizeHttpError(res.status, await res.text().catch(() => ''));
  }

  const data: any = await res.json();
  const parts: any[] = data?.candidates?.[0]?.content?.parts || [];
  const text = parts
    .filter((p) => typeof p.text === 'string')
    .map((p) => p.text)
    .join('\n')
    .trim();

  const toolCalls: AiToolCall[] = parts
    .filter((p) => p.functionCall)
    .map((p) => ({
      id: `gemini_${uuidv4()}`,
      name: String(p.functionCall.name),
      arguments: (p.functionCall.args && typeof p.functionCall.args === 'object') ? p.functionCall.args : {},
    }));

  return {
    text,
    toolCalls,
    warnings: [],
    usage: data?.usageMetadata
      ? {
          promptTokens: data.usageMetadata.promptTokenCount,
          completionTokens: data.usageMetadata.candidatesTokenCount,
          totalTokens: data.usageMetadata.totalTokenCount,
        }
      : undefined,
  };
}

async function callOpenAiCompatible(req: AiGatewayRequest): Promise<AiGatewayResponse> {
  const warnings: string[] = [];
  const endpoint =
    req.provider === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : req.provider === 'deepseek'
      ? 'https://api.deepseek.com/chat/completions'
      : 'https://api.openai.com/v1/chat/completions';

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${req.apiKey}`,
  };
  if (req.provider === 'openrouter') {
    headers['HTTP-Referer'] = process.env.FRONTEND_URL || 'https://carekorea.cloud';
    headers['X-Title'] = 'CARE Shelter AI';
  }

  const formattedMessages: any[] = [{ role: 'system', content: req.systemPrompt }];

  for (const m of req.messages) {
    if (m.role === 'tool') {
      formattedMessages.push({
        role: 'tool',
        tool_call_id: m.toolCallId || 'tool_call',
        content: m.content,
      });
      continue;
    }

    if (m.role === 'assistant') {
      const msg: any = { role: 'assistant', content: m.content || null };
      if (m.toolCalls?.length) {
        msg.tool_calls = m.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.arguments || {}),
          },
        }));
      }
      formattedMessages.push(msg);
      continue;
    }

    if (m.images?.length) {
      if (req.provider === 'deepseek') {
        warnings.push(
          'DeepSeek 모델은 사진 분석(Vision)을 지원하지 않습니다. 영수증·검사지 스캔은 Gemini, OpenAI 또는 OpenRouter를 사용해 주세요.'
        );
        formattedMessages.push({
          role: 'user',
          content: `${m.content}\n[참고: 사용자가 이미지를 첨부했으나 현재 모델(DeepSeek)은 이미지를 볼 수 없습니다.]`,
        });
      } else {
        const contentParts: any[] = [];
        if (m.content) contentParts.push({ type: 'text', text: m.content });
        for (const img of m.images) {
          contentParts.push({
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.base64}` },
          });
        }
        formattedMessages.push({ role: 'user', content: contentParts });
      }
    } else {
      formattedMessages.push({ role: 'user', content: m.content });
    }
  }

  const body: any = {
    model: req.model,
    messages: formattedMessages,
    max_tokens: req.maxTokens ?? 2048,
  };

  if (!(req.provider === 'deepseek' && req.model === 'deepseek-reasoner')) {
    body.temperature = req.temperature ?? 0.2;
  }

  if (req.tools?.length && !(req.provider === 'deepseek' && req.model === 'deepseek-reasoner')) {
    body.tools = req.tools.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }));
    body.tool_choice = 'auto';
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    throw normalizeHttpError(res.status, await res.text().catch(() => ''));
  }

  const data: any = await res.json();
  const choice = data?.choices?.[0]?.message || {};
  const text = typeof choice.content === 'string' ? choice.content.trim() : '';

  const toolCalls: AiToolCall[] = Array.isArray(choice.tool_calls)
    ? choice.tool_calls.map((tc: any) => {
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(tc.function?.arguments || '{}');
        } catch {
          parsedArgs = {};
        }
        return {
          id: String(tc.id || `tc_${uuidv4()}`),
          name: String(tc.function?.name || ''),
          arguments: parsedArgs,
        };
      })
    : [];

  return {
    text,
    toolCalls,
    warnings,
    usage: data?.usage
      ? {
          promptTokens: data.usage.prompt_tokens,
          completionTokens: data.usage.completion_tokens,
          totalTokens: data.usage.total_tokens,
        }
      : undefined,
  };
}

export async function invokeAiGateway(req: AiGatewayRequest): Promise<AiGatewayResponse> {
  try {
    if (req.provider === 'gemini') {
      return await callGemini(req);
    }
    return await callOpenAiCompatible(req);
  } catch (err: any) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw new Error('AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.');
    }
    throw err;
  }
}
