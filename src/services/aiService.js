import { GoogleGenAI, Type } from '@google/genai';
import { getGuildSettings } from '../database/db.js';

const MAX_CONTEXT = 15;
const DEFAULT_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
export const DEFAULT_SYSTEM_INSTRUCTION =
  'Bạn là trợ lý Discord thân thiện, trả lời ngắn gọn, rõ ràng bằng tiếng Việt trừ khi người dùng yêu cầu ngôn ngữ khác.';

const PROVIDER_BASE_URLS = {
  openai: 'https://api.openai.com/v1',
  deepseek: 'https://api.deepseek.com/v1',
};

const PROVIDER_DEFAULT_MODELS = {
  gemini: DEFAULT_MODEL,
  openai: 'gpt-4o-mini',
  deepseek: 'deepseek-chat',
};

const PLAY_MUSIC_DECL = {
  name: 'play_music',
  description: 'Phát nhạc hoặc thêm bài hát/link nhạc vào hàng chờ Voice Channel khi người dùng yêu cầu mở, bật, hoặc phát nhạc.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: { type: Type.STRING, description: 'Tên bài hát, ca sĩ hoặc URL nhạc cần phát' },
    },
    required: ['query'],
  },
};

const channelContexts = new Map();
const geminiClients = new Map();

function getGeminiClient(apiKey) {
  const key = apiKey || process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Thiếu GEMINI_API_KEY cho nhà cung cấp Gemini.');
  if (!geminiClients.has(key)) {
    geminiClients.set(key, new GoogleGenAI({ apiKey: key }));
  }
  return geminiClients.get(key);
}

function getRuntimeAiConfig(guildId) {
  if (!guildId) {
    return {
      provider: 'gemini',
      model: DEFAULT_MODEL,
      systemPrompt: DEFAULT_SYSTEM_INSTRUCTION,
      baseUrl: null,
      apiKey: process.env.GEMINI_API_KEY || null,
    };
  }
  const s = getGuildSettings(guildId);
  const provider = s.ai_provider || 'gemini';
  return {
    provider,
    model: s.ai_model?.trim() || PROVIDER_DEFAULT_MODELS[provider] || DEFAULT_MODEL,
    systemPrompt: s.ai_system_prompt?.trim() || DEFAULT_SYSTEM_INSTRUCTION,
    baseUrl: (s.ai_base_url?.trim() || PROVIDER_BASE_URLS[provider] || '').replace(/\/+$/, ''),
    apiKey: s.ai_api_key?.trim() || (provider === 'gemini' ? process.env.GEMINI_API_KEY : null),
  };
}

function pushContext(channelId, role, text) {
  const history = channelContexts.get(channelId) ?? [];
  history.push({ role, parts: [{ text }] });
  if (history.length > MAX_CONTEXT) {
    history.splice(0, history.length - MAX_CONTEXT);
  }
  channelContexts.set(channelId, history);
  return history;
}

export function getChannelContext(channelId) {
  return channelContexts.get(channelId) ?? [];
}

export function getContextChannelCount() {
  return channelContexts.size;
}

export function clearAllContexts() {
  const count = channelContexts.size;
  channelContexts.clear();
  return count;
}

export function splitDiscordMessage(text, max = 1950) {
  if (!text) return ['(Không có phản hồi)'];
  const chunks = [];
  for (let i = 0; i < text.length; i += max) {
    chunks.push(text.slice(i, i + max));
  }
  return chunks;
}

export async function callOpenAICompatible(contents, enableMusicTool, cfg, fetchFn = fetch) {
  if (!cfg.baseUrl) throw new Error('Thiếu Base URL cho nhà cung cấp AI tùy chỉnh.');
  if (!cfg.apiKey) throw new Error(`Thiếu API Key cho nhà cung cấp ${cfg.provider}.`);

  const messages = [
    { role: 'system', content: cfg.systemPrompt },
    ...contents.map((c) => ({
      role: c.role === 'model' ? 'assistant' : 'user',
      content: c.parts.map((p) => p.text).join('\n'),
    })),
  ];

  const body = { model: cfg.model, messages };
  if (enableMusicTool) {
    body.tools = [
      {
        type: 'function',
        function: {
          name: PLAY_MUSIC_DECL.name,
          description: PLAY_MUSIC_DECL.description,
          parameters: {
            type: 'object',
            properties: { query: { type: 'string', description: PLAY_MUSIC_DECL.parameters.properties.query.description } },
            required: ['query'],
          },
        },
      },
    ];
  }

  const res = await fetchFn(`${cfg.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error?.message || `AI API error ${res.status}`);
  }

  const msg = data.choices?.[0]?.message;
  const toolCall = msg?.tool_calls?.find((t) => t.function?.name === 'play_music');
  if (toolCall) {
    let args = {};
    try {
      args = JSON.parse(toolCall.function.arguments || '{}');
    } catch {
      args = {};
    }
    if (args.query) return { functionCall: { name: 'play_music', args } };
  }
  return { text: msg?.content?.trim() || 'Mình chưa thể tạo câu trả lời lúc này.' };
}

async function defaultGenerate(contents, tools, opts = {}) {
  const cfg = getRuntimeAiConfig(opts.guildId);
  if (cfg.provider !== 'gemini') {
    return callOpenAICompatible(contents, Boolean(tools), cfg, opts.fetchFn);
  }

  const res = await getGeminiClient(cfg.apiKey).models.generateContent({
    model: cfg.model,
    contents,
    config: {
      systemInstruction: cfg.systemPrompt,
      ...(tools ? { tools } : {}),
    },
  });
  const call = res.functionCalls?.find((c) => c.name === 'play_music' && c.args?.query);
  if (call) return { functionCall: { name: call.name, args: call.args } };
  return { text: res.text?.trim() || 'Mình chưa thể tạo câu trả lời lúc này.' };
}

export async function askInChannel(channelId, authorName, prompt, generateOrOpts = defaultGenerate) {
  const opts = typeof generateOrOpts === 'function' ? { generateFn: generateOrOpts } : generateOrOpts;
  const generateFn = opts.generateFn ?? defaultGenerate;
  const tools = opts.onPlayMusic ? [{ functionDeclarations: [PLAY_MUSIC_DECL] }] : undefined;

  const history = channelContexts.get(channelId) ?? [];
  const userTurn = { role: 'user', parts: [{ text: `${authorName}: ${prompt}` }] };
  // Include at most 15 recent messages total in the request window
  const contents = [...history, userTurn].slice(-MAX_CONTEXT);

  const result = await generateFn(contents, tools, opts);
  let reply;
  if (typeof result === 'string') {
    reply = result;
  } else if (result?.functionCall?.name === 'play_music' && opts.onPlayMusic) {
    reply = await opts.onPlayMusic(String(result.functionCall.args.query));
  } else {
    reply = result?.text || 'Mình chưa thể tạo câu trả lời lúc này.';
  }

  pushContext(channelId, 'user', `${authorName}: ${prompt}`);
  pushContext(channelId, 'model', reply);
  return reply;
}

export async function askPrompt(prompt, generateOrOpts = defaultGenerate) {
  const opts = typeof generateOrOpts === 'function' ? { generateFn: generateOrOpts } : generateOrOpts;
  const generateFn = opts.generateFn ?? defaultGenerate;
  const out = await generateFn([{ role: 'user', parts: [{ text: prompt }] }], undefined, opts);
  return typeof out === 'string' ? out : out.text;
}

export async function summarizeMessages(messages, generateOrOpts = defaultGenerate) {
  const formatted = messages
    .filter((m) => m.content?.trim())
    .map((m) => `${m.author?.username || 'User'}: ${m.content.trim()}`)
    .join('\n');

  if (!formatted) return 'Không có tin nhắn văn bản nào để tóm tắt.';

  const prompt = `Hãy tóm tắt ngắn gọn các ý chính từ đoạn hội thoại Discord sau thành các gạch đầu dòng rõ ràng:\n\n${formatted}`;
  return askPrompt(prompt, generateOrOpts);
}
