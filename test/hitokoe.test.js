import test from 'node:test';
import assert from 'node:assert/strict';
import { speak, plan, wav, Voice, PEOPLE, VOWEL, RATE } from '../hitokoe.js';

const peak = w => w.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

test('すべての声で、音が出て、振り切れない', () => {
  for (const voice of Object.keys(PEOPLE)) { const r = speak('もしもし、きこえてる？', { voice }); assert.equal(r.rate, RATE); assert.ok(peak(r.wave) > .1 && peak(r.wave) <= 1, voice); assert.ok(r.wave.every(Number.isFinite), voice); }
});
test('同じ言葉は、いつも同じ波形になる', () => assert.deepEqual(speak('おはよう。').wave, speak('おはよう。').wave));
test('は・へ の読みと、のばす音', () => {
  const read = s => plan(s).moras.map(m => m.c + m.v).join(' ');
  assert.equal(read('わたしは'), 'wa ta Si wa'); assert.equal(read('うみへ'), 'u mi e'); assert.equal(read('はな'), 'ha na'); assert.equal(read('ネコ'), read('ねこ'));
});
test('読めない文字は飛ばして知らせる', () => { assert.deepEqual(speak('漢字です').skipped, ['漢', '字']); assert.equal(peak(speak('').wave), 0); });
test('口の形は時刻順で、最後は閉じる', () => { const { mouth, length } = speak('きょうは さむいね。'); for (let i = 1; i < mouth.length; i++) assert.ok(mouth[i].t >= mouth[i - 1].t); assert.equal(mouth.at(-1).v, 'n'); assert.ok(mouth.at(-1).t < length); });
test('歌は、母音が拍の頭に合う', () => {
  const m = plan([{ k: 'さ', n: 69, b: 1 }, { k: 'く', n: 69, b: 1 }, { k: 'ら', n: 71, b: 2 }], { tempo: 120 }).moras; assert.deepEqual(m.map(x => x.k), ['さ', 'く', 'ら']);
  for (let i = 1; i < 3; i++) assert.ok(Math.abs(m[i].tv - m[0].tv - i * .5) < .02, `${m[i].k} ${m[i].tv - m[0].tv}`);
});
test('抑揚の手直し', () => { const a = plan('あめ').moras, b = plan('あめ', { edit: { 1: { st: 3, len: 2 } } }).moras; assert.ok(Math.abs(b[1].tone - a[1].tone - 3) < 1e-9); assert.ok(b[1].t1 - b[1].t0 > (a[1].t1 - a[1].t0) * 1.7); });
test('WAV の頭', () => { const d = new DataView(wav(new Float32Array(10))); assert.equal(d.getUint32(0), 0x52494646); assert.equal(d.byteLength, 64); assert.equal(d.getUint32(24, true), RATE); });
test('Voice で、その場で鳴らせる', () => { const v = new Voice({ voice: 'b' }), out = new Float32Array(4800); for (let i = 0; i < 4800; i += 48) v.run(out, i, 48, { f0: 300, F: VOWEL.a, av: 1, ah: 0, nas: 0, rd: 0 }); assert.ok(peak(out) > .05 && out.every(Number.isFinite)); });
