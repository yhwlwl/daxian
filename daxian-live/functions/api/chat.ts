/**
 * Cloudflare Pages Function: OpenAI-compatible LLM proxy for
 * 《笑死了大仙 · 2026 圣诞特别直播间》V4.0
 *
 * Environment variables configured in Cloudflare Pages:
 *   - LLM_API_BASE  (e.g. https://api.deepseek.com/v1 or https://dashscope.aliyuncs.com/compatible-mode/v1)
 *   - LLM_API_KEY   (secret API key)
 *   - LLM_MODEL     (e.g. deepseek-chat, qwen-turbo, gpt-4o-mini, gemini-2.0-flash)
 *
 * HARD SAFETY & PRODUCT BOUNDARIES:
 * 1. NEVER generates dialogue for Tan Daoyou or any real person (returns parse-only JSON if caller is Tan).
 * 2. NEVER fabricates real-world shared memories or modifies pre-locked game secrets.
 * 3. Enforces natural, short, conversational Chinese (strictly bans AI hype clichés & tutorial-speak).
 * 4. Always returns structured JSON; client falls back seamlessly to local engine on unconfigured/timeout/error.
 */

interface Env {
  AI?: { run(model: string, input: Record<string, unknown>): Promise<unknown> };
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
  mode: 'parse_only' | 'parse_and_reply' | 'ambient_danmaku';
  callerId?: string;
  callerName?: string;
  scenarioHint?: string;
  playerMessage: string;
  workingGuessSummary?: string;
  discoveredClues?: string[];
  probesLeft?: number;
  resolved?: boolean;
  roomContext?: string;
}

const ANTI_AI_STYLE_RULES = `语言风格硬要求（必须严格遵守）：
- 说真人口语、短句、松弛自然，像朋友聊天或真实弹幕，通常 8～28 字即可。
- 严禁使用套话和尴尬 AI 腔，禁用词：全网顶流、88万老铁、终极福利、玄学诅咒、首席测试员、量子力学、薛定谔、太极Wi-Fi、数据复盘、压力测试、小确幸、温柔治愈。
- 严禁在台词里念游戏操作说明（不要说“心里有谱就可以打字猜”“随时能改口”“点揭晓看答案”之类的话）。
- 少用感叹号和“哈哈哈哈”，不要带括号自我解释笑点。`;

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

  const external = Boolean(apiKey && apiBase && model);
  if (!external && !env.AI) {
    return jsonResponse({ ok: false, reason: 'unconfigured' }, 200);
  }

  let body: ChatProxyRequest;
  try {
    body = (await request.json()) as ChatProxyRequest;
  } catch {
    return jsonResponse({ ok: false, reason: 'bad_json' }, 400);
  }

  if (!body || !['parse_only', 'parse_and_reply', 'ambient_danmaku'].includes(body.mode)) return jsonResponse({ok:false,reason:'bad_mode'},400);
  if (body.discoveredClues && !Array.isArray(body.discoveredClues)) return jsonResponse({ok:false,reason:'bad_clues'},400);
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return jsonResponse({ok:false,reason:'bad_origin'},403);
  const playerMessage = String(body.playerMessage || '').trim().slice(0, 140);
  if (!playerMessage && body.mode !== 'ambient_danmaku') {
    return jsonResponse({ ok: false, reason: 'empty_message' }, 400);
  }

  const callerId = String(body.callerId || '');
  // HARD BOUNDARY: Never simulate Tan Daoyou or real people via AI!
  const allowReply =
    body.mode === 'parse_and_reply' && Boolean(callerId) && ['fish','skeptic','bicker','worker','traveler','veteran'].includes(callerId) && !TAN_CALLER_IDS.has(callerId);

  let systemPrompt = '';
  let userContent = `玩家（笑死了大仙）刚才说：「${playerMessage}」`;

  if (body.mode === 'ambient_danmaku') {
    systemPrompt = `你是虚构直播游戏《笑死了大仙》的普通路人弹幕生成器。
当前直播间状态：${String(body.roomContext || '圣诞夜算命直播中').slice(0, 180)}。
${ANTI_AI_STYLE_RULES}
严禁扮演“谭道友”或“笑死了大仙”，严禁编造现实回忆。
不要催主播推进剧情，不要说认识主播或见过往事。直接回应主播这句话，允许吐槽或接梗，不要机械夸奖。请生成 1～2 条真实松弛的普通观众短弹幕（每条 6～20 字），只输出合法 JSON：
{ "lines": ["弹幕1", "弹幕2"] }`;
    userContent = playerMessage
      ? `主播刚说了：「${playerMessage}」，给两条自然的路人弹幕。`
      : '生成两条自然松弛的直播间路人弹幕。';
  } else if (allowReply) {
    systemPrompt = `你是虚构互动游戏《笑死了大仙》的语义理解与虚构观众回复助手。
当前连麦观众是「${String(body.callerName || '观众').slice(0, 20)}」（ID: ${callerId}），场景：${String(
      body.scenarioHint || '连麦算卦'
    ).slice(0, 140)}。
已记录猜测：${String(body.workingGuessSummary || '无').slice(0, 120)}。
已透露线索：${(body.discoveredClues || []).slice(-5).join('；').slice(0, 260) || '暂无'}。
剩余追问次数：${typeof body.probesLeft === 'number' ? body.probesLeft : '不限'}。
是否已揭晓：${body.resolved ? '是' : '否'}。

${ANTI_AI_STYLE_RULES}

严格要求：
1. 只输出一个合法 JSON 对象，不加额外解释。
2. 严禁虚构现实回忆，严禁代替主播说话，严禁剧透或编造未在已透露线索里的谜底。
3. 准确判断玩家口语意图，即使玩家没有说“我猜”，直接说出具体判断（如“盘腿坐着”“奶白色”“热红酒”“是猫偷的”）也应识别为 direct_guess 或 revise_guess。
4. reply 仅做简短自然的口语接话（10～36 字）；若玩家是在追问具体线索或已触发锁定规则，reply 留 null 交由本地真相作答。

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
}`;
  } else {
    systemPrompt = `你是《笑死了大仙》的纯语义解析器（只提取意图和猜测槽位，不生成任何角色台词）。
当前场景：${String(body.scenarioHint || '直播间自由输入').slice(0, 140)}。
已记录猜测：${String(body.workingGuessSummary || '无').slice(0, 120)}。

严格只输出一个合法 JSON 对象（reply 必须为 null）：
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
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);

  try {
    const endpoint = apiBase.endsWith('/chat/completions')
      ? apiBase
      : `${apiBase}/chat/completions`;

    const messages = [{ role: 'system', content: systemPrompt }, { role: 'user', content: userContent }];
    let data: { response?: string; choices?: Array<{ message?: { content?: string } }> };
    if (external) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.45,
        max_tokens: 220,
        messages,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return jsonResponse({ ok: false, reason: `upstream_${res.status}` }, 200);
    }

    data = await res.json() as typeof data;
    } else {
      data = await Promise.race([
        env.AI!.run('@cf/meta/llama-3.1-8b-instruct-fast', {messages, max_tokens:220, temperature:0.55}),
        new Promise<never>((_,reject)=>controller.signal.addEventListener('abort',()=>reject(new DOMException('timeout','AbortError')),{once:true}))
      ]) as typeof data;
    }
    const content = data?.choices?.[0]?.message?.content || data?.response || '';
    const parsed = extractJsonObject(content);
    if (!parsed) {
      return jsonResponse({ ok: false, reason: 'invalid_llm_json' }, 200);
    }

    if (body.mode === 'ambient_danmaku') {
      const rawLines = Array.isArray(parsed.lines) ? parsed.lines : [];
      const lines = rawLines
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim().slice(0, 36))
        .slice(0, 2);
      return jsonResponse({ ok: true, data: { lines } }, 200);
    }

    const allowed: Record<string,string[]> = {posture:['crossleg','crossed_knee','lounging','leaning','standing'],facing:['window','lamp','front','north','south','east','west'],color:['red','green','white','blue'],activity:['sweet_potato','spin_pen','milk_tea','screenshot'],item:['coffee_potato','mulled_wine','luosifen','cat_figure','candy_tin','empty'],culprit:['roommate','self','cat']};
    const g = parsed.guesses && typeof parsed.guesses === 'object' ? parsed.guesses as Record<string,unknown> : {};
    parsed.guesses = Object.fromEntries(Object.entries(allowed).map(([k,v])=>[k,typeof g[k]==='string' && v.includes(g[k] as string)?g[k]:null]));
    if(typeof g.freeItemText==='string') (parsed.guesses as Record<string,unknown>).freeItemText=g.freeItemText.slice(0,60);
    if(!['probe_question','tentative_guess','direct_guess','revise_guess','negate_candidate','final_confirm','explicit_skip','absurd_joke','chitchat'].includes(String(parsed.intent))) delete parsed.intent;
    if(!['curious','happy','shocked','laughing','smug','neutral'].includes(String(parsed.mood))) delete parsed.mood;
    // Double-enforce zero AI dialogue for Tan callers
    if (!allowReply) {
      parsed.reply = null;
    } else if (typeof parsed.reply === 'string') {
      parsed.reply = parsed.reply.trim().slice(0, 68) || null;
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
  const configured = Boolean((env.LLM_API_KEY && env.LLM_API_BASE && env.LLM_MODEL) || env.AI);
  return jsonResponse({ ok: true, configured }, 200);
}
