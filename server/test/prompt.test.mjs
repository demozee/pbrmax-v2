// Unit tests for prompt assembly, config validation and hot reload.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { assembleFourFront, assembleFourVariantFront, assembleFourVariantView, assembleFourView, assembleFourViewAnew, assemblePrompt, BLOCK_NAMES, createConfigStore, loadPromptConfig, normalizeTags, parsePlan, validateConfig, VIEW_STEPS } from '../prompt.mjs';

const SERVER_DIR = fileURLToPath(new URL('..', import.meta.url)); // with a trailing slash
const CONFIG = path.join(SERVER_DIR, 'prompt-config.json');
const STORE = path.join(SERVER_DIR, '..', 'pbrmax_store.js');

test('the shipped prompt config is valid', () => {
  assert.deepEqual(validateConfig(loadPromptConfig(CONFIG)), []);
});

test('validateConfig names what is wrong', () => {
  const valid = loadPromptConfig(CONFIG);
  const without = (key) => {
    const copy = structuredClone(valid);
    delete copy[key];
    return copy;
  };
  const cases = [
    [null, ['config must be a JSON object']],
    [without('version'), ['version must be a non-empty string']],
    [{ ...valid, order: ['prompt', 'base_rules', 'tags'] }, ['order must list each of base_rules, prompt, tags, reference exactly once']],
    [{ ...valid, base_rules: { ...valid.base_rules, forbidden: '' } }, ['base_rules.forbidden must be a non-empty string']],
    [{ ...valid, base_rules: { ...valid.base_rules, extra: 7 } }, ['base_rules.extra must be a non-empty string']],
    [{ ...valid, tags: {} }, ['tags must be a non-empty object']],
    [{ ...valid, tag_rules: { precedence: ' ' } }, ['tag_rules.precedence must be a non-empty string']],
    [{ ...valid, reference: {} }, ['reference.shape must be a non-empty string']]
  ];
  for (const [config, expected] of cases) assert.deepEqual(validateConfig(config), expected);

  const brokenTag = structuredClone(valid);
  brokenTag.tags.material.values.wood = { label: '木材' };
  assert.deepEqual(validateConfig(brokenTag), ['tags.material.values.wood must be { label, text }']);
});

test('the prompt is base rules, description, tags, reference — in that order', () => {
  const config = loadPromptConfig(CONFIG);
  const tags = normalizeTags(config, { material: 'ceramic', condition: 'weathered', color: 'green' });
  const text = assemblePrompt(config, { prompt: '宋代破损青瓷长颈瓶', tags, refMode: 'shape', refCount: 1 });

  const blocks = text.split('\n\n');
  assert.equal(blocks.length, 4);
  assert.equal(blocks[0], Object.values(config.base_rules).join('\n'));
  assert.equal(blocks[1], '宋代破损青瓷长颈瓶');
  assert.equal(blocks[2], [
    config.tag_rules.precedence,
    'Material: ceramic, with a glaze layer, subtle glaze pooling and fine surface imperfections.',
    'Condition: weathered, with erosion, pitting, fading and fine cracks.',
    'Color: teal green tones.'
  ].join('\n'));
  assert.equal(blocks[3], config.reference.shape);

  // Without a reference the reference block is left out.
  const noRef = assemblePrompt(config, { prompt: '宋代破损青瓷长颈瓶', tags }).split('\n\n');
  assert.equal(noRef.length, 3);
  // Without tags or a reference, only the rules and the description are left.
  const plain = assemblePrompt(config, { prompt: '宋代破损青瓷长颈瓶' }).split('\n\n');
  assert.deepEqual(plain, [blocks[0], blocks[1]]);
  // Tags alone are enough to generate something.
  const tagsOnly = assemblePrompt(config, { tags }).split('\n\n');
  assert.deepEqual(tagsOnly, [blocks[0], blocks[2]]);
});

test('the order of the blocks comes from the config', () => {
  const config = loadPromptConfig(CONFIG);
  const tags = normalizeTags(config, { style: 'modern' });
  const text = assemblePrompt({ ...config, order: ['tags', 'prompt', 'reference', 'base_rules'] }, { prompt: '台灯', tags, refCount: 2 });
  const blocks = text.split('\n\n');
  assert.equal(blocks.length, 4);
  assert.ok(blocks[0].includes('Style: modern contemporary design with clean, simple forms.'));
  assert.equal(blocks[1], '台灯');
  assert.equal(blocks[2], config.reference.shape);
  assert.equal(blocks[3], Object.values(config.base_rules).join('\n'));
});

test('normalizeTags accepts a value or an array, and rejects what the config does not define', () => {
  const config = loadPromptConfig(CONFIG);
  assert.deepEqual(normalizeTags(config, { material: 'wood' }), [['material', ['wood']]]);
  // '' means "all" in the front-end and is skipped; duplicates are dropped.
  assert.deepEqual(normalizeTags(config, { material: ['metal', 'ceramic', 'metal'], style: '' }), [['material', ['metal', 'ceramic']]]);
  assert.deepEqual(normalizeTags(config, {}), []);
  // The output follows the dimension order of the config, not of the request.
  assert.deepEqual(normalizeTags(config, { color: 'red', category: 'furniture' }), [['category', ['furniture']], ['color', ['red']]]);
  assert.throws(() => normalizeTags(config, { material: 'clay' }), /unknown tag material: "clay"/);
  assert.throws(() => normalizeTags(config, { material: ['metal', 5] }), /unknown tag material: 5/);
  assert.throws(() => normalizeTags(config, { colr: 'red' }), /unknown tag dimension: "colr"/);
  assert.throws(() => normalizeTags(config, { constructor: 'x' }), /unknown tag dimension: "constructor"/);
});

test('several values of one dimension are all written into the prompt', () => {
  const config = loadPromptConfig(CONFIG);
  const tags = normalizeTags(config, { material: ['metal', 'wood'] });
  const text = assemblePrompt(config, { tags });
  assert.ok(text.includes('Material: metal, with physically correct reflectance, micro-scratches and machined or cast surface detail; wood, with visible grain, pores and fine tool marks.'));
});

test('every tag the front-end can send has a phrase with the same label', () => {
  const config = loadPromptConfig(CONFIG);
  const window = { addEventListener() {} };
  vm.runInNewContext(fs.readFileSync(STORE, 'utf8'), { window }); // defines window.PBRMAX_STORE
  const { worldOptions, worldColors } = window.PBRMAX_STORE;

  for (const [dimension, definition] of Object.entries(worldOptions)) {
    for (const { v, n } of definition.opts) {
      if (!v) continue; // "全部"
      assert.equal(config.tags[dimension]?.values[v]?.label, n, `tags.${dimension}.values.${v}`);
    }
  }
  for (const { v, n } of worldColors) {
    assert.equal(config.tags.color?.values[v]?.label, n, `tags.color.values.${v}`);
  }
});

test('the config is reloaded when the file changes; a broken edit keeps the last valid one', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pbrmax-prompt-'));
  try {
    const file = path.join(dir, 'prompt-config.json');
    const valid = loadPromptConfig(CONFIG);
    const write = (config) => fs.writeFileSync(file, JSON.stringify(config));
    write({ ...valid, version: 'v1' });
    const notes = [];
    const store = createConfigStore(file, { log: (message) => notes.push(message) });

    assert.equal(store.get().version, 'v1');
    assert.equal(store.get().version, 'v1'); // unchanged file: no reload
    assert.deepEqual(notes, []);

    write({ ...valid, version: 'v2', base_rules: { ...valid.base_rules, forbidden: `${valid.base_rules.forbidden} MARKER.` } });
    assert.equal(store.get().version, 'v2');
    assert.ok(store.get().base_rules.forbidden.endsWith('MARKER.'));
    assert.deepEqual(notes, ['prompt-config reloaded: version v2']);

    fs.writeFileSync(file, '{ not json');
    assert.equal(store.get().version, 'v2'); // still the last valid config
    assert.equal(notes.length, 2);
    assert.match(notes[1], /not reloaded; keeping version v2 .*invalid JSON/);

    fs.unlinkSync(file);
    assert.equal(store.get().version, 'v2');
    assert.equal(notes.length, 3);
    assert.match(notes[2], /missing/);

    write({ ...valid, version: 'v3' });
    assert.equal(store.get().version, 'v3');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the four-view part of the config is checked', () => {
  const valid = loadPromptConfig(CONFIG);
  const broken = structuredClone(valid);
  delete broken.four_view;
  assert.deepEqual(validateConfig(broken), ['four_view must be an object']);

  const cases = [
    [(four) => { four.synthesis = 'no placeholders here'; }, ['four_view.synthesis must contain {labels}', 'four_view.synthesis must contain {description}']],
    [(four) => { delete four.names.back; }, ['four_view.names must give a name to each of front, left, right, back, top, bottom']],
    [(four) => { delete four.names.top; }, ['four_view.names must give a name to each of front, left, right, back, top, bottom']],
    [(four) => { four.views.left.refs = ['back']; }, ['four_view.views.left.refs must list views that are made before it']],
    [(four) => { four.views.back.refs = []; }, ['four_view.views.back.refs must list views that are made before it']],
    [(four) => { four.views.bottom.refs = ['front', 'left', 'right', 'bottom']; }, ['four_view.views.bottom.refs must list views that are made before it']],
    [(four) => { delete four.views.bottom; }, ['four_view.views.bottom must say how that view is made']],
    [(four) => { four.views.front = { refs: [], description: 'x' }; }, ['four_view.views does not need a front: the front is made from the description alone']],
    [(four) => { four.views.side = { refs: ['front'], description: 'x' }; }, ['four_view.views.side is not a view the service makes (front, left, right, back, top, bottom)']],
    [(four) => { four.views.right.description = ''; }, ['four_view.views.right.description must be a non-empty string']],
    // What is said about a reference is said only for a reference that view can be given.
    [(four) => { four.views.right.with = { back: 'about the back' }; }, ['four_view.views.right.with must give a sentence for each view it lists in refs']],
    [(four) => { four.views.top.with = { left: ' ' }; }, ['four_view.views.top.with must give a sentence for each view it lists in refs']],
    [(four) => { four.background = ''; }, ['four_view.background must be a non-empty string']],
    [(four) => { four.lighting = ' '; }, ['four_view.lighting must be a non-empty string']],
    [(four) => { delete four.variant; }, ['four_view.variant must be an object']],
    [(four) => { delete four.variant.short.left; }, ['four_view.variant.short must give a name to each of front, left, right, back, top, bottom']],
    [(four) => { delete four.variant.short.bottom; }, ['four_view.variant.short must give a name to each of front, left, right, back, top, bottom']],
    [(four) => { four.variant.none = ''; }, ['four_view.variant.none must be a non-empty string']],
    [(four) => { four.variant.front = 'no placeholders'; }, ['four_view.variant.front must contain {labels}', 'four_view.variant.front must contain {count}', 'four_view.variant.front must contain {prompt}']],
    [(four) => { four.variant.view = '{labels} {made} {view}'; }, ['four_view.variant.view must contain {count}', 'four_view.variant.view must contain {prompt}']]
  ];
  for (const [breakIt, expected] of cases) {
    const copy = structuredClone(valid);
    breakIt(copy.four_view);
    assert.deepEqual(validateConfig(copy), expected);
  }
});

test('a variant is made from the four views as they are and the description of the change', () => {
  const config = loadPromptConfig(CONFIG);
  const four = config.four_view;
  const prompt = '车斗改成绿色';
  const labels = 'the FRONT view, the LEFT view, the RIGHT view, the BACK view';
  const tags = normalizeTags(config, { material: 'ceramic' });

  // The front: the current front with the change applied, under the rules of a four-view run.
  const front = assembleFourVariantFront(config, { prompt, tags });
  const blocks = front.split('\n\n');
  assert.equal(blocks[0], config.base_rules.priority);
  assert.ok(blocks[1].startsWith('You are a multi-view product photography editor. You are given the four CURRENT views of ONE object, in order: '));
  assert.ok(blocks[1].includes(labels));
  assert.ok(blocks[1].includes('Generate its NEW FRONT view: the CURRENT FRONT view with this change applied: ' + prompt + '.'));
  assert.equal(blocks[2], `${four.framing} ${four.front_camera}`);
  assert.ok(blocks.includes(four.background), 'a cut-out, like every four-view run');
  assert.ok(blocks.includes(four.lighting));
  assert.ok(blocks.includes(config.base_rules.material));
  assert.ok(blocks.includes(config.base_rules.forbidden));
  assert.ok(front.endsWith('Material: ' + config.tags.material.values.ceramic.text + '.'), 'tags chosen on purpose go along, as the last line');
  assert.ok(!/[{}]/.test(front), 'no placeholder is left in');
  // It is the same object, not a new one: no single-image rules, and no shape reference.
  assert.ok(!front.includes('three-quarter product view'));
  assert.ok(!front.includes(config.reference.shape));

  // A side or the back: the current view from that side with the same change, the new front showing what it is.
  const left = assembleFourVariantView(config, 'left', { prompt, made: ['front'] });
  assert.ok(left.startsWith('You are a multi-view product photography editor.'));
  assert.ok(left.includes('First its four CURRENT views, in order: ' + labels + '.'));
  assert.ok(left.includes('Then the NEW views made so far, in order: the NEW FRONT view.'));
  assert.ok(left.includes('The NEW FRONT view is the CURRENT FRONT view with this change applied: ' + prompt + '.'));
  assert.ok(left.includes('Generate the NEW LEFT view: the CURRENT LEFT view with the same change applied.'));
  assert.ok(left.includes('as they are in the CURRENT LEFT view'));
  assert.ok(left.includes(four.match_references));
  assert.ok(left.includes(four.background));
  assert.ok(!/[{}]/.test(left));
  assert.match(assembleFourVariantView(config, 'right', { prompt, made: [] }), /in order: none\./);
  assert.match(assembleFourVariantView(config, 'back', { prompt, made: ['front', 'left', 'right'] }), /in order: the NEW FRONT view, the NEW LEFT view, the NEW RIGHT view\./);
  assert.ok(assembleFourVariantView(config, 'back', { prompt, tags }).endsWith(config.tags.material.values.ceramic.text + '.'));

  // The description is the caller's text and goes in as it is: "$&" in it is not read as a pattern.
  const odd = '换成 $& 和 $1 还有 $$';
  assert.ok(assembleFourVariantFront(config, { prompt: odd }).includes('with this change applied: ' + odd + '.'));
});

test('the front of a four-view run faces the camera, where a concept image is turned', () => {
  const config = loadPromptConfig(CONFIG);
  const tags = normalizeTags(config, { material: 'ceramic' });
  const blocks = assembleFourFront(config, { prompt: '宋代破损青瓷长颈瓶', tags, refCount: 1 }).split('\n\n');
  assert.equal(blocks.length, 4);
  assert.ok(blocks[0].startsWith(config.base_rules.priority));
  assert.ok(blocks[0].includes('straight-on FRONT view'));
  assert.ok(blocks[0].includes(config.four_view.background));
  assert.ok(!blocks[0].includes(config.base_rules.background));
  assert.ok(blocks[0].includes(config.base_rules.forbidden));
  assert.ok(!blocks[0].includes('three-quarter product view'));
  assert.deepEqual(blocks.slice(1), assemblePrompt(config, { prompt: '宋代破损青瓷长颈瓶', tags, refCount: 1 }).split('\n\n').slice(1));
  // A concept image still asks for the three-quarter view and the dark backdrop.
  assert.ok(assemblePrompt(config, { prompt: '宋代破损青瓷长颈瓶' }).includes('three-quarter product view'));
  assert.ok(assemblePrompt(config, { prompt: '宋代破损青瓷长颈瓶' }).includes(config.base_rules.background));
});

test('four views are cut-outs on a transparent background, like the four views of the library', () => {
  const config = loadPromptConfig(CONFIG);
  const four = config.four_view;
  for (const text of [assembleFourFront(config, { prompt: '台灯' }), assembleFourView(config, 'left', []), assembleFourView(config, 'back', [])]) {
    assert.ok(text.includes(four.background), 'asks for the transparent background');
    assert.ok(text.includes(four.lighting), 'uses the lighting of a cut-out');
    assert.ok(!text.includes(config.base_rules.background), 'does not ask for the dark backdrop of a concept image');
    assert.ok(!/contact shadow directly beneath/.test(text), 'a cut-out has no shadow on the ground');
    assert.ok(text.includes(config.base_rules.material), 'keeps the material rule');
  }
});

test('a side or the back is described by the views made before it, not by the original description', () => {
  const config = loadPromptConfig(CONFIG);
  const tags = normalizeTags(config, { condition: 'rust' });
  const text = assembleFourView(config, 'back', { tags });
  const { back } = config.four_view.views;
  assert.ok(text.startsWith(`You are a multi-view product photography synthesizer. You are given reference images of ONE subject, in order: the FRONT view, the view from 90 degrees to the LEFT of the front, the view from 90 degrees to the RIGHT of the front. Generate the exact same subject seen from ${back.description}`));
  assert.ok(text.includes(config.four_view.match_references));
  assert.ok(text.includes(config.four_view.framing));
  assert.ok(text.includes(config.four_view.lighting));
  assert.ok(text.endsWith('Condition: rusted, with patchy orange-brown oxidation and flaking corrosion.'));
  assert.ok(!/[{}]/.test(assembleFourView(config, 'left', { tags: [] })), 'no placeholder is left in');
  // The left view has only the front to go by.
  assert.match(assembleFourView(config, 'left', { tags: [] }), /in order: the FRONT view\. Generate/);
});

test('a view is built only on the views the run makes: the prompt names the references it is given', () => {
  const config = loadPromptConfig(CONFIG);
  const { right, top, bottom } = config.four_view.views;

  // With every reference it can use, the right view is the same text as before the view sets became
  // configurable: the description, then what is said about the left view.
  const all = assembleFourView(config, 'right', { refs: ['front', 'left'] });
  assert.ok(all.includes(`${right.description} ${right.with.left}`));
  // A run of front and right only: the left view is not given, so nothing is said about it.
  const withoutLeft = assembleFourView(config, 'right', { refs: ['front'] });
  assert.ok(withoutLeft.includes(`seen from ${right.description}, consistent`), 'the description ends where the sentence about the left view would follow');
  assert.ok(!withoutLeft.includes('opposite the LEFT view'));
  assert.match(withoutLeft, /in order: the FRONT view\. Generate the exact same subject seen from 90 degrees to the RIGHT of the FRONT reference/);

  // The top view: the sides are given or not, and what they contribute is said once even when both are.
  const topWithSides = assembleFourView(config, 'top', { refs: ['front', 'left', 'right'] });
  assert.match(topWithSides, /in order: the FRONT view, the view from 90 degrees to the LEFT of the front, the view from 90 degrees to the RIGHT of the front\. Generate the exact same subject seen from 90 degrees ABOVE the FRONT reference/);
  assert.equal(topWithSides.split(top.with.left).length, 2, 'what the side references show is said once');
  const topAlone = assembleFourView(config, 'top', { refs: ['front'] });
  assert.match(topAlone, /in order: the FRONT view\. Generate the exact same subject seen from 90 degrees ABOVE the FRONT reference/);
  assert.ok(!topAlone.includes(top.with.left), 'no side reference is given, so none is explained');
  for (const text of [topWithSides, topAlone, assembleFourView(config, 'bottom', { refs: ['front'] })]) assert.ok(!/[{}]/.test(text));

  // Without `refs` every reference the configuration names is meant, as before.
  assert.equal(assembleFourView(config, 'back'), assembleFourView(config, 'back', { refs: ['front', 'left', 'right'] }));
});

test('top and bottom mean what an orthographic projection means: the front stays at the bottom of the top view and at the top of the bottom view', () => {
  const config = loadPromptConfig(CONFIG);
  const { top, bottom } = config.four_view.views;
  // The camera rises from where the front picture was taken and points down, then drops and points up.
  assert.match(top.description, /90 degrees ABOVE the FRONT reference/);
  assert.match(top.description, /front of the subject lies along the BOTTOM edge/);
  assert.match(top.description, /LEFT in the FRONT reference still lies on the LEFT/);
  assert.match(bottom.description, /90 degrees BELOW the FRONT reference/);
  assert.match(bottom.description, /front of the subject lies along the TOP edge/);
  assert.match(bottom.description, /LEFT in the FRONT reference still lies on the LEFT/);
  for (const text of [top.description, bottom.description]) assert.ok(!/subject's (LEFT|RIGHT)/.test(text), text);
});

test('parsePlan: the views of a run, in the order they are made, with the front always among them', () => {
  assert.deepEqual(parsePlan(undefined, VIEW_STEPS), ['front', 'left', 'right', 'back']); // the default
  assert.deepEqual(parsePlan(null, VIEW_STEPS), ['front', 'left', 'right', 'back']);
  // The order asked for does not matter: a view can only be built on views made before it.
  assert.deepEqual(parsePlan(['back', 'front', 'top'], VIEW_STEPS), ['front', 'back', 'top']);
  assert.deepEqual(parsePlan(['front', 'left', 'left'], VIEW_STEPS), ['front', 'left']);
  assert.deepEqual(parsePlan(['front', 'left', 'right', 'back', 'top', 'bottom'], VIEW_STEPS), VIEW_STEPS);
  assert.throws(() => parsePlan('front', VIEW_STEPS), /steps must be an array of view names/);
  assert.throws(() => parsePlan({}, VIEW_STEPS), /steps must be an array of view names/);
  assert.throws(() => parsePlan(['front', 'side'], VIEW_STEPS), /invalid step in steps \(front\|left\|right\|back\|top\|bottom\)/);
  assert.throws(() => parsePlan(['front', 7], VIEW_STEPS), /invalid step in steps/);
  assert.throws(() => parsePlan(['left', 'back'], VIEW_STEPS), /steps must include the front view: every other view is made from it/);
  assert.throws(() => parsePlan([], VIEW_STEPS), /steps must include the front view/);
});

test('a variant of any set of views: every step is given those views as they are, and the prompt says how many', () => {
  const config = loadPromptConfig(CONFIG);
  const six = VIEW_STEPS;
  const labels = (steps) => steps.map((step) => `the ${config.four_view.variant.short[step]}`).join(', ');
  const prompt = '底座加一圈莲花';

  // Six views: the count in the prompt follows the set.
  const front = assembleFourVariantFront(config, { prompt, steps: six });
  assert.ok(front.includes('You are given the six CURRENT views of ONE object, in order: ' + labels(six) + '.'));
  assert.ok(!/[{}]/.test(front));
  const bottom = assembleFourVariantView(config, 'bottom', { prompt, steps: six, made: ['front', 'left', 'right'] });
  assert.ok(bottom.includes('First its six CURRENT views, in order: ' + labels(six) + '.'));
  assert.ok(bottom.includes('Then the NEW views made so far, in order: the NEW FRONT view, the NEW LEFT view, the NEW RIGHT view.'));
  assert.ok(bottom.includes('Generate the NEW BOTTOM view: the CURRENT BOTTOM view with the same change applied.'));

  // Two views: only those two are named, in their order, and the back view is made from the front alone.
  const two = ['front', 'back'];
  assert.ok(assembleFourVariantFront(config, { prompt, steps: two }).includes('You are given the two CURRENT views of ONE object, in order: the FRONT view, the BACK view.'));
  const back = assembleFourVariantView(config, 'back', { prompt, steps: two, made: ['front'] });
  assert.ok(back.includes('First its two CURRENT views, in order: the FRONT view, the BACK view. Then the NEW views made so far, in order: the NEW FRONT view.'));
  assert.ok(back.includes('Generate the NEW BACK view: the CURRENT BACK view with the same change applied.'));

  // Without steps it is the four, worded as it was when the variant was measured on 2026-12-18.
  assert.ok(assembleFourVariantFront(config, { prompt }).includes('You are given the four CURRENT views of ONE object, in order: the FRONT view, the LEFT view, the RIGHT view, the BACK view.'));

  // One view alone (since 2026-12-24): its own sentence, since "the one CURRENT views" would not do.
  const alone = assembleFourVariantFront(config, { prompt, steps: ['front'] });
  assert.ok(alone.includes('You are given the CURRENT FRONT view of ONE object. Generate its NEW FRONT view: the CURRENT FRONT view with this change applied: ' + prompt + '.'));
  assert.ok(!alone.includes('CURRENT views'));
  assert.ok(!/[{}]/.test(alone));
  // One view of a set made anew on its own: no new view is named before it.
  assert.ok(assembleFourVariantView(config, 'back', { prompt, made: [] }).includes('Then the NEW views made so far, in order: none. The NEW FRONT view is the CURRENT FRONT view with this change applied: ' + prompt + '. Generate the NEW BACK view: the CURRENT BACK view with the same change applied.'));
});

test('four_view.variant.front_one is optional, and checked when it is there', () => {
  const config = loadPromptConfig(CONFIG);
  assert.ok(config.four_view.variant.front_one.includes('{prompt}'));
  const broken = structuredClone(config);
  broken.four_view.variant.front_one = 'no placeholder';
  assert.deepEqual(validateConfig(broken), ['four_view.variant.front_one must be a non-empty string that contains {prompt}']);
  delete broken.four_view.variant.front_one;
  assert.deepEqual(validateConfig(broken), []);
});

test('a view made anew is described by every other view it is given, from after it as much as from before it', () => {
  const config = loadPromptConfig(CONFIG);
  const four = config.four_view;
  const names = (refs) => refs.map((name) => four.names[name]).join(', ');

  // A later view: the other views are its references, the ones made after it too.
  const left = assembleFourViewAnew(config, 'left', { refs: ['front', 'right', 'back'] });
  assert.ok(left.includes(`in order: ${names(['front', 'right', 'back'])}. Generate the exact same subject seen from ${four.views.left.description}, consistent`), left.slice(0, 400));
  // What a view's configuration says about a reference is said only when that reference is given.
  const right = assembleFourViewAnew(config, 'right', { refs: ['front', 'left', 'back'] });
  assert.ok(right.includes(`${four.views.right.description} ${four.views.right.with.left}`));
  assert.ok(!assembleFourViewAnew(config, 'right', { refs: ['front', 'back'] }).includes(four.views.right.with.left));

  // The front: its own words for the angle (a run makes it from the description, so four_view.views has none),
  // the camera rule every front has, and what each of the other views shows about the front picture, for the
  // ones given only.
  const front = assembleFourViewAnew(config, 'front', { refs: ['left', 'right', 'back'] });
  assert.ok(front.includes(`in order: ${names(['left', 'right', 'back'])}. Generate the exact same subject seen from ${four.anew.front.description}`), front.slice(0, 500));
  for (const name of ['left', 'right', 'back']) assert.ok(front.includes(four.anew.front.with[name]), name);
  for (const name of ['top', 'bottom']) assert.ok(!front.includes(four.anew.front.with[name]), name);
  assert.ok(front.includes(four.front_camera));
  assert.ok(front.indexOf(four.match_references) < front.indexOf(four.front_camera), 'as large and as placed as in the other views, then the camera');
  assert.ok(!front.includes('SHAPE reference'), 'made from the other views, not from a reference of its own');
  for (const text of [left, right, front]) assert.ok(!/[{}]/.test(text));
});

test('four_view.anew is optional, and checked when it is there', () => {
  const config = loadPromptConfig(CONFIG);
  const broken = structuredClone(config);
  broken.four_view.anew.front.description = ' ';
  broken.four_view.anew.front.with.front = 'the view being made is not one of the others';
  broken.four_view.anew.sideways = { description: 'x' };
  assert.deepEqual(validateConfig(broken), [
    'four_view.anew.front.description must be a non-empty string',
    'four_view.anew.front.with must give a sentence for each of the other views it names',
    'four_view.anew.sideways is not a view the service makes (front, left, right, back, top, bottom)'
  ]);
  assert.deepEqual(validateConfig({ ...config, four_view: { ...config.four_view, anew: [] } }), ['four_view.anew must be an object']);
  // Without it every other view can still be made anew; the front cannot, and that is said before anything is asked of the model.
  const without = structuredClone(config);
  delete without.four_view.anew;
  assert.deepEqual(validateConfig(without), []);
  assert.doesNotThrow(() => assembleFourViewAnew(without, 'back', { refs: ['front'] }));
  assert.throws(() => assembleFourViewAnew(without, 'front', { refs: ['left'] }), /the front view cannot be made anew: four_view.anew.front does not say how it looks/);
});

test('left and right mean what the library means: seen from that side of the front picture', () => {
  // In the library's own four-view sets the object's front points to the RIGHT in left.png and to the
  // LEFT in right.png (camera moved to that side of the first picture). On 2026-12-17 the prompts
  // said "the subject's LEFT profile", which gave the opposite; a user caught it in the page.
  const config = loadPromptConfig(CONFIG);
  const { left, right, back } = config.four_view.views;
  assert.match(left.description, /to the LEFT of the FRONT reference/);
  assert.match(left.description, /front of the subject points to the RIGHT edge/);
  assert.match(right.description, /to the RIGHT of the FRONT reference/);
  assert.match(right.description, /front of the subject points to the LEFT edge/);
  assert.match(back.description, /lies on the LEFT in the FRONT reference lies on the RIGHT/);
  // Neither way of naming the side is left ambiguous.
  for (const text of [left.description, right.description, back.description]) assert.ok(!/subject's (LEFT|RIGHT)/.test(text), text);
});

test('BLOCK_NAMES is the order the product asks for', () => {
  assert.deepEqual(BLOCK_NAMES, ['base_rules', 'prompt', 'tags', 'reference']);
});
