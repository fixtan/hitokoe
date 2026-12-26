# hitokoe

ひらがなを渡すと、日本語をしゃべって、歌う。**43KB（gzip で 16KB）の JavaScript 1 ファイル**だけで動く音声合成です。

- 依存ライブラリなし、WASM なし、録音した声なし、通信なし
- しゃべる・歌う・口の動きの時刻も一緒に出る（VRM などのリップシンクに）
- ブラウザでも Node.js でも動く
- MIT ライセンス

[English](#english)

> 機械っぽい声です。人の声のような自然さはありません。声を学習したモデルではなく、喉と口の響きを計算する「フォルマント合成」で作っています。

[![使用例のアプリ HITOKOE](docs/app.jpg)](https://lain-lab.com/hitokoe)

使用例: **[HITOKOE](https://lain-lab.com/hitokoe)** — このライブラリで作ったページです。口の動きをレントゲンで見ながら、しゃべらせたり、歌わせたり、舌をつかんで鳴らしたりできます。

## 使い方

`hitokoe.js` を置いて、読み込むだけです。

```html
<button id="say">しゃべる</button>
<script type="module">
  import { speak } from './hitokoe.js';

  document.getElementById('say').onclick = () => {
    const { wave, rate } = speak('もしもし、きこえてる？');
    const ctx = new AudioContext();
    const buf = ctx.createBuffer(1, wave.length, rate);
    buf.copyToChannel(wave, 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start();
  };
</script>
```

[examples/index.html](examples/index.html) に、口の形の表示・歌・WAV 保存まで入った例があります。手元で開くときは、`npx serve` などのサーバーを通してください。

### 書き方

- 読めるのは**ひらがなとカタカナ**です。漢字と英字は飛ばし、`skipped` で知らせます
- 言葉のあいだを空けると、抑揚が自然になります: `きょうは さむいね。`
- 空白や句読点の前の「は」「へ」は、「わ」「え」と読みます
- `、` `。` で間が空き、`？` で語尾が上がります
- `'` を書くと、そこで声が下がります: `あ'め`（雨）

### 声

```js
speak('おはよう。', { voice: 'b' });                  // 用意してある声
speak('おはよう。', { voice: 'b', pitch: 360, size: .8 });  // 数字で変える
```

| voice | 声 |
|---|---|
| `a` | やわらかい（はじめの声） |
| `b` | 甘め |
| `c` | 落ち着き |
| `d` | 幼い |
| `e` | 息まじり |
| `chip` | 電子音 |
| `hush` | ひそひそ声 |

| 設定 | 意味 |
|---|---|
| `pitch` | 声の高さ（Hz） |
| `speed` | 速さ。1 がふつう |
| `size` | 口と喉の大きさ。小さいほど子どもの声 |
| `rd` | 声の柔らかさ。0.5 でかたく、3.5 でふわっと |
| `breath` | 息のまざり具合。1 を超えると、ひそひそ声 |
| `lift` | 抑揚の大きさ |
| `lilt` | 「ね・よ・な」で終わるときの、語尾の甘さ |
| `rough` | かすれ |
| `room` | 部屋の響き |
| `string` | 糸電話のこもり具合（0〜1） |

### 歌

音符の並びを渡すと歌います。`k` がかな、`n` が高さ（MIDI 番号）、`b` が拍の長さです。`k` を空にすると休みます。

```js
speak([
  { k: 'さ', n: 69, b: 1 }, { k: 'く', n: 69, b: 1 }, { k: 'ら', n: 71, b: 2 },
], { tempo: 84 });
```

### 口の動き

`mouth` に、口の形が変わる時刻（秒）が入っています。`n` は閉じた口です。

```js
const { mouth } = speak('こんにちは');
// [{ t: 0.08, v: 'o' }, { t: 0.21, v: 'n' }, ...]

// 再生中、毎コマ（t は再生を始めてからの秒数。VRM の例）
const now = mouth.findLast(m => m.t <= t)?.v ?? 'n';
const shape = { a: 'aa', i: 'ih', u: 'ou', e: 'ee', o: 'oh' };
for (const [v, name] of Object.entries(shape)) vrm.expressionManager.setValue(name, v === now ? 1 : 0);
```

### WAV にする

```js
import { writeFileSync } from 'node:fs';
import { speak, wav } from './hitokoe.js';

writeFileSync('out.wav', Buffer.from(wav(speak('おはよう。').wave)));
```

型の定義は [hitokoe.d.ts](hitokoe.d.ts) にあります。抑揚の手直し（`edit`）と、その場で鳴らすための `Voice` クラスもそちらを見てください。

## しくみ

1. ひらがなを拍に分け、高低と長さを決める
2. 声帯の開け閉めを計算で作る（LF モデル）
3. 口の形に合わせた響きを通す。同じ「ブー」という音が、890Hz と 1420Hz を強めると「あ」に、320Hz と 2750Hz なら「い」になる
4. 「さ」や「か」の息の音を足す

数字はどれもコードにそのまま書いてあるので、変えて試せます。

## 苦手なこと

- 自然な読み上げ。長い文章を聞かせる用途には向きません
- 漢字の読み
- 「は」「ふ」「ち」「ざ」などは、ほかの音に聞こえることがあります

## クレジット

言葉の高低の表は、[Open JTalk](https://open-jtalk.sourceforge.net/) で調べた値をもとにしています。Open JTalk のプログラム・辞書・音声は含んでいません。

---

## English

**hitokoe** ("a single utterance") is a tiny Japanese text-to-speech engine in one plain JavaScript file: 43 KB, 16 KB gzipped. No dependencies, no WASM, no voice data, no network.

It is a formant synthesizer, so it sounds like a machine, on purpose and unavoidably. What you get in return is speech, singing and lip-sync timing from a file small enough to drop into any page, game or avatar.

```js
import { speak, wav } from './hitokoe.js';

const { wave, rate, mouth } = speak('こんにちは', { voice: 'b' });
// wave:  Float32Array, mono, 48 kHz
// mouth: [{ t: seconds, v: 'a' | 'i' | 'u' | 'e' | 'o' | 'n' }]

speak([{ k: 'さ', n: 69, b: 1 }, { k: 'く', n: 69, b: 1 }, { k: 'ら', n: 71, b: 2 }], { tempo: 84 }); // sings
```

Input is hiragana or katakana only; kanji and Latin letters are skipped and reported in `skipped`. See [hitokoe.d.ts](hitokoe.d.ts) for every option, and try the demo app at [lain-lab.com/hitokoe](https://lain-lab.com/hitokoe).

Pitch-accent values were looked up with Open JTalk; none of its code, dictionary or voices are included. MIT License.
