// Combat simulation and controls adapted from the supplied v0.6 prototype.
import markup from './snowball.html?raw';
import style from './snowball.css?inline';
export function snowball(container, previous, host, save, done) {
  const abort = new AbortController(),
    signal = abort.signal;
  const shell = document.createElement('div');
  shell.className = 'alpine-duel';
  container.appendChild(shell);
  const root = shell.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>' + style + '</style>' + markup;
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const sound = (id) => host.score?.(id);
  const $ = (id) => root.getElementById(id),
    cv = $('game'),
    c = cv.getContext('2d'),
    W = 360,
    H = 410,
    B = { l: 20, r: 340, t: 78, b: 390 },
    TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
    len = (x, y) => Math.hypot(x, y),
    dist = (a, b) => len(a.x - b.x, a.y - b.y),
    unit = (x, y) => {
      let d = len(x, y);
      return d > 1e-5 ? [x / d, y / d] : [0, 0];
    },
    rand = (a, b) => a + Math.random() * (b - a);
  let P,
    E,
    walls = [],
    shots = [],
    fx = [],
    marks = [],
    pig,
    clock = 45,
    score = [0, 0],
    round = 1,
    mode = 'intro',
    level = previous || 'normal',
    last = 0,
    now = 0,
    eventUntil = 0,
    sudden = false,
    held = null,
    mouseAim = null,
    move = { x: 0, y: 0 },
    keys = {},
    ai = {};
  let stats = { shots: 0, hits: 0, parries: 0 },
    hudTimer = 0;
  const resetPads = [];
  let time = 0,
    leaveAt = 0,
    raf = 0,
    winner = null;
  const levels = {
    easy: {
      reaction: 0.78,
      err: 0.36,
      think: 0.4,
      dodge: 0.12,
      speed: 86,
      playerAmmo: 7,
      playerReload: 0.85,
      pileReload: 0.35,
      fireDelay: 0.48,
    },
    normal: {
      reaction: 0.36,
      err: 0.115,
      think: 0.22,
      dodge: 0.63,
      speed: 105,
      playerAmmo: 5,
      playerReload: 1.2,
      pileReload: 0.5,
      fireDelay: 0,
    },
    hard: {
      reaction: 0.23,
      err: 0.065,
      think: 0.16,
      dodge: 0.85,
      speed: 114,
      playerAmmo: 4,
      playerReload: 1.5,
      pileReload: 0.6,
      fireDelay: 0,
    },
  };
  function actor(x, y, kind) {
    const maxAmmo = kind === 'p' ? levels[level].playerAmmo : 3;
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      kind,
      r: 12,
      hp: 4,
      ammo: maxAmmo,
      maxAmmo,
      reload: 0,
      cd: 0,
      dashCd: 0,
      dashT: 0,
      inv: 0,
      face: kind === 'p' ? -Math.PI / 2 : Math.PI / 2,
      hit: 0,
      charge: 0,
      giantUsed: false,
    };
  }
  function resetRound() {
    $('message').classList.remove('result');
    winner = null;
    $('event').classList.remove('show');
    resetInput();
    P = actor(180, 348, 'p');
    E = actor(180, 119, 'e');
    walls = [
      [99, 153, 54, 22, 3, 25],
      [261, 304, 54, 22, 3, 25],
      [260, 162, 40, 17, 2, 16],
      [101, 292, 40, 17, 2, 16],
    ].map(([x, y, w, h, hp, z]) => ({ x, y, w, h, hp, max: hp, z }));
    shots = [];
    fx = [];
    marks = [];
    pig = { x: 315, y: 345, t: 0, target: { x: 310, y: 110 } };
    clock = 45;
    sudden = false;
    held = null;
    mouseAim = null;
    move = { x: 0, y: 0 };
    keys = {};
    ai = {
      think: 0,
      dir: [0, 0],
      fire: rand(0.7, 1.1),
      wind: 0,
      target: null,
      giant: 0,
      giantDir: null,
      seen: [],
      dodgeCheck: 0,
    };
    eventUntil = 0;
    updateHUD();
  }
  function show(title, body, buttons, select = false) {
    resetInput();
    mode = mode === 'play' ? 'pause' : mode;
    $('message').hidden = false;
    $('panel').innerHTML =
      '<h2>' +
      title +
      '</h2><p>' +
      body +
      '</p>' +
      (select
        ? '<select id="difficulty"><option value="easy">休闲 · 7枚雪球 · 更易上手</option><option value="normal" selected>标准 · 5枚雪球</option><option value="hard">大师 · 4枚雪球</option></select>'
        : '') +
      buttons
        .map(
          (b, i) => '<button id="opt' + i + '" class="' + (i ? 'secondary' : '') + '">' + b[0] + '</button>',
        )
        .join('');
    if (select) {
      $('difficulty').value = level;
      $('difficulty').onchange = () => {
        level = $('difficulty').value;
        resetRound();
        save(level);
      };
    }
    buttons.forEach(
      (b, i) =>
        ($('opt' + i).onclick = () => {
          if (select) level = $('difficulty').value;
          b[1]();
        }),
    );
  }
  function startMatch() {
    save(level);
    score = [0, 0];
    round = 1;
    stats = { shots: 0, hits: 0, parries: 0 };
    resetRound();
    play();
    toast('谭企鹅：先说好，本企鹅是专业的。', 2.8);
  }
  function play() {
    sound('duel');
    resetInput();
    mode = 'play';
    $('message').hidden = true;
    last = performance.now();
  }
  const touchPlay = () => globalThis.navigator?.maxTouchPoints > 0 || globalThis.matchMedia?.('(pointer: coarse)').matches;
  function intro() {
    sound('quiet');
    score = [0, 0];
    round = 1;
    resetRound();
    mode = 'intro';
    show(
      '雪山对决',
      '谭企鹅：到木屋啦！进门前，比场雪仗？<br>三局两胜，打完一起进屋烤火。<br>' +
        (touchPlay() ? '左手移动，右手轻点投球、拖动瞄准。' : '方向键或 WASD 移动，鼠标投球，空格闪避。') +
        '<br>按住蓄满再松手，用两枚雪球越墙高抛。',
      [['开始打雪仗', startMatch]],
      true,
    );
  }
  function toast(s, sec = 2) {
    $('event').textContent = s;
    $('event').classList.add('show');
    eventUntil = now + sec;
  }
  function finish(w) {
    if (mode !== 'play') return;
    held = null;
    mouseAim = null;
    move = { x: 0, y: 0 };
    if (w === -1) {
      mode = 'round';
      show('这局打平了', '俩人谁也不肯认输。', [
        [
          '再打一局',
          () => {
            resetRound();
            play();
          },
        ],
      ]);
      return;
    }
    $('event').classList.remove('show');
    shots = [];
    winner = w === 0 ? P : E;
    score[w]++;
    updateHUD();
    let match = score[w] >= 2;
    mode = match ? 'end' : 'round';
    sound('score');
    if (match) {
      sound('quiet');
      $('message').classList.add('result');
      show(
        w === 0 ? '大仙赢了！' : '谭企鹅赢了！',
        score.join(' ∶ ') +
          '<br>' +
          (w === 0 ? '谭企鹅：刚才那场……算热身行吗？' : '谭企鹅：看吧，专业的！') +
          '<br>风大了，回木屋烤烤火吧。',
        [
          [
            '一起回木屋',
            () => {
              if (mode !== 'end') return;
              mode = 'leaving';
              leaveAt = time;
              $('message').hidden = true;
              $('reset').disabled = true;
              dust(P.x, P.y - 10);
              dust(E.x, E.y - 10);
            },
          ],
          ['再打一场', intro],
        ],
      );
    } else {
      leaveAt = time;
      toast(w === 0 ? '大仙拿下一局！谭企鹅：刚才是热身。' : '谭企鹅拿下一局！承让承让。', 2);
    }
  }
  function blocked(x, y, r = 12) {
    if (x - r < B.l || x + r > B.r || y - r < B.t || y + r > B.b) return true;
    return walls.some((w) => w.hp > 0 && Math.abs(x - w.x) < w.w / 2 + r && Math.abs(y - w.y) < w.h / 2 + r);
  }
  function onIce(a) {
    return ((a.x - 180) / 49) ** 2 + ((a.y - 228) / 35) ** 2 < 1;
  }
  function atPile(a) {
    return [
      { x: 44, y: 228 },
      { x: 316, y: 228 },
    ].some((p) => dist(a, p) < 28);
  }
  function dust(x, y, col = '#fff', n = 10) {
    for (let i = 0; i < n; i++)
      fx.push({
        x,
        y,
        vx: rand(-64, 64),
        vy: rand(-75, 25),
        t: rand(0.2, 0.5),
        max: 0.5,
        col,
        r: rand(1.5, 4),
      });
  }
  function aimVec(a, b) {
    return unit(b.x - a.x, b.y - a.y);
  }
  function fire(a, dx, dy, high = false, ref = false, throwRange = 215) {
    if (mode !== 'play' || (!ref && (a.cd > 0 || a.ammo < (high ? 2 : 1) || a.dashT > 0))) return false;
    [dx, dy] = unit(dx, dy);
    if (!dx && !dy) return false;
    let power = a === P && high,
      speed = high ? (power ? 265 : 170) : 285,
      range = high ? clamp(throwRange, power ? 24 : 85, power ? 310 : 245) : 260;
    let s = {
      x: a.x + dx * 17,
      y: a.y + dy * 17,
      vx: dx * speed,
      vy: dy * speed,
      z: high ? 13 : 12,
      age: 0,
      life: range / speed,
      high,
      power,
      owner: a.kind,
      ref,
      trail: [],
    };
    a.thrown = now;
    sound(ref ? 'parry' : high ? 'heavy' : 'throw');
    shots.push(s);
    if (!ref) {
      a.ammo -= high ? 2 : 1;
      a.cd = high ? 0.85 : 0.46;
      if (a === P) stats.shots++;
    }
    a.face = Math.atan2(dy, dx);
    dust(a.x + dx * 14, a.y + dy * 14, ref ? '#ffe19b' : '#fff', 4);
    return true;
  }
  function assistTarget(high = false) {
    const speed = high ? 265 : 285,
      k = { easy: 0.85, normal: 0.68, hard: 0.45 }[level],
      t = clamp((dist(P, E) - 17) / speed, 0, 0.85);
    return {
      x: clamp(E.x + E.vx * t * k, B.l + 8, B.r - 8),
      y: clamp(E.y + E.vy * t * k, B.t + 8, B.b - 8),
    };
  }
  function assistedAim(h, high = false) {
    const target = assistTarget(high),
      [ax, ay] = aimVec(P, target);
    if (!h.manual || len(h.dx, h.dy) < 0.18) return { dx: ax, dy: ay, auto: true };
    const [mx, my] = unit(h.dx, h.dy),
      angle = Math.atan2(my, mx),
      delta = Math.atan2(Math.sin(Math.atan2(ay, ax) - angle), Math.cos(Math.atan2(ay, ax) - angle));
    const cone = ({ easy: 32, normal: 24, hard: 15 }[level] * Math.PI) / 180,
      weight = { easy: 0.7, normal: 0.5, hard: 0.3 }[level];
    const correction = Math.abs(delta) < cone ? delta * weight * (1 - Math.abs(delta) / cone) : 0;
    return {
      dx: Math.cos(angle + correction),
      dy: Math.sin(angle + correction),
      auto: false,
    };
  }
  function chargeAim(h) {
    let dx = h.dx,
      dy = h.dy,
      d = len(dx, dy),
      tx,
      ty;
    if (!h.manual || d < 0.18) {
      const t = assistTarget(true);
      tx = t.x;
      ty = t.y;
    } else if (h.point) {
      tx = h.point.x;
      ty = h.point.y;
    } else {
      const a = assistedAim(h, true);
      dx = a.dx;
      dy = a.dy;
      let range = 55 + 255 * clamp(d, 0, 1);
      tx = P.x + dx * range;
      ty = P.y + dy * range;
    }
    tx = clamp(tx, B.l + 8, B.r - 8);
    ty = clamp(ty, B.t + 8, B.b - 8);
    let range = clamp(dist(P, { x: tx, y: ty }) - 17, 24, 310);
    [dx, dy] = unit(tx - P.x, ty - P.y);
    return {
      dx,
      dy,
      range,
      x: P.x + dx * (range + 17),
      y: P.y + dy * (range + 17),
    };
  }
  function toss() {
    if (!held) return;
    const h = held;
    held = null;
    if (mode !== 'play') return;
    if (P.ammo === 0 || (now - h.t >= 0.38 && P.ammo < 2)) {
      toast('雪球不够啦，去两侧雪堆补给', 1);
      return;
    }
    if (now - h.t >= 0.38 && P.ammo >= 2) {
      const a = chargeAim(h);
      if (fire(P, a.dx, a.dy, true, false, a.range)) toast('大仙：大雪球！', 0.75);
      return;
    }
    const a = assistedAim(h);
    fire(P, a.dx, a.dy);
  }
  function dash(a, dx, dy) {
    if (mode !== 'play' || a.dashCd > 0 || a.dashT > 0) return;
    [dx, dy] = unit(dx, dy);
    if (!dx && !dy) {
      dx = Math.cos(a.face);
      dy = Math.sin(a.face);
    }
    sound('dash');
    a.dashCd = 3.1;
    a.dashT = 0.2;
    a.ddx = dx;
    a.ddy = dy;
    let incoming = shots.find(
      (s) =>
        s.owner !== a.kind &&
        s.z < 30 &&
        dist(s, a) < 48 &&
        (a.x - s.x) * s.vx + (a.y - s.y) * s.vy > 0 &&
        Math.abs((a.x - s.x) * s.vy - (a.y - s.y) * s.vx) / len(s.vx, s.vy) < 22,
    );
    if (incoming && a === P) {
      incoming.dead = true;
      let v = aimVec(P, E);
      fire(P, ...v, false, true);
      stats.parries++;
      dust(a.x, a.y, '#ffdb80', 22);
      toast('金光反弹！', 1.2);
    } else dust(a.x, a.y, '#e7f4ff', 12);
  }
  function hurt(a, n = 1) {
    if (a.inv > 0 || a.dashT > 0 || mode !== 'play') return false;
    a.hp = Math.max(0, a.hp - n);
    sound('hit');
    a.inv = 0.65;
    a.hit = 0.35;
    dust(a.x, a.y, '#fff', 18);
    if (a === E) stats.hits++;
    if (n === 2) toast(a === E ? '大雪球正中！双倍伤害！' : '巨型雪球命中！');
    if (!a.hp || sudden) finish(a === P ? 1 : 0);
    return true;
  }
  function stepActor(a, dx, dy, dt, speed) {
    a.cd = Math.max(0, a.cd - dt);
    a.inv = Math.max(0, a.inv - dt);
    a.hit = Math.max(0, a.hit - dt);
    a.dashCd = Math.max(0, a.dashCd - dt);
    a.charge = Math.max(0, a.charge - dt);
    if (a.ammo < a.maxAmmo) {
      a.reload += dt;
      const cfg = levels[level],
        interval = a === P ? (atPile(a) ? cfg.pileReload : cfg.playerReload) : atPile(a) ? 0.7 : 1.8;
      if (a.reload >= interval) {
        a.ammo = Math.min(a.maxAmmo, a.ammo + 1);
        a.reload = 0;
      }
    } else a.reload = 0;
    if (a.dashT > 0) {
      a.dashT = Math.max(0, a.dashT - dt);
      dx = a.ddx;
      dy = a.ddy;
      speed = 365;
    } else {
      if (len(dx, dy) > 0.1) a.face = Math.atan2(dy, dx);
      if (onIce(a)) speed *= 1.34;
      if (a === P && held) speed *= 0.94;
      if (a === E && ai.wind > 0) speed *= 0.65;
    }
    let f = onIce(a) && !a.dashT ? Math.min(1, dt * 4.7) : Math.min(1, dt * 17);
    a.vx += (dx * speed - a.vx) * f;
    a.vy += (dy * speed - a.vy) * f;
    let x = a.x + a.vx * dt,
      y = a.y + a.vy * dt;
    if (!blocked(x, a.y, a.r)) a.x = x;
    else a.vx = 0;
    if (!blocked(a.x, y, a.r)) a.y = y;
    else a.vy = 0;
    if (len(a.vx, a.vy) > 60 && Math.random() < 0.14) {
      marks.push({ x: a.x, y: a.y + 5, t: 3 });
      if (marks.length > 80) marks.shift();
    }
  }
  function wallBetween(a, b, high = false) {
    let n = Math.ceil(dist(a, b) / 8);
    for (let i = 1; i < n; i++) {
      let x = a.x + ((b.x - a.x) * i) / n,
        y = a.y + ((b.y - a.y) * i) / n;
      if (
        walls.some(
          (w) =>
            w.hp > 0 &&
            (!high || w.z > 20) &&
            Math.abs(x - w.x) < w.w / 2 + 3 &&
            Math.abs(y - w.y) < w.h / 2 + 3,
        )
      )
        return true;
    }
    return false;
  }
  function aiStep(dt) {
    let cfg = levels[level];
    ai.think -= dt;
    ai.fire -= dt;
    ai.dodgeCheck -= dt;
    ai.seen.push({ x: P.x, y: P.y, vx: P.vx, vy: P.vy, t: now });
    while (ai.seen.length > 1 && ai.seen[1].t < now - cfg.reaction) ai.seen.shift();
    let seen = ai.seen[0] || P;
    let [ux, uy] = aimVec(E, seen),
      d = dist(E, seen);
    if (ai.giant > 0) {
      ai.giant -= dt;
      if (ai.giant > 0.0) return [0, 0];
      let [gx, gy] = aimVec(E, seen);
      shots.push({
        x: E.x + gx * 20,
        y: E.y + gy * 20,
        vx: gx * 170,
        vy: gy * 170,
        z: 9,
        age: 0,
        life: 2.1,
        high: false,
        owner: 'e',
        giant: true,
        trail: [],
      });
      toast('谭企鹅：接我这招！', 1.2);
      return [gx, gy];
    }
    if (ai.wind > 0) {
      ai.wind -= dt;
      if (ai.wind <= 0) {
        let v = ai.target;
        fire(E, v.x, v.y, v.high, false, v.range);
        ai.fire = rand(0.38, 0.75) + cfg.reaction + cfg.fireDelay;
        ai.target = null;
      }
    }
    if (ai.dodgeCheck <= 0) {
      ai.dodgeCheck = cfg.reaction;
      let threat = shots.find(
        (s) =>
          s.owner === 'p' &&
          dist(s, E) < (s.high ? 64 : 83) &&
          (E.x - s.x) * s.vx + (E.y - s.y) * s.vy > 0 &&
          Math.abs((E.x - s.x) * s.vy - (E.y - s.y) * s.vx) / len(s.vx, s.vy) < 22,
      );
      if (threat && E.dashCd <= 0 && Math.random() < cfg.dodge) {
        let [x, y] = unit(-threat.vy, threat.vx);
        if (blocked(E.x + x * 50, E.y + y * 50)) {
          x = -x;
          y = -y;
        }
        dash(E, x, y);
      }
    }
    if (
      level !== 'easy' &&
      round >= 2 &&
      E.hp <= 2 &&
      !E.giantUsed &&
      d > 75 &&
      d < 210 &&
      !wallBetween(E, seen) &&
      Math.random() < dt * 0.65 &&
      ai.wind <= 0
    ) {
      E.giantUsed = true;
      ai.giant = 1.45;
      toast('谭企鹅正在滚大雪球！打断它！', 1.6);
      return [0, 0];
    }
    if (ai.fire <= 0 && ai.wind <= 0 && E.ammo > 0 && d < 260) {
      let cover = wallBetween(E, seen),
        hi = cover && E.ammo >= 2 && !wallBetween(E, seen, true);
      if (!cover || hi) {
        let t = d / (hi ? 170 : 285);
        let [x, y] = unit(seen.x + seen.vx * t * 0.64 - E.x, seen.y + seen.vy * t * 0.64 - E.y);
        let ang = Math.atan2(y, x) + rand(-cfg.err, cfg.err);
        ai.target = {
          x: Math.cos(ang),
          y: Math.sin(ang),
          high: hi,
          range: d + rand(-12, 12),
        };
        ai.wind = hi ? 0.65 : rand(0.18, 0.32);
        E.charge = ai.wind;
      } else ai.fire = 0.18;
    }
    if (ai.think <= 0) {
      ai.think = cfg.think;
      let best = -1e9,
        bv = [0, 0];
      for (let i = 0; i < 16; i++) {
        let ang = (i * TAU) / 16,
          x = Math.cos(ang),
          y = Math.sin(ang),
          nx = E.x + x * 42,
          ny = E.y + y * 42;
        if (blocked(nx, ny, 13) || blocked(E.x + x * 18, E.y + y * 18, 13)) continue;
        let q = { x: nx, y: ny },
          dd = dist(q, seen);
        let val =
          -Math.abs(dd - (E.ammo === 0 ? 185 : 135)) * 0.58 +
          (wallBetween(q, seen) ? -10 : 19) +
          rand(-12, 12);
        if (E.ammo <= 1) val += 30 - Math.min(dist(q, { x: 44, y: 228 }), dist(q, { x: 316, y: 228 })) * 0.21;
        for (let s of shots)
          if (s.owner === 'p') {
            let future = { x: s.x + s.vx * 0.22, y: s.y + s.vy * 0.22 };
            if (dist(q, future) < 36) val -= 65;
          }
        val += 10 * (x * ai.dir[0] + y * ai.dir[1]);
        if (val > best) {
          best = val;
          bv = [x, y];
        }
      }
      ai.dir = bv;
    }
    return ai.dir;
  }
  function update(dt) {
    now += dt;
    if (eventUntil && now > eventUntil) {
      $('event').classList.remove('show');
      eventUntil = 0;
    }
    let x = move.x,
      y = move.y;
    if (keys.KeyA || keys.ArrowLeft) x -= 1;
    if (keys.KeyD || keys.ArrowRight) x += 1;
    if (keys.KeyW || keys.ArrowUp) y -= 1;
    if (keys.KeyS || keys.ArrowDown) y += 1;
    if (len(x, y) > 1) [x, y] = unit(x, y);
    stepActor(P, x, y, dt, 112);
    let [ex, ey] = aiStep(dt);
    stepActor(E, ex, ey, dt, levels[level].speed);
    for (let s of shots) {
      if (s.dead) continue;
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z = s.high
        ? 13 + (s.power ? 110 : 73) * Math.sin(Math.PI * clamp(s.age / s.life, 0, 1))
        : s.giant
          ? 11
          : 12;
      s.trail.push({ x: s.x, y: s.y - s.z });
      if (s.trail.length > 6) s.trail.shift();
      let r = s.giant ? 21 : s.power ? 12 : s.high ? 8 : 5,
        hitWall = walls.find(
          (w) =>
            w.hp > 0 &&
            s.z < w.z + 6 &&
            Math.abs(s.x - w.x) < w.w / 2 + r &&
            Math.abs(s.y - w.y) < w.h / 2 + r,
        );
      if (hitWall) {
        sound('wall');
        hitWall.hp = Math.max(0, hitWall.hp - (s.giant || s.power ? 3 : s.high ? 2 : 1));
        dust(s.x, s.y, '#f9fcff', hitWall.hp ? 10 : 25);
        s.dead = true;
        continue;
      }
      let a = s.owner === 'p' ? E : P;
      if (s.z < 31 && dist(s, a) < a.r + r) {
        if (a === E && ai.giant > 0) {
          ai.giant = 0;
          dust(E.x, E.y, '#fff', 30);
          toast('谭企鹅被自己的雪球裹住了！');
        }
        hurt(a, s.giant || s.power ? 2 : 1);
        s.dead = true;
        continue;
      }
      if (s.age >= s.life || s.x < B.l || s.x > B.r || s.y < B.t || s.y > B.b) {
        if (s.high && dist(s, a) < (s.power ? 49 : 27)) hurt(a, s.power && dist(s, a) < 27 ? 2 : 1);
        dust(s.x, s.y, '#f9fcff', s.power ? 38 : s.high ? 16 : 5);
        s.dead = true;
      }
    }
    shots = shots.filter((s) => !s.dead);
    for (let p of fx) {
      p.t -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 115 * dt;
    }
    fx = fx.filter((p) => p.t > 0);
    for (let m of marks) m.t -= dt;
    marks = marks.filter((m) => m.t > 0);
    pig.t -= dt;
    if (pig.t <= 0 || dist(pig, pig.target) < 9) {
      pig.target = { x: rand(42, 318), y: rand(105, 360) };
      pig.t = rand(3, 5);
    }
    let [px, py] = aimVec(pig, pig.target);
    if (!blocked(pig.x + px * 49 * dt, pig.y, 6)) pig.x += px * 49 * dt;
    if (!blocked(pig.x, pig.y + py * 49 * dt, 6)) pig.y += py * 49 * dt;
    if (mode !== 'play') return;
    clock -= dt;
    if (clock <= 0) {
      if (P.hp !== E.hp) finish(P.hp > E.hp ? 0 : 1);
      else if (!sudden) {
        sudden = true;
        clock = 15;
        toast('决胜加时！下一次命中获胜', 2.5);
      } else finish(-1);
    }
    hudTimer += dt;
    if (hudTimer > 0.065) {
      hudTimer = 0;
      updateHUD();
    }
  }
  function updateHUD() {
    if (!P) return;
    $('hp1').innerHTML = Array.from({ length: 4 }, (_, i) => `<i class="${i < P.hp ? 'on' : ''}"></i>`).join(
      '',
    );
    $('hp2').innerHTML = Array.from({ length: 4 }, (_, i) => `<i class="${i < E.hp ? 'on' : ''}"></i>`).join(
      '',
    );
    $('time').textContent = Math.max(0, Math.ceil(clock));
    $('round').textContent = `${sudden ? '加时' : `第 ${round} 局`} · ${score[0]} : ${score[1]}`;
    $('ammo').textContent =
      '●'.repeat(P.ammo) + '○'.repeat(P.maxAmmo - P.ammo) + ' ' + P.ammo + '/' + P.maxAmmo;
    $('dash').disabled = P.dashCd > 0.05;
    $('dash').innerHTML =
      P.dashCd > 0.05 ? `闪避<br>${P.dashCd.toFixed(1)}s` : touchPlay() ? '闪避' : '闪避<br><small>空格</small>';
    $('status').textContent = held
      ? now - held.t >= 0.38 && P.ammo >= 2
        ? '大雪球就绪 · 松手发射'
        : P.ammo < 2
          ? '需要2枚雪球'
          : held.manual
            ? '手动瞄准 · 蓄力中'
            : '自动预判 · 蓄力中'
      : atPile(P)
        ? '快速补雪球'
        : onIce(P)
          ? '冰面滑行'
          : wallBetween(P, assistTarget(false))
            ? '雪墙阻挡 · 试试高抛'
            : '辅助瞄准已开启';
    root.querySelector('#charge i').style.width = held
      ? `${Math.min(100, ((now - held.t) / 0.38) * 100)}%`
      : '0%';
  }
  // drawing
  function ellipse(x, y, rx, ry, color) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, TAU);
    c.fill();
  }
  function circle(x, y, r, color) {
    ellipse(x, y, r, r, color);
  }
  function path(points, fill, stroke) {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 1;
      c.stroke();
    }
  }
  function roundrect(x, y, w, h, r, fill) {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  const frames = new Map();
  function load(key, src) {
    const img = new Image();
    img.src = './assets/' + src + '.webp';
    frames.set(key, img);
    return img;
  }
  const field = load('arena', 'v56b/arena');
  for (const seq of [
    'rabbit_walk',
    'penguin_walk',
    'rabbit_catch',
    'penguin_act',
    'pig_run',
    'rabbit_act',
    'penguin_slide',
    'penguin_point',
  ])
    for (let i = 1; i <= 8; i++) load(seq + i, 'v54/' + seq + '/0' + i);
  function sprite(key, size) {
    const img = frames.get(key);
    if (img?.naturalWidth) c.drawImage(img, -size / 2, -size * 0.91, size, size);
  }
  function ball(x, y, r) {
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.5, 1, x, y, r);
    g.addColorStop(0, 'white');
    g.addColorStop(0.62, '#f4fbff');
    g.addColorStop(1, '#83aad7');
    circle(x, y, r, g);
    c.strokeStyle = '#6686ad';
    c.lineWidth = 0.65;
    c.stroke();
  }
  function backdrop() {
    if (field.naturalWidth) c.drawImage(field, 0, 0, W, H);
    else roundrect(0, 0, W, H, 0, '#dbeafa');
    const dusk = c.createLinearGradient(0, 0, 0, H * .34);
    dusk.addColorStop(0, 'rgba(11,22,64,.58)');
    dusk.addColorStop(.6, 'rgba(28,47,102,.17)');
    dusk.addColorStop(1, 'rgba(31,54,100,.06)');
    c.fillStyle = dusk;
    c.fillRect(0, 0, W, H);
    c.strokeStyle = '#7a9abd77';
    c.setLineDash([3, 5]);
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(20, 78, 320, 312, 13);
    c.stroke();
    c.setLineDash([]);
    const ice = c.createLinearGradient(0, 193, 0, 263);
    ice.addColorStop(0, '#628fce');
    ice.addColorStop(0.55, '#bce6fc');
    ice.addColorStop(1, '#87bce6');
    ellipse(180, 228, 50, 36, '#fff');
    ellipse(180, 228, 49, 35, ice);
    c.save();
    c.clip();
    for (let i = 0; i < 13; i++) {
      let x = 120 + i * 12,
        y = 203 + ((i * 43) % 57);
      path(
        [
          [x, y],
          [x + 28, y - 23],
          [x + 33, y - 23],
        ],
        '#ffffff66',
      );
    }
    c.restore();
    for (let x of [44, 316]) {
      ellipse(x, 230, 24, 15, '#819cbd72');
      for (let [dx, dy] of [
        [-11, 2],
        [10, 2],
        [0, 5],
        [0, -7],
      ])
        ball(x + dx, 228 + dy, 9);
      circle(x, 221, 7, '#217675');
      roundrect(x - 4, 220, 8, 2, 1, 'white');
      roundrect(x - 1, 217, 2, 8, 1, 'white');
    }
    if (!reduce)
      for (let i = 0; i < 56; i++)
        circle(
          (i * 71 + time * 7) % 360,
          (i * 37 + time * (11 + (i % 8))) % 410,
          (i % 3) * 0.46 + 0.32,
          '#ffffffaf',
        );
  }
  function drawWall(w) {
    const x = w.x - w.w / 2,
      y = w.y + w.h / 2,
      h = w.z;
    ellipse(w.x + 4, y, w.w / 2 + 6, 7, '#566a9966');
    if (w.hp === 0) {
      for (let i = 0; i < 6; i++) ellipse(x + (i * w.w) / 6, y - 4 + (i % 2) * 3, 6, 3, '#fff');
      return;
    }
    const g = c.createLinearGradient(0, y - h, 0, y);
    g.addColorStop(0, '#c4def5');
    g.addColorStop(1, '#7d99c9');
    roundrect(x, y - h - 4, w.w, h + 4, 5, g);
    roundrect(x, y - h - 7, w.w, 11, 6, '#fff');
    for (let i = 0; i < w.max - w.hp; i++) {
      c.beginPath();
      c.strokeStyle = '#546d97';
      c.lineWidth = 1.6;
      const a = x + w.w * (0.33 + i * 0.36);
      c.moveTo(a, y - h - 6);
      c.lineTo(a - 4, y - h * 0.55);
      c.lineTo(a + 3, y - h * 0.4);
      c.lineTo(a - 3, y);
      c.stroke();
      ellipse(a, y - h - 4, 4, 3, '#bdd3ef');
    }
  }
  function drawActor(a) {
    const me = a === P,
      other = me ? E : P;
    const dx = other.x - a.x,
      run = len(a.vx, a.vy) > 18,
      charging = me ? held : ai.wind > 0 || ai.giant > 0;
    const release = now - (a.thrown ?? -1),
      won = winner === a,
      walking = mode === 'leaving' && time - leaveAt > 0.55;
    let face = (walking ? 180 - a.x : run && !charging && Math.abs(a.vx) > 18 ? a.vx : dx) < 0 ? -1 : 1;
    let seq = me ? 'rabbit_walk' : 'penguin_walk',
      frame = 1,
      lean = 0,
      size = me ? 55 : 46;
    let stride = 1 + (Math.floor(time * 12) % 8);
    if (walking) frame = stride;
    else if (winner) {
      seq = me ? 'rabbit_act' : 'penguin_act';
      frame = won ? (me ? 4 : 5) : 2;
      lean = won ? -0.1 : 0.31;
    } else if (a.hit > 0) {
      seq = me ? 'rabbit_catch' : 'penguin_act';
      frame = me ? 7 : 3;
      lean = -a.hit * 0.9;
    } else if (a.dashT > 0) {
      seq = me ? 'rabbit_catch' : 'penguin_slide';
      frame = me ? 4 : 3;
      lean = 0.13;
    } else if (release < 0.27) {
      seq = me ? 'rabbit_catch' : 'penguin_point';
      frame = me ? 3 : 4;
      lean = 0.32 * (1 - release / 0.27);
    } else if (charging) {
      seq = me ? 'rabbit_catch' : 'penguin_act';
      frame = me ? 2 : 2;
      lean = -0.16;
    } else if (run) frame = stride;
    else {
      seq = me ? 'rabbit_act' : 'penguin_act';
      frame = me ? 1 : 5;
    }
    const t = walking ? clamp((time - leaveAt - 0.55) / 1.65, 0, 1) : 0;
    const x = a.x + (180 + (me ? -13 : 13) - a.x) * t,
      y = a.y + (76 - a.y) * t;
    size *= 1 - t * 0.46;
    const bob = reduce
      ? 0
      : walking || (run && !winner)
        ? 2 * Math.abs(Math.sin(time * 13))
        : won
          ? 6 * Math.abs(Math.sin(time * 7))
          : Math.sin(time * 3);
    ellipse(x, y + 4, 15, 5, '#40598161');
    c.save();
    c.translate(x, y + 5 - bob);
    c.scale(face, 1);
    c.rotate(lean + (mode === 'leaving' && !walking && !reduce ? 0.14 * Math.sin(time * 39) : 0));
    if (a.inv > 0 && !reduce && Math.floor(now * 18) % 2 === 0) c.globalAlpha = 0.64;
    sprite(seq + frame, size);
    if (charging && !winner) {
      const r = me ? clamp((now - held.t) / 0.38, 0, 1) : ai.giant > 0 ? 2.5 - ai.giant : 0.65;
      ball(13, -14, 5 + 7 * r);
      if (r >= 1) {
        c.strokeStyle = '#ef9c1d';
        c.lineWidth = 2;
        c.stroke();
      }
    }
    c.restore();
    if (!winner)
      for (let i = 0; i < 4; i++)
        roundrect(x - 12 + i * 6, y + 10, 5, 3, 1, i < a.hp ? (me ? '#bb681e' : '#286099') : '#94a4bd');
  }
  function draw() {
    backdrop();
    for (let m of marks) ellipse(m.x, m.y, 4, 2, `rgba(124,160,181,${m.t * 0.08})`);
    if (P && E) {
      let items = [
        ...walls.map((w) => ({ y: w.y, w })),
        { y: P.y, a: P },
        { y: E.y, a: E },
        { y: pig.y, pig: true },
      ].sort((a, b) => a.y - b.y);
      for (let it of items) {
        if (it.w) drawWall(it.w);
        else if (it.a) drawActor(it.a);
        else {
          let { x, y } = pig;
          ellipse(x, y + 4, 10, 4, '#8aafc066');
          c.save();
          c.translate(x, y + 5);
          c.scale(pig.target.x < x ? -1 : 1, 1);
          sprite('pig_run' + (1 + (Math.floor(time * 10) % 8)), 28);
          c.restore();
        }
      }
      if (held && mode === 'play') {
        let hi = now - held.t >= 0.38 && P.ammo >= 2;
        let a = hi ? chargeAim(held) : null;
        let assist = assistedAim(held);
        let [dx, dy] = a ? [a.dx, a.dy] : [assist.dx, assist.dy];
        if (len(dx, dy) > 0.1) {
          c.strokeStyle = hi ? '#bd7528' : assist.auto ? '#387b86' : '#456f9b';
          c.lineWidth = hi ? 2.5 : 1.8;
          c.setLineDash([5, 5]);
          c.beginPath();
          c.moveTo(P.x + dx * 19, P.y + dy * 19);
          const reach = assist.auto ? Math.min(277, dist(P, assistTarget(false))) : 130;
          c.lineTo(a ? a.x : P.x + dx * reach, a ? a.y : P.y + dy * reach);
          c.stroke();
          c.setLineDash([]);
          if (!hi && assist.auto) {
            const t = assistTarget(false);
            c.beginPath();
            c.arc(t.x, t.y, 13, 0, TAU);
            c.strokeStyle = wallBetween(P, t) ? '#b87949' : '#387b86';
            c.stroke();
          }
          if (hi) {
            ellipse(a.x, a.y, 49, 49, '#e2ac5730');
            c.beginPath();
            c.arc(a.x, a.y, 49, 0, TAU);
            c.strokeStyle = '#bd7528';
            c.stroke();
            c.beginPath();
            c.arc(a.x, a.y, 27, 0, TAU);
            c.stroke();
            circle(a.x, a.y, 4, '#bd7528');
          }
        }
      }
      for (let s of shots) {
        ellipse(s.x, s.y, s.giant ? 19 : 5, 3, '#7e9eb54d');
        for (let i = 0; i < s.trail.length; i++)
          circle(s.trail[i].x, s.trail[i].y, 2 + i * 0.3, s.ref ? '#f0cc79' : '#ffffff7d');
        ball(s.x, s.y - s.z, s.giant ? 21 : s.power ? 12 : s.high ? 8 : 5);
        c.strokeStyle = s.ref ? '#ca9e4e' : '#6892b9';
        c.lineWidth = 1;
        c.stroke();
      }
      for (let f of fx) {
        c.globalAlpha = Math.min(1, f.t / f.max);
        circle(f.x, f.y, f.r, f.col);
      }
      c.globalAlpha = 1;
    }
  }
  function loop(ts) {
    if (abort.signal.aborted) return;
    let dt = Math.min(0.033, Math.max(0, (ts - last) / 1000));
    last = ts;
    if (mode === 'play' && !document.hidden) update(dt);
    else if (mode !== 'pause' && !document.hidden) {
      for (const f of fx) {
        f.t -= dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.vy += 115 * dt;
      }
      fx = fx.filter((f) => f.t > 0);
    }
    if (!document.hidden && mode !== 'pause') time += dt;
    if (held && !held.ready && now - held.t >= 0.38 && P.ammo >= 2) {
      held.ready = true;
      sound('ready');
    }
    if (mode === 'round' && winner && time - leaveAt > 1.7) {
      round++;
      resetRound();
      play();
      toast(round === 3 ? '决胜局！' : '第二局，认真了！', 1.4);
    }
    if (mode === 'leaving' && time - leaveAt > 2.25) {
      done(level, score.slice());
      return;
    }
    draw();
    raf = requestAnimationFrame(loop);
  }
  function clearSelection() {
    const s = window.getSelection?.();
    if (s && s.rangeCount) s.removeAllRanges();
  }
  function resetInput() {
    held = null;
    move = { x: 0, y: 0 };
    keys = {};
    const m = mouseAim;
    mouseAim = null;
    if (m !== null && cv.hasPointerCapture?.(m))
      try {
        cv.releasePointerCapture(m);
      } catch {}
    resetPads.forEach((f) => f());
    clearSelection();
  }
  function pad(id, isAttack) {
    const el = $(id),
      knob = el.querySelector('.knob');
    let pid = null;
    function clear() {
      const p = pid;
      pid = null;
      knob.style.transform = '';
      if (p !== null && el.hasPointerCapture?.(p))
        try {
          el.releasePointerCapture(p);
        } catch {}
    }
    resetPads.push(clear);
    function change(e) {
      const r = el.getBoundingClientRect();
      let dx = (e.clientX - r.left - r.width / 2) / (r.width * 0.35),
        dy = (e.clientY - r.top - r.height / 2) / (r.height * 0.35),
        d = len(dx, dy);
      if (d > 1) {
        dx /= d;
        dy /= d;
      }
      const travel = r.width * 0.3;
      knob.style.transform = `translate(${dx * travel}px,${dy * travel}px)`;
      if (isAttack) {
        if (held) {
          held.dx = dx;
          held.dy = dy;
          if (len(e.clientX - held.startX, e.clientY - held.startY) > 7) held.manual = true;
        }
      } else move = { x: dx, y: dy };
    }
    el.addEventListener('pointerdown', (e) => {
      if (e.cancelable) e.preventDefault();
      if (mode !== 'play' || pid !== null || (isAttack && held)) return;
      clearSelection();
      pid = e.pointerId;
      try {
        el.setPointerCapture(pid);
      } catch {}
      if (isAttack)
        held = {
          dx: 0,
          dy: 0,
          t: now,
          manual: false,
          startX: e.clientX,
          startY: e.clientY,
        };
      change(e);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === pid) {
        if (e.cancelable) e.preventDefault();
        change(e);
      }
    });
    function up(e, cancel) {
      if (e.pointerId !== pid) return;
      if (e.cancelable) e.preventDefault();
      clear();
      if (isAttack) {
        if (cancel) held = null;
        else toss();
      } else move = { x: 0, y: 0 };
    }
    el.addEventListener('pointerup', (e) => up(e, false));
    el.addEventListener('pointercancel', (e) => up(e, true));
    el.addEventListener('lostpointercapture', (e) => up(e, true));
  }
  pad('move', false);
  pad('attack', true);
  const stopNative = (e) => {
    if (e.cancelable) e.preventDefault();
  };
  for (const type of [
    'contextmenu',
    'selectstart',
    'dragstart',
    'gesturestart',
    'gesturechange',
    'gestureend',
    'dblclick',
  ])
    root.addEventListener(type, stopNative, { passive: false });
  function aimAt(e) {
    let r = cv.getBoundingClientRect(),
      x = ((e.clientX - r.left) * W) / r.width,
      y = ((e.clientY - r.top) * H) / r.height;
    let [dx, dy] = unit(x - P.x, y - P.y);
    if (held) {
      held.dx = dx;
      held.dy = dy;
      held.point = { x, y };
      held.manual = true;
    }
  }
  cv.addEventListener('pointerdown', (e) => {
    if (mode !== 'play' || held) return;
    e.preventDefault();
    mouseAim = e.pointerId;
    cv.setPointerCapture(e.pointerId);
    held = { t: now, dx: 0, dy: 0, manual: true };
    aimAt(e);
  });
  cv.addEventListener('pointermove', (e) => {
    if (mouseAim === e.pointerId) {
      if (e.cancelable) e.preventDefault();
      aimAt(e);
    }
  });
  cv.addEventListener('pointerup', (e) => {
    if (mouseAim === e.pointerId) {
      aimAt(e);
      mouseAim = null;
      toss();
    }
  });
  function cancelAim(e) {
    if (mouseAim === e.pointerId) {
      mouseAim = null;
      held = null;
    }
  }
  cv.addEventListener('pointercancel', cancelAim);
  cv.addEventListener('lostpointercapture', cancelAim);
  function playerDash() {
    if (mode !== 'play') return;
    let x = move.x + (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0),
      y = move.y + (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    dash(P, x, y);
  }
  $('dash').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    playerDash();
  });
  document.addEventListener(
    'keydown',
    (e) => {
      if (
        ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(
          e.code,
        )
      ) {
        if (mode === 'play') e.preventDefault();
        if (e.code === 'Space' && !e.repeat) playerDash();
        keys[e.code] = true;
      }
      if (e.code === 'Escape' && mode === 'play') pause();
    },
    { signal },
  );
  document.addEventListener(
    'keyup',
    (e) => {
      keys[e.code] = false;
    },
    { signal },
  );
  function pause() {
    if (mode !== 'play') return;
    mode = 'pause';
    sound('quiet');
    resetInput();
    show('暂停一下', '谭企鹅正在假装热身。', [
      ['继续对决', play],
      ['重新开始', intro],
    ]);
  }
  $('pause').onclick = pause;
  $('reset').onclick = intro;
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        resetInput();
        pause();
      }
      last = performance.now();
    },
    { signal },
  );
  window.addEventListener(
    'blur',
    () => {
      resetInput();
      pause();
    },
    { signal },
  );
  window.addEventListener('pagehide', pause, { signal });
  function sync() {
    $('mute').textContent = host.isMuted() ? '开启声音' : '静音';
  }
  $('mute').onclick = () => {
    host.onToggleMute();
    sync();
  };
  sync();
  cv.width = 720;
  cv.height = 820;
  c.scale(2, 2);
  if (matchMedia('(pointer:fine)').matches)
    $('tip').textContent = 'WASD / 方向键移动 · 鼠标瞄准投掷 · 空格闪避反弹';
  intro();
  raf = requestAnimationFrame(loop);
  return {
    destroy() {
      abort.abort();
      sound('quiet');
      cancelAnimationFrame(raf);
      resetInput();
      shell.remove();
      frames.clear();
    },
  };
}
