// Prompt assembly and hot-reloaded config for POST /api/genconcept.
// Pure logic: no HTTP here, so it can be unit-tested directly.
import fs from 'node:fs';

// Names of the four blocks of the final prompt, in the order the product asks for:
// [PBRMAX base rules] + [user description] + [4D tag phrases] + [reference constraints].
export const BLOCK_NAMES = ['base_rules', 'prompt', 'tags', 'reference'];
export const IMAGE_SIZES = ['512', '1K', '2K', '4K'];
// Every view a run can be made of, in the order they are made: each view after the front is built on the
// views made before it, so the order is fixed.
export const VIEW_STEPS = ['front', 'left', 'right', 'back', 'top', 'bottom'];
// What a run is made of when the caller does not say: the four views the library has for every asset.
export const FOUR_STEPS = VIEW_STEPS.slice(0, 4);
// "four", "five", …: the number of views a variant is made from, as a word in its prompt.
const COUNT_WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six'];

// The five things the base rules must constrain (product requirement).
const REQUIRED_RULES = ['subject', 'background', 'lighting', 'material', 'forbidden'];

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
// Fills a placeholder with the caller's text, as it is: a "$&" in it must not be read as a pattern.
// Every occurrence is filled, not only the first.
const put = (text, placeholder, value) => text.split(placeholder).join(value);

// Checks a config object and returns a list of problems; an empty list means it is valid.
export function validateConfig(config) {
  if (!isObject(config)) return ['config must be a JSON object'];
  const problems = [];
  if (!isText(config.version)) problems.push('version must be a non-empty string');

  if (config.order !== undefined) {
    const names = Array.isArray(config.order) ? [...config.order].sort() : [];
    if (names.join() !== [...BLOCK_NAMES].sort().join()) {
      problems.push(`order must list each of ${BLOCK_NAMES.join(', ')} exactly once`);
    }
  }

  if (!isObject(config.base_rules)) {
    problems.push('base_rules must be an object');
  } else {
    const reported = new Set();
    for (const [name, text] of Object.entries(config.base_rules)) {
      if (!isText(text)) {
        problems.push(`base_rules.${name} must be a non-empty string`);
        reported.add(name);
      }
    }
    for (const name of REQUIRED_RULES) {
      if (!reported.has(name) && !isText(config.base_rules[name])) problems.push(`base_rules.${name} must be a non-empty string`);
    }
  }

  if (config.tag_rules?.precedence !== undefined && !isText(config.tag_rules.precedence)) {
    problems.push('tag_rules.precedence must be a non-empty string');
  }

  if (!isObject(config.tags) || Object.keys(config.tags).length === 0) {
    problems.push('tags must be a non-empty object');
  } else {
    for (const [dimension, definition] of Object.entries(config.tags)) {
      if (!isObject(definition) || !isText(definition.lead) || !isObject(definition.values)) {
        problems.push(`tags.${dimension} must be { lead, values }`);
        continue;
      }
      for (const [value, entry] of Object.entries(definition.values)) {
        if (!isObject(entry) || !isText(entry.label) || !isText(entry.text)) {
          problems.push(`tags.${dimension}.values.${value} must be { label, text }`);
        }
      }
    }
  }

  if (!isObject(config.reference) || !isText(config.reference.shape)) {
    problems.push('reference.shape must be a non-empty string');
  } else {
    for (const [mode, text] of Object.entries(config.reference)) {
      if (!isText(text)) problems.push(`reference.${mode} must be a non-empty string`);
    }
  }

  if (!isObject(config.four_view)) {
    problems.push('four_view must be an object');
  } else {
    const four = config.four_view;
    for (const key of ['framing', 'front_camera', 'background', 'lighting', 'match_references', 'synthesis']) {
      if (!isText(four[key])) problems.push(`four_view.${key} must be a non-empty string`);
    }
    if (isText(four.synthesis)) {
      for (const placeholder of ['{labels}', '{description}']) {
        if (!four.synthesis.includes(placeholder)) problems.push(`four_view.synthesis must contain ${placeholder}`);
      }
    }
    if (four.lighting_other !== undefined && !isText(four.lighting_other)) {
      problems.push('four_view.lighting_other must be a non-empty string');
    }
    if (!isObject(four.names) || VIEW_STEPS.some((step) => !isText(four.names[step]))) {
      problems.push(`four_view.names must give a name to each of ${VIEW_STEPS.join(', ')}`);
    }
    if (!isObject(four.views)) {
      problems.push('four_view.views must be an object');
    } else {
      // The front is made from the description alone; every other view says how it is made.
      for (const step of VIEW_STEPS.slice(1)) {
        if (!isObject(four.views[step])) problems.push(`four_view.views.${step} must say how that view is made`);
      }
      // Every later view can only be built on views that come before it.
      for (const [step, view] of Object.entries(four.views)) {
        if (step === 'front') {
          problems.push('four_view.views does not need a front: the front is made from the description alone');
          continue;
        }
        if (!VIEW_STEPS.includes(step)) {
          problems.push(`four_view.views.${step} is not a view the service makes (${VIEW_STEPS.join(', ')})`);
          continue;
        }
        const before = VIEW_STEPS.slice(0, VIEW_STEPS.indexOf(step));
        if (!Array.isArray(view?.refs) || !view.refs.length || view.refs.some((name) => !before.includes(name))) {
          problems.push(`four_view.views.${step}.refs must list views that are made before it`);
        }
        if (!isText(view?.description)) problems.push(`four_view.views.${step}.description must be a non-empty string`);
        // What is said only when a certain earlier view is given: one sentence per such view.
        if (view?.with !== undefined) {
          const wrong = !isObject(view.with) || Object.entries(view.with).some(([name, text]) => !view.refs?.includes(name) || !isText(text));
          if (wrong) problems.push(`four_view.views.${step}.with must give a sentence for each view it lists in refs`);
        }
      }
    }
    // A variant: new views made from the views of the object as it is now and a description of the change.
    const variant = four.variant;
    if (!isObject(variant)) {
      problems.push('four_view.variant must be an object');
    } else {
      if (!isObject(variant.short) || VIEW_STEPS.some((step) => !isText(variant.short[step]))) {
        problems.push(`four_view.variant.short must give a name to each of ${VIEW_STEPS.join(', ')}`);
      }
      if (!isText(variant.none)) problems.push('four_view.variant.none must be a non-empty string');
      for (const [key, placeholders] of [['front', ['{labels}', '{count}', '{prompt}']], ['view', ['{labels}', '{count}', '{made}', '{prompt}', '{view}']]]) {
        if (!isText(variant[key])) {
          problems.push(`four_view.variant.${key} must be a non-empty string`);
          continue;
        }
        for (const placeholder of placeholders) {
          if (!variant[key].includes(placeholder)) problems.push(`four_view.variant.${key} must contain ${placeholder}`);
        }
      }
      // How a variant of one view alone is asked for. It may be left out: then the front template is
      // used, with "one" for the count.
      if (variant.front_one !== undefined && (!isText(variant.front_one) || !variant.front_one.includes('{prompt}'))) {
        problems.push('four_view.variant.front_one must be a non-empty string that contains {prompt}');
      }
    }
    // A view made anew: from every other view of the object as it is now. The other views say what the object
    // is; the view itself says how it looks from its own side, as four_view.views does for a step of a run.
    // Only the front has nothing there (it is made from the description), so this may be left out; then a
    // front cannot be made anew.
    if (four.anew !== undefined && !isObject(four.anew)) problems.push('four_view.anew must be an object');
    for (const [step, view] of Object.entries(isObject(four.anew) ? four.anew : {})) {
      if (!VIEW_STEPS.includes(step)) {
        problems.push(`four_view.anew.${step} is not a view the service makes (${VIEW_STEPS.join(', ')})`);
        continue;
      }
      if (!isText(view?.description)) problems.push(`four_view.anew.${step}.description must be a non-empty string`);
      // What is said only when a certain other view is given: one sentence per such view.
      if (view?.with !== undefined) {
        const others = VIEW_STEPS.filter((name) => name !== step);
        const wrong = !isObject(view.with) || Object.entries(view.with).some(([name, text]) => !others.includes(name) || !isText(text));
        if (wrong) problems.push(`four_view.anew.${step}.with must give a sentence for each of the other views it names`);
      }
    }
  }
  return problems;
}

// Reads, parses and validates a config file. Throws when the file cannot be used.
export function loadPromptConfig(file) {
  let config;
  try {
    config = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`${file}: ${err instanceof SyntaxError ? 'invalid JSON' : err.message}`);
  }
  const problems = validateConfig(config);
  if (problems.length) throw new Error(`${file}: ${problems.join('; ')}`);
  return config;
}

function fileStamp(file) {
  try {
    const stats = fs.statSync(file);
    return `${stats.mtimeMs}:${stats.size}`;
  } catch {
    return null;
  }
}

// Holds the current config and picks up edits to the file on the next request, without a
// restart. If the edited file is invalid, the last valid config stays in use.
export function createConfigStore(file, { log = console.error } = {}) {
  let config = loadPromptConfig(file); // throws at startup when the first load fails
  let stamp = fileStamp(file);
  let lastNote = '';
  const note = (message) => {
    if (message === lastNote) return;
    lastNote = message;
    log(message);
  };
  return {
    get() {
      const next = fileStamp(file);
      if (!next) {
        note(`prompt-config missing: ${file}; keeping version ${config.version}`);
        return config;
      }
      if (next === stamp) return config;
      try {
        config = loadPromptConfig(file);
        stamp = next;
        lastNote = '';
        log(`prompt-config reloaded: version ${config.version}`);
      } catch (err) {
        // Keep the previous stamp so the file is re-read on the next request until it is valid.
        note(`prompt-config not reloaded; keeping version ${config.version} (${err.message})`);
      }
      return config;
    }
  };
}

// Turns the `tags` of a request ({ dimension: value or [values] }) into
// [[dimension, [values]], ...] in the dimension order of the config.
// Throws for a dimension or value the config does not define; the message is the API error.
export function normalizeTags(config, tags) {
  for (const dimension of Object.keys(tags)) {
    if (!Object.hasOwn(config.tags, dimension)) throw new Error(`unknown tag dimension: ${JSON.stringify(dimension)}`);
  }
  const out = [];
  for (const [dimension, definition] of Object.entries(config.tags)) {
    const raw = tags[dimension];
    if (raw === undefined || raw === null || raw === '') continue;
    const values = [];
    for (const value of Array.isArray(raw) ? raw : [raw]) {
      if (typeof value !== 'string' || !Object.hasOwn(definition.values, value)) {
        throw new Error(`unknown tag ${dimension}: ${JSON.stringify(value)}`);
      }
      if (!values.includes(value)) values.push(value);
    }
    if (values.length) out.push([dimension, values]);
  }
  return out;
}

// The views a run is made of, from the `steps` of a request: view names that include the front. Without
// `steps` it is the default four. Duplicates are dropped and the order of making is restored.
// Throws when it cannot be used; the message is the API error. `names` are every step the service knows.
export function parsePlan(steps, names) {
  if (steps === undefined || steps === null) return names.filter((name) => FOUR_STEPS.includes(name));
  if (!Array.isArray(steps)) throw new Error('steps must be an array of view names');
  const wanted = new Set();
  for (const step of steps) {
    if (typeof step !== 'string' || !names.includes(step)) throw new Error(`invalid step in steps (${names.join('|')})`);
    wanted.add(step);
  }
  if (!wanted.has('front')) throw new Error('steps must include the front view: every other view is made from it');
  return names.filter((name) => wanted.has(name));
}

// One line per dimension for the tags of a request, e.g. "Material: ceramic, with a glaze layer…".
function tagLines(config, tags) {
  return tags.map(([dimension, values]) => {
    const definition = config.tags[dimension];
    const phrases = values.map((value) => definition.values[value].text).join('; ');
    return `${definition.lead}: ${phrases}.`;
  });
}

// Builds the final prompt text. `tags` is the output of normalizeTags; `rules` replaces the
// base rules when a route needs its own (the front view of a four-view run does).
export function assemblePrompt(config, { prompt = '', tags = [], refMode = 'shape', refCount = 0, rules } = {}) {
  const lines = tagLines(config, tags);
  const blocks = {
    base_rules: Object.values(rules || config.base_rules).filter(Boolean).join('\n'),
    prompt,
    // No tag lines: no tags block at all (the precedence sentence alone would mean nothing).
    tags: lines.length ? [config.tag_rules?.precedence, ...lines].filter(Boolean).join('\n') : '',
    reference: refCount ? config.reference[refMode] : ''
  };
  const order = config.order || BLOCK_NAMES;
  return order.map((name) => blocks[name]).filter(Boolean).join('\n\n');
}

// The studio rules that every view of a four-view run shares, framing first. Four views are cut-outs
// on a transparent background, like the four-view pictures of the library, so they have their own
// background and lighting rules instead of the dark backdrop of a concept image.
function fourViewStudio(config, step = 'left') {
  const rules = config.base_rules;
  const four = config.four_view;
  const lighting = step === 'front' ? four.lighting : (four.lighting_other || four.lighting);
  return [four.framing, four.background, lighting, rules.material, rules.forbidden].join('\n');
}

// The front view: the concept prompt with the camera turned to face the front, as a cut-out.
export function assembleFourFront(config, input) {
  const rules = config.base_rules;
  const four = config.four_view;
  return assemblePrompt(config, {
    ...input,
    rules: {
      priority: rules.priority,
      subject: `${four.framing} ${four.front_camera}`,
      background: four.background,
      lighting: four.lighting,
      material: rules.material,
      forbidden: rules.forbidden
    }
  });
}

// A side or the back: the same subject from another angle, built on the views made before it.
// The user's description is left out on purpose: the references alone define the subject, so the
// views stay consistent with each other.
// `refs` are the views of the run this step is given; by default every view its configuration names.
// A run does not make every view (the caller chooses which), so a view may be given fewer references:
// what its configuration says about a reference that is not given is left out.
// `view` says how the view looks, when it is not one of the run's own steps: a view made anew, which is
// given views from after it too (assembleFourViewAnew).
export function assembleFourView(config, step, { tags = [], refs, view: definition } = {}) {
  const four = config.four_view;
  const view = definition || four.views[step];
  const given = refs || view.refs;
  const description = [view.description, ...new Set(given.map((name) => view.with?.[name]).filter(Boolean))].join(' ');
  const text = put(put(four.synthesis, '{labels}', given.map((name) => four.names[name]).join(', ')), '{description}', description);
  // The front comes this way only when it is made anew: it gets the camera rule every front has.
  return [text, four.match_references, step === 'front' ? four.front_camera : '', fourViewStudio(config, step), tagLines(config, tags).join('\n')].filter(Boolean).join('\n\n');
}

// A view made anew (重绘): from every other view of the object as it is now, and not from its own picture,
// so that it is another picture of the same object and not a copy of the one it replaces. `refs` are the
// views given, in the order they are made; what the view's configuration says about one of them is said
// only when it is given. The user's description is left out, as for every view after the front.
// The front has no entry in four_view.views (it is made from the description), so how it looks is said in
// four_view.anew.front. Without that a front cannot be made anew.
export function assembleFourViewAnew(config, step, { tags = [], refs = [] } = {}) {
  const four = config.four_view;
  const view = four.anew?.[step] || four.views[step];
  if (!isText(view?.description)) throw new Error(`the ${step} view cannot be made anew: four_view.anew.${step} does not say how it looks`);
  return assembleFourView(config, step, { tags, refs, view });
}

// The views of the object as it is now, named in one line: "the FRONT view, the LEFT view, …".
const variantLabels = (config, steps) => steps.map((step) => `the ${config.four_view.variant.short[step]}`).join(', ');

// A variant: four new views made from the four views of the object as it is now and a description of the
// change. The front is the current front with the change applied; every later view is the current view
// from that side with the same change applied, the new front being what shows the change.
// `steps` are the views of the run, so the prompt can say how many there are. The description is the
// caller's text and goes in as it is.
// With one view (the front alone) the prompt is that there is one: "the one CURRENT views" would not do.
export function assembleFourVariantFront(config, { prompt, tags = [], steps = FOUR_STEPS, refCount = 0 }) {
  const rules = config.base_rules;
  const four = config.four_view;
  const text = steps.length === 1 && four.variant.front_one
    ? put(four.variant.front_one, '{prompt}', prompt)
    : put(put(put(four.variant.front, '{labels}', variantLabels(config, steps)), '{count}', COUNT_WORDS[steps.length]), '{prompt}', prompt);
  const refNote = refCount ? 'Additional visual reference image(s) are attached at the end: use them as visual guidance to apply the requested change cleanly while keeping the rest of the object consistent.' : '';
  return [
    rules.priority,
    text,
    refNote,
    `${four.framing} ${four.front_camera}`,
    four.background,
    four.lighting,
    rules.material,
    rules.forbidden,
    tagLines(config, tags).join('\n')
  ].filter(Boolean).join('\n\n');
}

// `made` are the views of the variant made before this one, in the order they were made.
export function assembleFourVariantView(config, step, { prompt, tags = [], made = [], steps = FOUR_STEPS, refCount = 0 }) {
  const four = config.four_view;
  const madeText = made.length ? made.map((name) => `the NEW ${four.variant.short[name]}`).join(', ') : four.variant.none;
  const text = [['{labels}', variantLabels(config, steps)], ['{count}', COUNT_WORDS[steps.length]], ['{made}', madeText], ['{prompt}', prompt], ['{view}', four.variant.short[step]]]
    .reduce((part, [placeholder, value]) => put(part, placeholder, value), four.variant.view);
  const refNote = refCount ? 'Additional visual reference image(s) are attached at the end: use them as visual guidance to apply the requested change cleanly while keeping the rest of the object consistent.' : '';
  return [text, refNote, four.match_references, fourViewStudio(config, step), tagLines(config, tags).join('\n')].filter(Boolean).join('\n\n');
}
