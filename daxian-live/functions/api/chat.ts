/**
 * Cloudflare Pages Function: OpenAI-compatible LLM proxy for
 * 《笑死了大仙 · 2026 圣诞特别直播间》V3.0
 *
 * Environment variables configured in Cloudflare Pages:
 *   - LLM_API_BASE  (e.g. https://api.deepseek.com/v1 or https://dashscope.aliyuncs.com/compatible-mode/v1)
 *   - LLM_API_KEY   (secret API key)
 *   - LLM_MODEL     (e.g. deepseek-chat, qwen-turbo, gpt-4o-mini, gemini-2.0-flash)
 *
 * HARD SAFETY & PRODUCT BOUNDARIES:
 * 1. NEVER generates dialogue for Tan Daoyou or any real person (returns parse-only JSON if caller is Tan).
 * 2. NEVER fabricates real-world shared memories or modifies pre-locked game secrets.
 * 3. Always returns structured JSON; client falls back seamlessly to local NLU on unconfigured/timeout/error.
 */

interface Env {
  LLM_API_BASE?: string;
  LLM_API_KEY?: string;
  LLM_MODEL?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

const TAN_CALLER_IDS = new Set(['tandaoyou', 'tan_blind_test', 'tan_piggy_duel']);

interface ChatProxyRequest {
  mode: 'parse_only' | 'parse_and_reply';
  callerId?: string;
  callerName?: string;
  scenarioHint?: string;
  playerMessage: string;
  workingGuessSummary?: string;
  discoveredClues?: string[];
  probesLeft?: number;
  resolved?: boolean;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { env, request } = context;
  const apiKey = (env.LLM_API_KEY || '').trim();
  const apiBase = (env.LLM_API_BASE || '').trim().replace(/\/+$/, '');
  const model = (env.LLM_MODEL || '').trim();

  if (!apiKey || !apiBase || !model) {
    return jsonResponse({ ok: false, reason: 'unconfigured' }, 200);
  }

  let body: ChatProxyRequest;
  try {
    body = (await request.json()) as ChatProxyRequest;
  } catch {
    return jsonResponse({ ok: false, reason: 'bad_json' }, 400);
  }

  const playerMessage = String(body.playerMessage || '').trim().slice(0, 140);
  if (!playerMessage) {
    return jsonResponse({ ok: false, reason: 'empty_message' }, 400);
  }

  const callerId = String(body.callerId || '');
  // HARD BOUNDARY: Never simulate Tan Daoyou or real people via AI!
  const allowReply =
    body.mode === 'parse_and_reply' && Boolean(callerId) && !TAN_CALLER_IDS.has(callerId);

  const systemPrompt = allowReply
    ? `你是纯虚构互动喜剧游戏《笑死了大仙》的语义理解与虚拟观众回复助手。
当前连麦的纯虚构观众是「${String(body.callerName || '观众').slice(0, 20)}」（ID: ${callerId}），玩法规则：${String(
        body.scenarioHint || '趣味连麦算命'
      ).slice(0, 180)}。
当前已记录猜测：${String(body.workingGuessSummary || '无').slice(0, 120)}。
已透露线索：${(body.discoveredClues || []).slice(-5).join('；').slice(0, 260) || '暂无'}。
剩余追问次数：${typeof body.probesLeft === 'number' ? body.probesLeft : '不限'}。
是否已揭晓：${body.resolved ? '是' : '否'}。

严格要求：
1. 你必须只输出一个合法 JSON 对象，不要输出任何额外解释。
2. 严禁虚构现实世界共同回忆，严禁代替主播“大仙”说话，严禁直接剧透或编造未在已透露线索里的谜底答案！
3. 准确判断玩家口语意图，尤其是：
   - “还是改回奶白色吧” -> revise_guess（不是提问！color="white"）
   - “我猜是果茶 / 里面是奶茶” -> tentative_guess 或 direct_guess，且填入 freeItemText="果茶"
   - “抽奖有哪些奖品？” -> probe_question（绝不是最终预测！）
   - “这题不算了 / 放弃” -> explicit_skip
4. reply 仅作为当前纯虚构观众的自然口语接梗（15~55字，幽默鲜活，绝不剧透答案）；若玩家在提线索问题或已触发特定规则，reply 可留 null 让本地锁定真相精准作答。

输出 JSON 格式：
{
  "intent": "probe_question" | "tentative_guess" | "direct_guess" | "revise_guess" | "negate_candidate" | "final_confirm" | "explicit_skip" | "absurd_joke" | "chitchat",
  "guesses": {
    "posture": "crossleg" | "crossed_knee" | "lounging" | "leaning" | "standing" | null,
    "facing": "window" | "lamp" | "front" | "north" | "south" | "east" | "west" | null,
    "color": "red" | "green" | "white" | "blue" | null,
    "activity": "sweet_potato" | "spin_pen" | "milk_tea" | "screenshot" | null,
    "item": "coffee_potato" | "mulled_wine" | "luosifen" | "cat_figure" | "candy_tin" | "empty" | null,
    "freeItemText": string | null,
    "culprit": "roommate" | "self" | "cat" | null
  },
  "reply": string | null,
  "mood": "curious" | "happy" | "shocked" | "laughing" | "smug"
}`
    : `你是《笑死了大仙》游戏的纯语义解析器（只做意图和猜测槽位提取，不生成任何角色台词）。
当前场景：${String(body.scenarioHint || '直播间自由输入').slice(0, 140)}。
当前已记录猜测：${String(body.workingGuessSummary || '无').slice(0, 120)}。

严格只输出一个 JSON 对象（reply 必须为 null）：
{
  "intent": "probe_question" | "tentative_guess" | "direct_guess" | "revise_guess" | "negate_candidate" | "final_confirm" | "explicit_skip" | "absurd_joke" | "chitchat",
  "guesses": {
    "posture": "crossleg" | "crossed_knee" | "lounging" | "leaning" | "standing" | null,
    "facing": "window" | "lamp" | "front" | "north" | "south" | "east" | "west" | null,
    "color": "red" | "green" | "white" | "blue" | null,
    "activity": "sweet_potato" | "spin_pen" | "milk_tea" | "screenshot" | null,
    "item": "coffee_potato" | "mulled_wine" | "luosifen" | "cat_figure" | "candy_tin" | "empty" | null,
    "freeItemText": string | null,
    "culprit": "roommate" | "self" | "cat" | null
  },
  "reply": null
}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);

  try {
    const endpoint = apiBase.endsWith('/chat/completions')
      ? apiBase
      : `${apiBase}/chat/completions`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.45,
        max_tokens: 240,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `玩家（笑死了大仙）刚才说：「${playerMessage}」` },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return jsonResponse({ ok: false, reason: `upstream_${res.status}` }, 200);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data?.choices?.[0]?.message?.content || '';
    const parsed = extractJsonObject(content);
    if (!parsed) {
      return jsonResponse({ ok: false, reason: 'invalid_llm_json' }, 200);
    }

    // Double-enforce zero AI dialogue for Tan callers
    if (!allowReply) {
      parsed.reply = null;
    } else if (typeof parsed.reply === 'string') {
      parsed.reply = parsed.reply.trim().slice(0, 88) || null;
    }

    return jsonResponse({ ok: true, data: parsed }, 200);
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return jsonResponse({ ok: false, reason: isAbort ? 'timeout' : 'network_error' }, 200);
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  const configured = Boolean(env.LLM_API_KEY && env.LLM_API_BASE && env.LLM_MODEL);
  return jsonResponse({ ok: true, configured }, 200);
}
