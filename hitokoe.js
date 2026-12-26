// hitokoe.js — ひらがなを、計算だけで声にする（録音もライブラリも通信も使わない）
//
//   import { speak } from './hitokoe.js';
//   const { wave, rate, mouth } = speak('もしもし、きこえてる？');
//
// 流れ: text → parse 拍 → plan 口の形と息の時間割 → Voice 喉と口 → 波形
// MIT License. 言葉の高低の表は、Open JTalk で調べた値をもとにしています。

export const RATE = 48000;

// ---- 声の数値（女の子の声。Hz）------------------------------------------
// 母音: 口の響き F1〜F4
export const VOWEL = {
  a: [890, 1420, 2900, 4200],
  i: [320, 2750, 3450, 4350],
  u: [380, 1500, 2750, 4150],
  e: [520, 2350, 3100, 4250],
  o: [560, 880, 2850, 4150],
};
const LOUD = { a: 1, i: 1.15, u: 1.2, e: 1.05, o: 1 };

// 子音。place = 口のどこで作るか、kind = 作り方、len = 長さ(秒)
export const CONS = {
  k: { kind: 'stop', place: 'velar', hold: .050, vot: 0.04 },
  t: { kind: 'stop', place: 'tip', hold: 0.058, vot: 0.024 },
  p: { kind: 'stop', place: 'lip', hold: 0.06, vot: 0.02 },
  g: { kind: 'vstop', place: 'velar', hold: .045, vot: .018 },
  d: { kind: 'vstop', place: 'tip', hold: .040, vot: .008 },
  b: { kind: 'vstop', place: 'lip', hold: .045, vot: .006 },
  s: { kind: 'fric', place: 'tip', len: .095, hiss: 's' },
  S: { kind: 'fric', place: 'pal', len: .095, hiss: 'S' },
  h: { kind: 'breath', place: 'none', len: 0.072 },
  C: { kind: 'breath', place: 'pal', len: .080, hiss: 'C' },   // ひ
  f: { kind: 'breath', place: 'lip', len: .070, hiss: 'f' },
  T: { kind: 'affr', place: 'pal', hold: .045, len: .072, hiss: 'S' }, // ち
  c: { kind: 'affr', place: 'tip', hold: .040, len: .065, hiss: 's' }, // つ
  z: { kind: 'vaffr', place: 'tip', hold: .022, len: .066, hiss: 's' },
  J: { kind: 'vaffr', place: 'pal', hold: .028, len: .048, hiss: 'S' },
  m: { kind: 'nasal', place: 'lip', len: .062 },
  n: { kind: 'nasal', place: 'tip', len: 0.0413 },
  N: { kind: 'nasal', place: 'pal', len: .062 },   // に・にゃ
  r: { kind: 'tap', place: 'tip', len: .026 },
  y: { kind: 'glide', len: .050, f: [300, 2650, 3350, 4300] },
  w: { kind: 'glide', len: .050, f: [340, 800, 2700, 4100] },
};
const UNVOICED = new Set(['k', 't', 'p', 's', 'S', 'h', 'C', 'f', 'T', 'c']);

// 息の音の色。[中心, 幅, 強さ] を 2 つと、全体の強さ
export const HISS = {
  s: [[8000, 2400, 1], [5600, 1800, .22], 1.2],
  S: [[3600, 1100, .22], [6200, 2600, 1], 1.6],
  C: [[3500, 1000, .35], [5600, 1800, 1], .75],
  f: [[1500, 1600, .8], [6500, 6000, .5], .3],
  k: [[1700, 500, 1], [4200, 2500, .3], .42],
  t: [[4400, 2400, 1], [7500, 3500, .7], .5],
  p: [[1000, 1400, 1], [3000, 4000, .4], .3],
};

// 全体の数値
export const VOICE = { asp: .7, hum: .9, g4: 260, vburst: 1.2, vfric: .9, mora: .134, hiss: 1.4 };

// 声の人。数字を変えると別人になる
//   pitch 高さHz / speed 速さ / size 口の大きさ / lift 抑揚 / breath 息
//   rd 声帯の閉じ方（.5=きつい 1=ふつう 2.5=ふわっと） / bright・air 高い響きの持ち上げ(dB) / low 低い響き(dB)
//   shake 揺れ / rough かすれ / nose 鼻にかかる / tail 語尾のばし / lilt 語尾の甘さ / hiss さ行の強さ / chip 電子音
//   clear・fuzz これより上(Hz)は、声の縞を、この割合だけ息に変える / air2 いちばん高い息 / room 部屋の響き / melt 口の動きのなめらかさ
const BASE = { pitch: 290, speed: .96, size: .83, lift: 1.15, breath: .13, rd: 2, bright: 25, air: 9, low: -2, shake: 1, rough: .08, nose: .06, tail: 1.2, lilt: 1, hiss: .42, chip: 0, clear: 8000, fuzz: .2, air2: 1, room: .2, melt: 1 };
export const PEOPLE = {
  a: { ...BASE },
  b: { ...BASE, pitch: 330, lift: 1.4, lilt: 1.5, tail: 1.3 },
  c: { ...BASE, rd: 2.7, pitch: 270, size: .87, speed: .91, breath: .2, tail: 1.3 },
  d: { ...BASE, rd: 1.6, pitch: 370, size: .77, lift: 1.5, lilt: 1.6, speed: .93, nose: .12, bright: 22 },
  e: { ...BASE, rd: 2.5, pitch: 300, breath: .5, clear: 4500, fuzz: .45, speed: .9, lift: 1.25, tail: 1.35, room: .28 },
  hush: { ...BASE, pitch: 230, speed: .88, size: .95, lift: .6, breath: 1.5, rd: 2, bright: 15, air: 6, low: 0, lilt: .6, hiss: .6 },
  chip: { ...BASE, pitch: 392, speed: 1, size: .88, lift: 1.3, breath: 0, rd: 1, bright: 8, air: 0, low: 0, shake: 0, rough: 0, nose: 0, hiss: .4, chip: 1, clear: 20000, air2: 0, room: 0, melt: 0 },
};
export const person = (o = {}) => { const q = { ...(PEOPLE[o.voice] || PEOPLE.a) }; for (const k in o) if (o[k] !== undefined) q[k] = o[k]; return q; };

// ---- ひらがな → 拍 ---------------------------------------------------------
const ROW = {
  '': 'あいうえお', k: 'かきくけこ', s: 'さ すせそ', t: 'たてぃとぅてと', n: 'な ぬねの', h: 'は  へほ', m: 'まみむめも',
  r: 'らりるれろ', g: 'がぎぐげご', z: 'ざ ずぜぞ', d: 'だ  でど', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ',
};
const KANA = {};
for (const [c, s] of Object.entries(ROW)) if (c !== 't') [...s].forEach((k, i) => { if (k !== ' ') KANA[k] = [c, 'aiueo'[i]]; });
Object.assign(KANA, {
  た: ['t', 'a'], て: ['t', 'e'], と: ['t', 'o'], ち: ['T', 'i'], つ: ['c', 'u'], し: ['S', 'i'], に: ['N', 'i'], ひ: ['C', 'i'], ふ: ['f', 'u'],
  じ: ['J', 'i'], ぢ: ['J', 'i'], づ: ['z', 'u'], や: ['y', 'a'], ゆ: ['y', 'u'], よ: ['y', 'o'], わ: ['w', 'a'], を: ['', 'o'], ゐ: ['', 'i'], ゑ: ['', 'e'],
  ゔ: ['b', 'u'], ぁ: ['', 'a'], ぃ: ['', 'i'], ぅ: ['', 'u'], ぇ: ['', 'e'], ぉ: ['', 'o'],
  てぃ: ['t', 'i'], でぃ: ['d', 'i'], とぅ: ['t', 'u'], どぅ: ['d', 'u'], うぃ: ['w', 'i'], うぇ: ['w', 'e'], うぉ: ['w', 'o'],
  しぇ: ['S', 'e'], じぇ: ['J', 'e'], ちぇ: ['T', 'e'], ふぁ: ['f', 'a'], ふぃ: ['f', 'i'], ふぇ: ['f', 'e'], ふぉ: ['f', 'o'],
  つぁ: ['c', 'a'], つぇ: ['c', 'e'], つぉ: ['c', 'o'],
});
for (const [k, c] of Object.entries({ し: 'S', ち: 'T', じ: 'J', に: 'N', ひ: 'C' })) ['ゃa', 'ゅu', 'ょo'].forEach(([y, v]) => { KANA[k + y] = [c, v]; });
for (const [k, c] of Object.entries({ き: 'k', ぎ: 'g', み: 'm', り: 'r', び: 'b', ぴ: 'p' })) ['ゃa', 'ゅu', 'ょo'].forEach(([y, v]) => { KANA[k + y] = [c, v, true]; });

const WORDS_HA = /^(はは|にわ)$/;           // 「は」で終わるが「わ」と読まない語
const PAUSE = { '、': .22, ',': .22, '。': .42, '.': .42, '！': .42, '!': .42, '？': .42, '?': .42, '…': .4, '\n': .5 };

export function parse(text) {
  let s = text.normalize('NFKC').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/[~〜−―-]/g, 'ー');
  const skipped = [];
  // 区切り（空白・句読点）の直前の「は」「へ」は、わ・え と読む
  s = s.replace(/[ぁ-ゖー'’]+/g, w => {
    const n = w.replace(/['’]/g, '');
    if (/^(こんにちは|こんばんは)$/.test(n)) return w.replace(/は$/, 'わ');
    if (n.length > 1 && !WORDS_HA.test(n)) return w.replace(/は$/, 'わ').replace(/へ$/, 'え');
    return w;
  });
  const out = [[]]; // 句（ひと息）ごと
  let cur = [], kana = '';     // 語のかたまり
  const word = () => { if (cur.length) { const d = cur.some(m => m.drop) ? 0 : accent(kana); if (d && cur[d - 1]) cur[d - 1].drop = true; kana = ''; out[out.length - 1].push(cur); cur = []; } };
  for (let i = 0; i < s.length; i++) {
    const c = s[i], last = cur[cur.length - 1];
    if (PAUSE[c]) {
      word();
      const p = out[out.length - 1];
      if (p.length) { p.pause = PAUSE[c]; p.ask = c === '?'; p.bang = c === '!'; out.push([]); }
      else if (out.length > 1) { const q = out[out.length - 2]; q.pause = Math.min(1, q.pause + PAUSE[c] / 2); if (c === '?') q.ask = true; }
      continue;
    }
    if (/\s/.test(c)) { word(); kana = ''; continue; }
    if (c === "'" || c === '’') { if (last) last.drop = true; continue; }     // ここで声が下がる
    if (KANA[c] || 'っんー'.includes(c) || /[ゃゅょぁぃぅぇぉ]/.test(c)) kana += c;
    if (c === 'っ') { cur.push({ q: true, k: c }); continue; }
    if (c === 'ん') { cur.push({ nn: true, k: c }); continue; }
    const two = i + 1 < s.length && KANA[s.slice(i, i + 2)], one = KANA[c];
    if (c === 'ー') { if (last && last.v) cur.push({ c: '', v: last.v, long: true, k: c }); continue; }
    const m = two || one;
    if (!m) { if (!'「」『』()・"'.includes(c)) skipped.push(c); continue; }
    if (two) kana += s[++i];
    let [k, v, pal] = m, long = false;
    // おう → おー、えい → えー、同じ母音の続きは、のばす
    if (!k && last && last.v) {
      if (v === last.v || (c === 'う' && last.v === 'o') || (c === 'い' && last.v === 'e')) { v = last.v; long = true; }
    }
    cur.push({ c: k, v, pal: !!pal, long, k: two ? s.slice(i - 1, i + 1) : c });
  }
  word();
  return { phrases: out.filter(p => p.length), skipped };
}

// ---- 声の高さ（アクセント）-------------------------------------------------
// 数字 = 何拍目のあとで声が下がるか（0 は下がらない）。書いていない言葉は、下がらない読み方にする
const DOWN = {
  0: 'わたし きみ これ それ あれ ここ そこ あそこ ゆうがた まいにち もり にわ みち がっこう こうえん びょういん おみせ かぜ ほし とり さかな うさぎ きつね からす さくら みず おちゃ おなか りんご てがみ でんわ でんしゃ くるま かお くち なまえ きもち ともだち こども ひと つめたい やさしい あかい ねむい とおい きらい とても ずっと いっしょ また ほんとう ごめんね おはよう おやすみ こんにちわ おつかれさま ごちそうさま おかえり きいて きこえる きこえてる ねる いく あそぶ わらう なく いる',
  1: 'ぼく だれ なに どこ いつ どれ きょう いま あさ よる はる あき そら うみ まど えき あめ くも たいよう かげ ねこ き ごはん ぱん みかん ほん て め こえ つる きれい いい だいすき げんき しずか ちょっと もっと もう まだ たぶん ぜんぶ いっぱい もしもし はい うん ねえ れいん みて きて まって のむ よむ みる くる かえる ある そば',
  2: 'あなた きのう ひる なつ ふゆ やま かわ まち いえ へや みせ ゆき つき いぬ はな くさ じてんしゃ かみ みみ おと うた ゆめ こころ おかあさん おとうさん おばあさん おじいさん おりがみ さむい あつい こわい すごい あおい しろい くろい ちかい すき すこし ありがとう またね おきる たべる あるく はしる はなす できる わかる',
  3: 'みんな あした ひかり こーひー いとでんわ ことば せんせい うれしい たのしい かなしい さびしい かわいい おおきい ちいさい だいじょうぶ やっぱり いいえ',
  4: 'おとうと いもうと かみひこうき あたたかい ただいま',
  5: 'ごめんなさい こんばんわ さようなら',
  6: 'おやすみなさい おかえりなさい いってらっしゃい',
};
const ACCENT = new Map(Object.entries(DOWN).flatMap(([n, w]) => w.split(' ').map(k => [k, +n])));
const TAIL = /^(わ|が|お|を|に|で|と|も|の|え|や|か|ね|よ|な|から|まで|より|には|では|でも|だけ|さん|ちゃん|くん|だ|だね|だよ|です|ですか|ですね|ですよ|でした|かな|なの|した|する|して)*$/;
const MORA = /[ぁ-ゖー][ゃゅょぁぃぅぇぉ]?/g;
const count = w => (w.match(MORA) || []).length;
function accent(w) { // 何拍目のあとで下がるか
  const m = w.match(/^(.+?)(ます|ました|ません|ましょう)(か|ね|よ|が)*$/);
  if (m) return count(m[1]) + { ます: 1, ました: 1, ません: 2, ましょう: 2 }[m[2]];
  for (let i = w.length; i > 0; i--) {
    const k = w.slice(0, i), rest = w.slice(i);
    if (!ACCENT.has(k) || !TAIL.test(rest)) continue;
    const d = ACCENT.get(k);
    return d || (/^(です|でした)/.test(rest) ? count(k) + 1 : 0);
  }
  const d = w.match(/^(.+)(です|でした)(か|ね|よ)*$/);
  return d ? count(d[1]) + 1 : 0;
}

// ---- 拍 → 時間割 -----------------------------------------------------------
const lerp = (a, b, t) => a + (b - a) * t;

// 子音の直後、口がまだ子音の形のときの響き（ここから母音へすべる）
function onset(place, v) {
  const f = VOWEL[v];
  switch (place) {
    case 'lip': return [lerp(280, f[0], .25), lerp(1000, f[1], .62), lerp(2400, f[2], .5), f[3]];
    case 'tip': return [lerp(280, f[0], .22), lerp(2000, f[1], .45), lerp(3150, f[2], .4), f[3]];
    case 'pal': return [lerp(280, f[0], .15), lerp(2650, f[1], .2), lerp(3350, f[2], .3), f[3]];
    case 'velar': { const m = f[1] > 2000 ? 2900 : f[1] * 1.12 + 260; return [lerp(280, f[0], .22), m, Math.max(m + 250, lerp(2500, f[2], .4)), f[3]]; }
    default: return f.slice();
  }
}

// 子音が、母音より先に出ている時間（歌では、母音を拍の頭に合わせる）
function lead(m, first) {
  if (!m || !m.c || m.long) return 0;
  const C = CONS[m.c], h = first && (C.kind === 'stop' || C.kind === 'affr') ? 0 : C.hold || 0;
  return C.kind === 'stop' ? h + C.vot : C.kind === 'glide' ? C.len * .6 : h + (C.len || 0);
}
// 音符 [{ k: かな, n: MIDI の高さ, b: 拍の長さ }]（k が無ければ休み）→ 句
function staff(notes, beat) {
  const out = []; let ph = null, at = 0, last = null;
  for (const [ni, x] of notes.entries()) {
    if (!x.k) { ph = null; at += x.b; continue; }
    let ms = /^ー+$/.test(x.k) && last ? [{ c: '', v: last, long: true, k: 'ー' }] : parse(x.say || x.k).phrases.flat(2);
    if (!ms.length) { ph = null; at += x.b; continue; }
    if (!ph) out.push(ph = [[]]);
    const pr = ph[0].at(-1);
    if (ms[0].v && !ms[0].c && pr && pr.v === ms[0].v) ms[0].long = true;       // 同じ母音は、つないで歌う
    ms.forEach((m, i) => { m.at = (at + x.b * i / ms.length) * beat; m.till = (at + x.b * (i + 1) / ms.length) * beat; m.midi = x.n; m.ni = ni; ph[0].push(m); if (m.v) last = m.v; });
    at += x.b;
  }
  return out;
}

export function plan(text, o = {}) {
  o = person(o);
  const { speed, pitch: base, lift: range, tail, lilt } = o;
  const song = Array.isArray(text), edit = o.edit || [], zero = .25;
  const { phrases, skipped } = song ? { phrases: staff(text, 60 / (o.tempo || 96)), skipped: [] } : parse(text);
  const moras = [];      // 1 拍ごとの記録（画面の表示・手直し用）
  const K = {};          // キーフレーム: 名前 → [[時刻, 値]...]
  const key = (t, name, v) => { (K[name] ||= []).push([t, v]); };
  const F = (t, f) => { for (let i = 0; i < 4; i++) key(t, 'F' + (i + 1), f[i]); };
  const mouth = [], bursts = [];
  let t = .06;
  key(0, 'av', 0); key(0, 'ah', 0); key(0, 'nas', 0); key(0, 'rd', 0);
  F(0, VOWEL.a);

  phrases.forEach((ph, pi) => {
    const list = ph.flatMap((w, wi) => w.map((m, mi) => ({ ...m, wi, mi, wn: w.length })));
    const N = list.length;
    // 声の高さ: 語のはじめが低く、2 拍目で上がり、息の終わりへ少しずつ下がる
    let dropped = false, wi = -1;
    list.forEach((m, i) => {
      if (m.wi !== wi) { wi = m.wi; dropped = false; }
      const next = list[i + 1];
      const heavy = next && (next.nn || next.long);         // のばす音・ん の前は、はじめから高い
      let h = dropped ? -3 : (m.mi === 0 && !m.drop && m.wn > 1 ? (heavy ? .6 : -2) : m.drop ? 3.4 : 2.4);   // 下がる直前が、いちばん高い
      if (m.wi > 0) h *= .88;
      m.tone = h * range - 2.6 * range * (i / Math.max(8, N));
      if (i === N - 1 && !ph.ask && N > 1) m.tone -= .8 * range;
      if (m.drop) dropped = true;
      m.id = moras.length + i; m.own = m.tone; m.tone += edit[m.id]?.st || 0;
      if (song) { m.tone = 12 * Math.log2(440 * 2 ** ((m.midi - 69) / 12) / base); }
    });
    const hz = st => base * 2 ** (st / 12);
    const LV = ph.bang ? 1.12 : 1;

    // 声を出さない「い」「う」（すき の す、です の す）
    list.forEach((m, i) => {
      if (song || !m.v || m.long || !'iu'.includes(m.v) || !UNVOICED.has(m.c) || (m.drop && i === 0)) return;
      const n = list[i + 1], pr = list[i - 1];
      if (pr && pr.mute) return;
      if (n ? (UNVOICED.has(n.c) && !(n.c === 'h' || n.c === 'f' || n.c === 'C')) : (m.c === 's' && i > 1 && !ph.ask)) m.mute = true;
    });

    let prevF = null;
    if (song) t = Math.max(t, zero + list[0].at - lead(list[0], true));
    list.forEach((m, i) => {
      const n = list[i + 1], lastOne = i === N - 1;
      // 長さ: 口を大きく開ける音は長く、い・う や、はじく音は短い。語の切れ目と、息の終わりはゆるむ
      let D = VOICE.mora / speed * (m.v ? { a: 1.05, e: 1.02, o: 1, i: .95, u: .93 }[m.v] : m.nn ? .96 : .95);
      if (m.c && 'rwybdgn'.includes(m.c)) D *= .95; else if (m.c && 'sSTckC'.includes(m.c)) D *= 1.04;
      if (i > 0 && N > 5 && i < N - 3) D *= .96;
      const soften = !song && lastOne && !ph.ask && m.v && lilt > 0 && (m.v === 'e' && 'n'.includes(m.c) || m.v === 'o' && m.c === 'y' || m.v === 'a' && m.c === 'n') && N > 2;   // 〜ね、〜よ、〜な
      if (lastOne) D *= 1.3 * tail * (soften ? 1 + .18 * lilt : 1); else if (m.wi !== n.wi && !n.long) D *= 1.08;
      D *= edit[m.id]?.len || 1;
      if (song) D = Math.max(.05, zero + (n ? n.at - lead(n) : m.till - .05) - t);
      const start = t, rec = { id: m.id, k: m.k, c: m.c || '', v: m.v || (m.nn ? 'n' : 'q'), t0: t, tv: t, t1: t, tone: m.tone, own: m.own, ni: m.ni, place: m.c && !m.long ? (m.pal ? 'pal' : CONS[m.c].place) : m.nn ? (n && 'mbp'.includes(n.c) && n.c ? 'lip' : 'tip') : '', kind: m.c && !m.long ? CONS[m.c].kind : m.nn ? 'nasal' : '', mute: !!m.mute, phrase: pi };
      moras.push(rec);
      // 高さは、拍の真ん中に置く
      const low = m.c && 'gdbzJ'.includes(m.c) ? -.45 : 0;        // にごる音は、出だしが少し下がる
      if (song) { // 音符の高さで、まっすぐ伸ばす。長い音には、あとからビブラート
        const f = hz(m.tone), len = D;
        if (i === 0) key(t, 'f0', f * .965);
        key(t + Math.min(.04, len * .3), 'f0', f); key(t + len - .015, 'f0', f);
        if (len > .42) { key(t + .26, 'vib', 0); key(t + Math.min(len - .05, .62), 'vib', .013); key(t + len - .03, 'vib', .011); key(t + len, 'vib', 0); }
      } else if (soften) {                                              // 〜ね、〜よ: ふわっと上げて、力を抜く
        m.tone = Math.max(m.tone, -4.2);
        key(t + D * .2, 'f0', hz(m.tone + .4)); key(t + D * .52, 'f0', hz(m.tone + 4.2 * lilt)); key(t + D * .95, 'f0', hz(m.tone + (m.c === 'y' ? 2.6 : .8) * lilt));
      } else if (lastOne && ph.ask) {
        D *= 1.3; key(t + D * .3, 'f0', hz(m.tone - .3)); key(t + D * .6, 'f0', hz(m.tone + 1.8 * range)); key(t + D, 'f0', hz(m.tone + 6.5 * Math.max(.6, range)));
      } else {
        if (low) key(t + D * .2, 'f0', hz(m.tone + low));
        if (i === 0) key(t, 'f0', hz(m.tone - .9));             // 声の出だしは、下からすくう
        key(t + D * .6, 'f0', hz(m.tone));
        if (lastOne) key(t + D * 1.1, 'f0', hz(m.tone - 1.3 * range));
      }
      // 声帯の閉じ方: 高い所は張り、出だしと終わりはゆるむ
      key(t + D * .5, 'rd', (i === 0 ? .2 : 0) + (lastOne ? .35 : 0) - Math.max(-.2, Math.min(.2, m.tone * .05))); if (lastOne) key(t + D * 1.2, 'rd', .9);

      if (m.q) { // っ: 次の子音の口のまま待つ
        if (n && (n.c === 's' || n.c === 'S')) {
          key(t, 'av', K.av.at(-1)[1]); key(t + .03, 'av', 0);
          bursts.push({ t: t + .01, d: D + .02, type: n.c, g: .7, soft: .03 });
        } else { key(t, 'av', K.av.at(-1)[1]); key(t + .022, 'av', 0); }
        mouth.push({ t: start, v: 'n' });
        t += D * (song ? 1 : .92); rec.t1 = t; return;
      }
      if (m.nn) { // ん: 次の音で口の形が変わる
        const lip = n && 'mbp'.includes(n.c) && n.c, tip = n && 'tdnNrzTcJ'.includes(n.c) && n.c;
        const f = lip ? [290, 1150, 2400, 4000] : tip ? [290, 1750, 2700, 4100] : [310, 1300, 2600, 4100];
        const tr = .035;
        key(t, 'nas', K.nas.at(-1)[1]); key(t + tr, 'nas', 1);
        key(t, 'av', K.av.at(-1)[1]); key(t + tr, 'av', .62 * LV);
        F(t - .02, prevF || VOWEL.o); F(t + tr, f);
        key(t + D - .008, 'nas', 1); key(t + D - .008, 'av', .58 * LV); F(t + D - .008, f);
        if (lastOne) { key(t + D + .06, 'av', 0); key(t + D + .06, 'nas', 1); key(t + D + .1, 'nas', 0); t += .05; }
        else if (!('mnN'.includes(n.c) && n.c)) key(t + D + .02, 'nas', 0);
        prevF = f; mouth.push({ t: start, v: 'n' }); t += D; rec.t1 = t; return;
      }

      const V = VOWEL[m.v].slice(), C = CONS[m.c];
      { const pv = list[i - 1], nv = list[i + 1]; for (const [q, w] of [[pv, .09], [nv, .07]]) if (q && q.v && !m.long) for (let k = 0; k < 3; k++) V[k] = lerp(V[k], VOWEL[q.v][k], w * o.melt); }   // 口は、となりの音へ少し引っぱられる
      const lv = LOUD[m.v] * LV * (song ? 1 : (1 - .22 * o.melt * i / Math.max(6, N)) * (1 + .03 * o.melt * Math.max(-3, Math.min(3, m.tone))));
      let on = null, tv = t;     // tv = 母音の始まり
      const prevAv = K.av.at(-1)[1];
      const shut = (at, dt = .012) => { key(at, 'av', prevAv); key(at + dt, 'av', 0); };
      if (m.c && !m.long) {
        const sc = Math.min(1.15, 1 / Math.sqrt(speed));
        const place = m.pal ? 'pal' : C.place;
        on = C.kind === 'glide' ? C.f : onset(place, m.v);
        const first = i === 0;
        if (prevF) { F(t - .045, prevF); F(t + .005, C.kind === 'glide' ? C.f : [lerp(prevF[0], 300, .55), lerp(prevF[1], on[1], .4), lerp(prevF[2], on[2], .4), on[3]]); }
        else F(t, on);
        const noiseF = C.kind === 'stop' || C.kind === 'vstop' ? { velar: 'k', tip: 't', lip: 'p' }[C.place] : C.hiss;
        const front = V[1] > 2000 || m.pal;
        const at = m.c === 'k' || m.c === 'g' ? (front ? 3100 : V[1] * 1.12 + 260) : 0;   // か行の破裂は、次の母音の響きの所で鳴る
        switch (C.kind) {
          case 'stop': {
            if (!first) shut(t);
            const h = (first ? 0 : C.hold * sc), vot = C.vot * sc * (front ? 1.25 : 1);
            tv = t + h;
            bursts.push({ t: tv, d: .010 + vot * .5, type: noiseF, at, g: 1, soft: .002 });
            key(tv, 'ah', 0); key(tv + .004, 'ah', .5); key(tv + vot, 'ah', .35); key(tv + vot + .02, 'ah', 0);
            tv += vot; key(tv - .002, 'av', 0); break;
          }
          case 'vstop': {
            const h = C.hold * sc;
            key(t, 'av', prevAv); key(t + .010, 'av', .16); key(t + h, 'av', .13);
            F(t + .012, [220, on[1], on[2], on[3]]); F(t + h - .002, [230, on[1], on[2], on[3]]);
            tv = t + h; bursts.push({ t: tv, d: C.vot, type: noiseF, at, g: VOICE.vburst, soft: .002 }); tv += .004; break;
          }
          case 'fric': {
            const L = C.len * sc * (first ? 1.05 : 1);
            if (!first) shut(t, .02);
            bursts.push({ t: t + .004, d: L, type: C.hiss, g: 1, soft: .022 });
            tv = t + L - .006; key(tv, 'av', 0); break;
          }
          case 'breath': {
            const L = C.len * sc;
            if (!first) { key(t, 'av', prevAv); key(t + .02, 'av', .08); } 
            F(t + .01, on.map((x, j) => lerp(x, V[j], C.place === 'none' ? 1 : .3)));
            key(t, 'ah', 0); key(t + .02, 'ah', m.c === 'h' ? .95 : .5); key(t + L, 'ah', m.c === 'h' ? .8 : .4); key(t + L + .03, 'ah', 0);
            if (C.hiss) bursts.push({ t, d: L + .01, type: C.hiss, g: 1, soft: .02 });
            tv = t + L; key(tv - .01, 'av', first ? 0 : .06); break;
          }
          case 'affr': {
            if (!first) shut(t);
            const h = first ? 0 : C.hold * sc, L = C.len * sc;
            bursts.push({ t: t + h, d: L, type: C.hiss, g: 1.15, soft: .003, tail: .02 });
            tv = t + h + L - .004; key(tv, 'av', 0); break;
          }
          case 'vaffr': {
            const h = C.hold * sc, L = C.len * sc;
            key(t, 'av', prevAv); key(t + .01, 'av', .15); key(t + h, 'av', .15); key(t + h + L * .8, 'av', .3);
            F(t + .012, [230, on[1], on[2], on[3]]); F(t + h + L * .7, [260, on[1], on[2], on[3]]);
            bursts.push({ t: t + h, d: L, type: C.hiss, g: VOICE.vfric, soft: .004, tail: .02 });
            tv = t + h + L - .004; break;
          }
          case 'nasal': {
            const L = C.len * sc, f = { lip: [280, 1150, 2300, 4000], tip: [280, 1700, 2650, 4100], pal: [280, 2200, 3000, 4200] }[place];
            key(t - .006, 'nas', K.nas.at(-1)[1]); key(t + .008, 'nas', 1); key(t + L, 'nas', 1); key(t + L + .012, 'nas', .12); key(t + L + .06, 'nas', 0);
            key(t, 'av', prevAv); key(t + .012, 'av', .5); key(t + L, 'av', .5);
            F(t + .008, f); F(t + L - .002, f); tv = t + L; break;
          }
          case 'tap': {
            const L = C.len;
            if (first) bursts.push({ t: t + L - .002, d: .008, type: 't', g: .35, soft: .002 });   // 語のはじめの「ら行」は、舌を軽くはじく
            const a = [330, lerp(1750, V[1], .4), lerp(2500, V[2], .3), V[3]];
            key(t, 'av', first ? .3 : prevAv); key(t + .010, 'av', .24); key(t + L, 'av', .24);
            F(t + .010, a); F(t + L, a); on = [lerp(330, V[0], .35), lerp(a[1], V[1], .25), lerp(a[2], V[2], .25), V[3]]; tv = t + L; break;
          }
          case 'glide': {
            const L = C.len * sc;
            if (first) key(t, 'av', 0);
            key(t + .02, 'av', .62 * lv); F(t + .012, C.f); F(t + L * .55, C.f); tv = t + L * .6; break;
          }
        }
      } else if (!m.long && prevF && i > 0) { F(t - .03, prevF); }
      if (m.mute) { // 息だけの母音
        const e = Math.max(t + D * .78, tv + .012);
        F(tv, V); key(tv, 'av', 0);
        const b = bursts.at(-1);
        if (b && b.t >= t - .001) { if (b.type === 's' || b.type === 'S' || b.type === 'C') b.d = e - b.t - .004; else { key(tv, 'ah', .3); key(e - .005, 'ah', .12); key(e, 'ah', 0); } b.tail = .025; }
        prevF = V; mouth.push({ t: start, v: 'n' }); t = lastOne ? e + .02 : e; rec.tv = tv; rec.t1 = t; return;
      }
      const end = Math.max(t + D, tv + .045);
      if (on) {
        F(tv, on);
        if (m.pal && C.kind !== 'glide') { const y = CONS.y.f; F(tv + .015, [320, lerp(y[1], V[1], .1), lerp(y[2], V[2], .1), V[3]]); F(Math.min(end - .012, tv + .075), V); }
        else F(Math.min(end - .012, tv + (C.kind === 'glide' ? .06 : C.place === 'pal' ? .06 : .042)), V);
      } else F(t + (m.long ? 0 : i ? .035 : 0), V);
      // 声の強さ
      const v0 = K.av.at(-1)[1], tl = m.long ? .02 : C && C.kind === 'breath' ? .035 : i === 0 && !m.c ? .045 : .02;
      key(Math.max(tv, K.av.at(-1)[0]), 'av', v0); key(tv + tl, 'av', lv); 
      key(end - (lastOne ? (song ? Math.min(.16, D * .3) : D * .45) : .012), 'av', lv * .95); if (lastOne) key(end - .012, 'av', lv * .5); F(end - .012, V);
      if (lastOne) { key(end + .085, 'av', 0); key(end - .02, 'ah', .02); key(end + .05, 'ah', .1); key(end + .13, 'ah', 0); }
      prevF = V; mouth.push({ t: tv - .02, v: m.v }); t = end; rec.tv = tv; rec.t1 = end;
    });
    mouth.push({ t: t + .03, v: 'n' });
    t += .1 + (pi < phrases.length - 1 ? (ph.pause ?? .2) / Math.sqrt(speed) : 0);
    key(t - .02, 'av', 0); key(t - .02, 'nas', 0);
  });
  return { K, bursts, mouth, moras, length: (song ? Math.max(t, zero + text.reduce((a, x) => a + x.b, 0) * 60 / (o.tempo || 96)) : t) + .25, skipped };
}

// ---- 時間割 → 波形 ---------------------------------------------------------
class Reson { // 1 つの響き
  constructor() { this.a = 1; this.b = 0; this.c = 0; this.y1 = 0; this.y2 = 0; }
  set(f, bw) { const r = Math.exp(-Math.PI * bw / RATE); this.c = -r * r; this.b = 2 * r * Math.cos(2 * Math.PI * Math.min(f, RATE * .46) / RATE); this.a = 1 - this.b - this.c; }
  run(x) { const y = this.a * x + this.b * this.y1 + this.c * this.y2; this.y2 = this.y1; this.y1 = y; return y; }
}
class Anti { // 響きを消す側（鼻の音）
  constructor() { this.a = 1; this.b = 0; this.c = 0; this.x1 = 0; this.x2 = 0; }
  set(f, bw) { const r = Math.exp(-Math.PI * bw / RATE), c = -r * r, b = 2 * r * Math.cos(2 * Math.PI * f / RATE), a = 1 - b - c; this.a = 1 / a; this.b = -b / a; this.c = -c / a; }
  run(x) { const y = this.a * x + this.b * this.x1 + this.c * this.x2; this.x2 = this.x1; this.x1 = x; return y; }
}
class Band { // 息の音を 1 つの高さに絞る（山の高さ 1）
  constructor(f, bw) { const w = 2 * Math.PI * Math.min(f, RATE * .45) / RATE, al = Math.sin(w) * Math.sinh(Math.min(3, Math.log(2) / 2 * (bw / f) * 1.4 * w / Math.sin(w))), n = 1 + al; this.b0 = al / n; this.a1 = -2 * Math.cos(w) / n; this.a2 = (1 - al) / n; this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  run(x) { const y = this.b0 * (x - this.x2) - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
class Shelf { // ある高さから上（下）を、まとめて持ち上げる
  constructor(f, db, under) {
    const A = 10 ** (db / 40), w = 2 * Math.PI * f / RATE, c = Math.cos(w) * (under ? 1 : -1), r = 2 * Math.sqrt(A) * Math.sin(w) / 2 * Math.SQRT2, a0 = (A + 1) + (A - 1) * c + r, g = under ? 1 : -1;
    this.b0 = A * ((A + 1) - (A - 1) * c + r) / a0; this.b1 = g * 2 * A * ((A - 1) - (A + 1) * c) / a0; this.b2 = A * ((A + 1) - (A - 1) * c - r) / a0;
    this.a1 = -g * 2 * ((A - 1) + (A + 1) * c) / a0; this.a2 = ((A + 1) + (A - 1) * c - r) / a0; this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
function noise(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2147483648 - 1; }; }

// 声帯の開け閉めの形（LF モデル）。rd が小さいほどきつく、大きいほどふわっと閉じる
const THROAT = [], TN = 2048;
function throat(rd) {
  const ra = (-1 + 4.8 * rd) / 100, rk = (22.4 + 11.8 * rd) / 100, rg = rk / (4 * (.11 * rd / (.5 + 1.2 * rk) - ra)) ;
  const tp = 1 / (2 * rg), te = Math.min(.97, tp * (1 + rk)), ta = Math.max(.004, Math.min(ra, (1 - te) * .9)), wg = Math.PI / tp;
  let e = 1 / ta; for (let i = 0; i < 60; i++) e = (1 - Math.exp(-e * (1 - te))) / ta;
  const shape = a => { const y = new Float32Array(TN + 1), k = -1 / (Math.exp(a * te) * Math.sin(wg * te)); let sum = 0;
    for (let i = 0; i < TN; i++) { const t = i / TN; y[i] = t < te ? k * Math.exp(a * t) * Math.sin(wg * t) : -(Math.exp(-e * (t - te)) - Math.exp(-e * (1 - te))) / (e * ta); sum += y[i]; } return [y, sum]; };
  let lo = -60, hi = 120; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (shape(m)[1] > 0) lo = m; else hi = m; }   // 1 周で差し引き 0 になる所
  const y = shape((lo + hi) / 2)[0]; let q = 0; for (const v of y) q += v * v; q = Math.sqrt(q / TN); for (let i = 0; i < TN; i++) y[i] *= .38 / q; y[TN] = y[0];
  return y;
}
const RD0 = .5, RDS = .1, RDN = 23;
function vocal(x, rd) { // x: 1 周の中の位置
  const r = Math.max(0, Math.min(RDN - 1.001, (rd - RD0) / RDS)), i = Math.floor(r), f = r - i, u = x * TN, j = Math.floor(u), g = u - j;
  const A = THROAT[i] ||= throat(RD0 + i * RDS), B = THROAT[i + 1] ||= throat(RD0 + (i + 1) * RDS);
  const y = (A[j] + (A[j + 1] - A[j]) * g) * (1 - f) + (B[j] + (B[j + 1] - B[j]) * g) * f, k = Math.min(.9, Math.max(0, rd - 2.7));
  return k ? y * (1 - k) + k * .5 * Math.sin(2 * Math.PI * (x + .08)) : y;
}
const step = f => 440 * 2 ** (Math.round(12 * Math.log2(f / 440)) / 12);

// 時間割を、好きな時刻で読む
export function tracks(p) {
  const out = {};
  for (const [k, a] of Object.entries(p.K)) {
    const s = a.map((e, i) => [e[0], e[1], i]).sort((x, y) => x[0] - y[0] || x[2] - y[2]);
    let i = 0;
    out[k] = t => {
      if (t < s[i][0]) { let lo = 0, hi = i; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m][0] <= t) lo = m; else hi = m - 1; } i = lo; }
      while (i < s.length - 1 && s[i + 1][0] <= t) i++;
      const A = s[i], B = s[i + 1]; return !B || t <= A[0] ? A[1] : A[1] + (B[1] - A[1]) * (t - A[0]) / (B[0] - A[0]);
    };
  }
  return out;
}

// 喉と口。run() に「高さ・口の形・強さ」を渡すたび、続きの波形を書く（その場で鳴らすときも、これを使う）
export class Voice {
  constructor(o = {}) {
    this.R = Array.from({ length: 6 }, () => new Reson()); this.NP = new Reson(); this.NZ = new Anti(); this.wide = new Reson();
    this.rnd = noise(o.seed ?? 7); this.sm = {}; this.fd = [0, 0, 0]; this.t = 0;
    this.per = 0; this.av = 0; this.ah = 0; this.shim = 1; this.prev = 0; this.deep = 0; this.turn = 0; this.d1 = 0; this.d2 = 0; this.l1 = 0; this.l2 = 0; this.l3 = 0; this.env = 0; this.h1 = 0; this.h2 = 0; this.was = -1;
    this.set(o); this.T0 = RATE / this.o.pitch;
  }
  set(o) {
    o = this.o = person(o);
    this.breath = Math.min(1, o.breath); this.hush = Math.max(0, Math.min(1, (o.breath - 1) * 2));   // hush: 1 で、声を使わない「ひそひそ」
    const keep = (a, b) => { if (a) for (const k of ['x1', 'x2', 'y1', 'y2']) b[k] = a[k]; return b; }, q = this.EQ || [];
    this.EQ = [keep(q[0], new Shelf(420, o.low, true)), keep(q[1], new Shelf(1500, o.bright)), keep(q[2], new Shelf(4600, o.air))];   // 声の明るさ
    this.airA = keep(this.airA, new Band(7800 / o.size, 3600)); this.kc = 1 - Math.exp(-2 * Math.PI * Math.min(o.clear, 20000) / RATE);
  }
  soft(k, v, q) { const s = this.sm; return s[k] = s[k] === undefined ? v : s[k] + (v - s[k]) * q; }
  // w: { f0, F: [F1..F4], av 声, ah 息, nas 鼻, rd 閉じ方の増減, vib }。48 サンプルずつ呼ぶ前提
  run(out, i0, count, w0) {
    const { o, R, NP, NZ, wide, rnd, breath, hush, kc, EQ, fd, airA } = this, { size, chip } = o;
    // 高さはなめらかに（2 段でならす）。ゆっくりした、くり返さない揺れを足す
    const fa = this.soft('fa', w0.f0, .05), fb = this.soft('fb', fa, .05);
    this.d1 += (rnd() - this.d1) * .03; this.d2 += (rnd() - this.d2) * .006;
    const { d1, d2 } = this, t = this.t;
    const f0k = (chip ? step(w0.f0) : fb * (1 + (d1 * .05 + d2 * .16 + Math.sin(t * 2 * Math.PI * 5.3) * .0035) * o.shake)) * (w0.vib ? 1 + w0.vib * Math.sin(t * 2 * Math.PI * 5.6) : 1);
    const rd = o.rd + this.soft('rd', w0.rd, .03);
    const nas = Math.max(o.nose, this.soft('nas', w0.nas, .4));
    const bw = [70 + nas * 40, 95 + nas * 60, 150 + nas * 60, VOICE.g4];
    for (let j = 0; j < 4; j++) { let f = this.soft('F' + j, w0.F[j], .16) / size; if (j < 3) { fd[j] += (rnd() - fd[j]) * .012; f *= 1 + fd[j] * .22 * o.shake; } if (!j) f = Math.max(f, f0k * 1.06); R[j].set(f, bw[j] * (chip ? 1.5 : 1 + breath * .5)); }   // 高い声では、口の響きも声の高さまで上がる
    R[4].set(5300 / size, 300); R[5].set(6500 / size, 420);
    const F1 = { b: R[0].b, c: R[0].c, a: R[0].a }; wide.set(Math.max(this.sm.F0 / size, f0k * 1.06), bw[0] * 2.4 + 60);
    NP.set(290, 90); NZ.set(lerp(290, 620, nas), 90 + nas * 30);
    const av0 = this.av, ah0 = this.ah, av1 = w0.av, ah1 = w0.ah;
    let { per, T0, shim, prev, deep, turn, l1, l2, l3, env, h1, h2, was } = this;
    for (let j = 0; j < count; j++) {
      const q = j / 48, av = av0 + (av1 - av0) * q, ah = ah0 + (ah1 - ah0) * q;
      if (per >= T0) { // 1 周ごとに、長さと強さが少しずつ違う
        per -= T0; turn ^= 1;
        T0 = RATE / f0k * (1 + rnd() * (.004 * o.shake + .016 * o.rough)); shim = 1 + rnd() * (.03 * o.shake + .10 * o.rough) + (turn ? -.10 : .10) * o.rough;
      }
      const x = Math.min(.99999, per / T0); per++;
      const g = (chip ? (x < .25 ? .75 : -.25) * .8 : vocal(x, rd) * shim), w = rnd();
      const asp = (w - prev * .6) * .5; prev = w;
      const open = .25 + .75 * Math.sin(Math.PI * Math.min(1, x / .8)) ** 2;     // 息は、声帯が開いているときに多くもれる
      // clear より上は、縞を消して、同じ強さの息に置きかえる
      l1 += (g - l1) * kc; l2 += (l1 - l2) * kc; l3 += (l2 - l3) * kc;
      const top = g - l3, mix = chip ? 0 : o.fuzz; env += (Math.abs(top) - env) * .12;
      h1 += (w - h1) * kc; h2 += (h1 - h2) * kc;
      const fuzz = l3 + top * (1 - mix * .82) + (w - h2) * env * 1.5 * mix;
      const src = fuzz * (1 - hush), puff = breath * breath * .3 * open * (1 + o.rough * .6 * Math.max(0, d1 * 6));
      const raw = (src * .4 + w * breath * .015) * av;
      let s = src * av + asp * (av * (puff * (1 - hush) + hush * .5) + ah * VOICE.asp);
      s = NZ.run(NP.run(s));
      const gate = x < .6 ? 1 : 0;                                // 声帯が開いている間は、喉へ響きが逃げて、いちばん低い響きが弱まる
      if (gate !== was) { was = gate; const z = gate && !chip ? wide : F1; R[0].b = z.b; R[0].c = z.c; R[0].a = z.a; }
      for (let k = 5; k >= 0; k--) s = R[k].run(s);
      for (const e of EQ) s = e.run(s);
      deep += (src * av * nas - deep) * .05;       // 鼻に抜ける音の、低いうなり
      out[i0 + j] = s * .5 + deep * VOICE.hum + raw * .12 + airA.run(w) * (.35 + .65 * open) * av * .05 * o.air2 * (.4 + breath);
    }
    Object.assign(this, { per, T0, shim, prev, deep, turn, l1, l2, l3, env, h1, h2, was, av: lerp(av0, av1, count / 48), ah: lerp(ah0, ah1, count / 48) });
    this.t += count / RATE;
  }
}

export function render(p, o = {}) {
  o = person(o);
  const n = Math.ceil(p.length * RATE), out = new Float32Array(n), v = new Voice(o), rnd = v.rnd, { size, chip } = o, read = tracks(p), BLOCK = 48;
  read.f0 ||= () => o.pitch;     // 何も書かれていないとき
  read.vib ||= () => 0;
  for (let i = 0; i < n; i += BLOCK) {
    const t = i / RATE;
    v.run(out, i, Math.min(BLOCK, n - i), { f0: read.f0(t + (chip ? 0 : .035)), F: [read.F1(t), read.F2(t), read.F3(t), read.F4(t)], av: read.av(t), ah: read.ah(t), nas: read.nas(t), rd: read.rd(t), vib: read.vib(t) });
  }
  // 口先で出る息の音（さ行・か行など）
  for (const b of p.bursts) {
    const h = HISS[b.type], f1 = b.at || h[0][0], mk = (f, w) => { const p = new Band(f, w * 1.3), q = new Band(f, w * 1.3); return { run: v => q.run(p.run(v)) }; },
      A = mk(f1 / size, h[0][1]), B = mk(h[1][0] / size, h[1][1]);
    const s0 = Math.floor(b.t * RATE), len = Math.floor((b.d + (b.tail ?? .012)) * RATE), up = (b.soft || .004) * RATE, dn = (b.tail ?? .012) * RATE;
    for (let i = 0; i < len; i++) {
      const w = rnd(), e = Math.min(1, i / up) * Math.min(1, (len - i) / dn);
      const y = A.run(w) * h[0][2] + B.run(w) * h[1][2];
      if (s0 + i >= 0 && s0 + i < n) out[s0 + i] += y * e * h[2] * b.g * VOICE.hiss * o.hiss;
    }
  }
  if (chip) { // ファミコンふう: 粗い刻みにする
    let h = 0; const hop = RATE / 18000; let c = 0, m = 0; for (const v of out) m = Math.max(m, Math.abs(v)); m ||= 1;
    for (let i = 0; i < n; i++) { if (i >= c) { h = Math.round(out[i] / m * 40) / 40 * m; c += hop; } out[i] = h; }
  }
  return out;
}

// ---- 糸電話 ----------------------------------------------------------------
// 糸は高い音と低い音を運べない。紙コップの底が、中くらいの高さで少し鳴る
export function throughString(x, amount = 1) {
  if (amount <= 0) return x;
  const n = x.length, y = Float32Array.from(x);
  const biq = (b0, b1, b2, a0, a1, a2) => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const v = (b0 * y[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = y[i]; y2 = y1; y1 = v; y[i] = v; } };
  const lp = (f, q) => { const w = 2 * Math.PI * f / RATE, c = Math.cos(w), al = Math.sin(w) / 2 / q; biq((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al); };
  const hp = (f, q) => { const w = 2 * Math.PI * f / RATE, c = Math.cos(w), al = Math.sin(w) / 2 / q; biq((1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al); };
  const pk = (f, q, db) => { const A = 10 ** (db / 40), w = 2 * Math.PI * f / RATE, c = Math.cos(w), al = Math.sin(w) / 2 / q; biq(1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A); };
  const top = 12000 * (3000 / 12000) ** amount;
  hp(60 * (330 / 60) ** amount, .7); lp(top, .8); lp(top * 1.1, .7);
  pk(780, 2.2, 5 * amount); pk(1750, 2.5, 4 * amount);
  const d = Math.floor(.0062 * RATE), g = .22 * amount;   // 糸を行って戻る、短い響き
  for (let i = d; i < n; i++) y[i] += y[i - d] * g;
  return y;
}

// 小さな部屋の響き（まったく響きの無い声は、機械に聞こえる）
export function roomy(x, amount) {
  if (!amount) return x;
  const n = x.length, y = Float32Array.from(x), wet = new Float32Array(n);
  for (const [ms, g] of [[7.3, .5], [11.9, -.38], [17.1, .3], [23.7, -.24]]) { const d = Math.floor(ms / 1000 * RATE); for (let i = d; i < n; i++) wet[i] += x[i - d] * g; }
  const loop = [31.3, 37.9, 43.1].map(ms => { const d = Math.floor(ms / 1000 * RATE), b = new Float32Array(n); let l = 0; for (let i = 0; i < n; i++) { const f = i >= d ? b[i - d] : 0; l += (f - l) * .35; b[i] = wet[i] * .4 + l * .62; } return b; });
  for (let i = 0; i < n; i++) y[i] += (wet[i] * .6 + (loop[0][i] - loop[1][i] + loop[2][i]) * .5) * amount;
  return y;
}

function level(x, peak) { let s = 0, c = 0, m = 0; for (const v of x) { const a = Math.abs(v); if (a > m) m = a; if (a > .003) { s += v * v; c++; } } if (!c) return x; const g = Math.min(.13 / Math.sqrt(s / c), 3 * peak / m); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * g / peak) * peak; return x; }

// text に文字を渡すとしゃべり、音符の並び [{ k, n, b }] を渡すと歌う（o.tempo = 1 分の拍数）
export function speak(text, o = {}) {
  const p = plan(text, o);
  const x = level(throughString(level(roomy(render(p, o), person(o).room), .9), o.string ?? 0), .9);
  return { wave: x, rate: RATE, mouth: p.mouth, length: p.length, skipped: p.skipped, plan: p };
}

export function wav(x, rate = RATE) {
  const b = new ArrayBuffer(44 + x.length * 2), d = new DataView(b), s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); d.setUint32(4, 36 + x.length * 2, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
  return b;
}
