#!/usr/bin/env node
// Makes four views, view by view, for a few descriptions through a running service, and writes down
// for every view how long it took and how many tokens it used. The pictures are kept next to the tables.
//
// Meant for a service that uses a real key, so every call is paid for: one description is four
// pictures. A run that fails part-way still reports the views it did make.
//
//   node server/test/measure-four-view.mjs [--api http://127.0.0.1:5500] [--out <folder>] [--only 1,2]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const API = option('--api', 'http://127.0.0.1:5500');
const OUT = path.resolve(option('--out', fileURLToPath(new URL('./samples/four-view-measure/', import.meta.url))));
const ONLY = option('--only', '').split(',').filter(Boolean).map(Number);

// List prices per million tokens, as far as they are known for this family of models. They were not
// confirmed for the model the service uses, and the gateway may bill differently.
const PRICE_PER_MILLION = { imageOutput: 30, input: 1.5 };
const STEPS = ['front', 'left', 'right', 'back'];
const LABELS = { front: '正面', left: '左侧', right: '右侧', back: '背面' };

const SETS = [
  { slug: 'vase', title: '青瓷长颈瓶', prompt: '宋代破损青瓷长颈瓶，瓶身带细密冰裂开片纹', tags: { category: 'daily', style: 'oriental', material: 'ceramic', condition: 'weathered' } },
  { slug: 'valve', title: '蒸汽阀门', prompt: '锈蚀的红漆蒸汽阀门，漆面剥落', tags: { category: 'industrial', style: 'industrial', material: 'metal', condition: 'rust' } },
  { slug: 'radio', title: '木壳收音机', prompt: '胡桃木复古台式收音机，布面扬声器网罩', tags: { category: 'daily', material: 'wood', condition: 'used' } }
].filter((set, index) => !ONLY.length || ONLY.includes(index + 1));

// The page's own client, used exactly as the page uses it. It looks for the API at the page address.
globalThis.window = { location: { search: '', protocol: 'http:', origin: API } };
await import('../../pbrmax_gen.js');
const { generateFourViews } = window.PBRMAX_GEN;

fs.mkdirSync(OUT, { recursive: true });
console.log(`API ${API}`);
console.log(`pictures and tables go to ${OUT}`);

const download = async (url) => Buffer.from(await (await fetch(url)).arrayBuffer());

function tokens(usage) {
  const outputTotal = usage?.candidatesTokenCount ?? 0;
  return {
    input: usage?.promptTokenCount ?? 0,
    // Without a breakdown, every output token is counted as image.
    image: usage?.candidatesTokensDetails?.find((detail) => detail.modality === 'IMAGE')?.tokenCount ?? outputTotal
  };
}
const cost = (use) => (use.image * PRICE_PER_MILLION.imageOutput + use.input * PRICE_PER_MILLION.input) / 1e6;
const sum = (list) => list.reduce((total, use) => ({ input: total.input + use.input, image: total.image + use.image }), { input: 0, image: 0 });

const results = [];
for (const [index, set] of SETS.entries()) {
  console.log(`\n${index + 1}. ${set.title}`);
  const views = [];
  const fetching = [];
  let previous = Date.now();
  let failure = null;
  try {
    await generateFourViews(
      { prompt: set.prompt, tags: set.tags, refMode: 'shape' },
      {
        // The client does not wait for this callback, so the picture is fetched on the side and joined below.
        onView: (step, data) => {
          const view = { step, seconds: +((Date.now() - previous) / 1000).toFixed(1), tokens: tokens(data.usage), promptVersion: data.prompt_version };
          previous = Date.now();
          views.push(view);
          if (!data.image_url) return;
          fetching.push(download(data.image_url).then((bytes) => {
            view.file = `${set.slug}-${step}.jpg`;
            fs.writeFileSync(path.join(OUT, view.file), bytes);
            console.log(`   ${LABELS[step]}  ${view.seconds}s  ${view.tokens.image} image tokens`);
          }));
        }
      }
    );
  } catch (err) {
    const missing = STEPS.find((step) => !views.some((view) => view.step === step));
    failure = `停在「${LABELS[missing] || '正面'}」：${err.message}`;
    console.log(`   ${failure}`);
  }
  await Promise.all(fetching);
  results.push({ set, views, failure, seconds: +views.reduce((total, view) => total + view.seconds, 0).toFixed(1), tokens: sum(views.map((view) => view.tokens)), cost: +cost(sum(views.map((view) => view.tokens))).toFixed(4) });
  fs.writeFileSync(path.join(OUT, 'measure.json'), JSON.stringify({ api: API, pricePerMillion: PRICE_PER_MILLION, results }, null, 2) + '\n');
}

const complete = results.filter((record) => !record.failure && record.views.length === STEPS.length);
const seconds = (view) => (view ? `${view.seconds}s` : '—');
const lines = [
  '# 逐步生成四视图：耗时与消耗',
  '',
  `每组描述依次生成正面、左侧、右侧、背面。数据来自真实调用（${new Date().toISOString().slice(0, 10)}），图片在同目录。`,
  '',
  '| 描述 | 结果 | 出了几张 | 耗时合计 | 输入 token | 图片 token | 估算费用 |',
  '|---|---|---|---|---|---|---|'
];
for (const { set, views, failure, seconds: total, tokens: use, cost: price } of results) {
  lines.push(`| ${set.title} | ${failure || '出齐'} | ${views.length} | ${seconds.call(null, { seconds: total })} | ${use.input} | ${use.image} | $${price.toFixed(3)} |`);
}
if (complete.length) {
  const use = sum(complete.map((record) => record.tokens));
  const average = (pick) => (complete.reduce((total, record) => total + pick(record), 0) / complete.length).toFixed(1);
  lines.push(`| **出齐的 ${complete.length} 组，平均每组** | | 4 | ${average((record) => record.seconds)}s | ${Math.round(use.input / complete.length)} | ${Math.round(use.image / complete.length)} | $${(cost(use) / complete.length).toFixed(3)} |`);
}
lines.push('', '## 每一步的耗时', '', '| 描述 | 正面 | 左侧 | 右侧 | 背面 |', '|---|---|---|---|---|');
for (const { set, views } of results) {
  lines.push(`| ${set.title} | ${STEPS.map((step) => seconds(views.find((view) => view.step === step))).join(' | ')} |`);
}
lines.push('', '## 费用怎么估的', '', `按每百万图片输出 token $${PRICE_PER_MILLION.imageOutput}、每百万输入 token $${PRICE_PER_MILLION.input} 计算。这两个单价没有在这个型号上核实过，中转站的计费也可能不同，实际以中转站账单为准。`, '');
fs.writeFileSync(path.join(OUT, 'measure.md'), lines.join('\n'));
console.log('\n' + lines.filter((line) => line.startsWith('|')).join('\n'));
