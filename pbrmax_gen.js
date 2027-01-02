/* PBRMAX generation client: the only code in the pages that talks to the generation API (server/index.mjs).
   Views of an object, one call per view; a 3D model of it, as a job that is asked how it is; and the steps
   after the model (retopo, material, export), each a job of the same kind. */
(function () {
  if (window.PBRMAX_GEN) return;

  var DEFAULT_BASE = 'http://127.0.0.1:5500'; // for a page that was opened as a local file
  // Every view a run can be made of, in the order they are made; and the four it is made of unless chosen otherwise.
  var VIEW_STEPS = ['front', 'left', 'right', 'back', 'top', 'bottom'];
  var DEFAULT_STEPS = ['front', 'left', 'right', 'back'];

  // Where the API is, in this order:
  //   1. the page URL: index.html?api=http://10.0.0.5:5500
  //   2. the address the page itself came from, when that is http(s). The API server provides the
  //      page, so this is the usual case, on the LAN as much as on the machine itself.
  //   3. this machine's default port, for a page opened as a local file.
  function baseUrl() {
    var override = '';
    var origin = '';
    try {
      // The shell does not forward URL parameters to the embedded page, so read the top-level address.
      var location = window.top && window.top.location ? window.top.location : window.location;
      override = new URLSearchParams(location.search).get('api') || '';
      origin = /^https?:$/.test(location.protocol) ? location.origin : '';
    } catch (_) {}
    return String(override || origin || DEFAULT_BASE).replace(/\/+$/, '');
  }

  // The fields that every generation route takes.
  function pick(options) {
    var body = {
      prompt: options.prompt || '',
      tags: options.tags || {},
      refs: options.refs || []
    };
    if (options.refMode) body.ref_mode = options.refMode;
    return body;
  }

  // Calls a route of the API: POST with a body, or GET without. Addresses in the answer are made full,
  // so they can go straight into <img src>.
  function request(route, body, signal, method) {
    var base = baseUrl();
    return fetch(base + route, {
      method: method || 'POST',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal
    }).catch(function (err) {
      if (err && err.name === 'AbortError') throw err; // cancelled by the caller
      var unreachable = new Error('连不上生成接口（' + base + '）。请先在 server 目录运行 node index.mjs。');
      unreachable.code = 'network';
      throw unreachable;
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok || !(data.image || data.views || data.job || data.scene)) {
          var failure = new Error(data.error || ('HTTP ' + response.status));
          failure.status = response.status;
          failure.detail = data.detail;
          // The service names the request in the answer, so that a complaint can point at its log line.
          failure.requestId = response.headers.get('x-request-id') || '';
          if (!response.ok && !data.error) failure.code = 'not-api'; // some other server answered
          throw failure;
        }
        var full = function (address) {
          return address ? new URL(address, base).href : null;
        };
        if (data.image_url) data.image_url = full(data.image_url);
        return data;
      });
    });
  }

  function analyzeScene(imageDataUrl, title, signal) {
    return request('/api/analyze-scene', {
      image: imageDataUrl || '',
      title: title || ''
    }, signal);
  }

  // One view of a multi-view run. options.step is one of VIEW_STEPS; options.steps are the views the run
  // makes (the default four when left out); options.views holds what the steps before it answered.
  // A variant (options.base: the four views of the object as it is now, with options.prompt saying
  // what to change) carries both with every step.
  // A view made anew (options.anew: 重绘) is built on every view in options.views, the front included,
  // and takes no reference pictures of its own.
  // Otherwise, reference pictures (refs, refMode) count for the front view only: the service turns
  // down a later view that carries them, since that view is built on the views made before it.
  function generateFourStep(options, signal) {
    var body = pick(options);
    if (options.base) {
      body.base = options.base;
      if (!options.refs || !options.refs.length) { delete body.refs; delete body.ref_mode; }
    } else if (options.step !== 'front' || options.anew) {
      delete body.refs; delete body.ref_mode;
    }
    if (options.anew) body.anew = true;
    body.step = options.step;
    if (options.steps) body.steps = options.steps;
    body.views = {};
    for (var name in options.views || {}) body.views[name] = options.views[name].image_url || options.views[name];
    return request('/api/genfour/step', body, signal);
  }

  // Step by step: the front first, then each later view built on the views made before it.
  // hooks.steps are the views the run makes, in order (the default four); hooks.views are views the run
  // already has (from an earlier attempt), so it continues after them.
  // onView(step, data) is called as each view arrives. Aborting `signal` stops the run at once; the
  // views that onView already received have been made and are the caller's to keep.
  async function generateFourViews(options, hooks) {
    hooks = hooks || {};
    var steps = hooks.steps && hooks.steps.length ? hooks.steps.slice() : DEFAULT_STEPS.slice();
    var views = Object.assign({}, hooks.views);
    for (var i = 0; i < steps.length; i++) {
      var step = steps[i];
      if (views[step]) continue; // made before
      if (hooks.signal && hooks.signal.aborted) break;
      var data = await generateFourStep(Object.assign({}, options, { step: step, steps: steps, views: views }), hooks.signal);
      views[step] = data;
      if (hooks.onView) hooks.onView(step, data);
    }
    return views;
  }

  // Whether an error is the caller's own stopping.
  var stopped = function (err) { return Boolean(err) && err.name === 'AbortError'; };
  var stop = function () { var err = new Error('stopped'); err.name = 'AbortError'; return err; };
  // A pause that ends at once when the signal is aborted.
  function pause(ms, signal) {
    return new Promise(function (resolve, reject) {
      var stopHere = function () { clearTimeout(timer); reject(stop()); };
      if (!signal) return setTimeout(resolve, ms);
      var timer = setTimeout(function () { signal.removeEventListener('abort', stopHere); resolve(); }, ms);
      if (signal.aborted) return stopHere();
      signal.addEventListener('abort', stopHere, { once: true });
    });
  }

  // The address a picture can be sent to the API under when the service can read it itself: an image it
  // generated, or a picture of the library it serves (the repository's own files, wherever the page came
  // from). '' when it has to be sent as it is.
  function pictureAddress(src) {
    if (typeof src !== 'string' || !src || /^data:/.test(src)) return '';
    var path = src;
    if (!/^\//.test(src)) {
      // The page address is the base: an embedded page's own location is only "about:srcdoc".
      try { path = new URL(src, document.baseURI).pathname; } catch (_) { return ''; }
    }
    if (/^\/generated\/gen-[A-Za-z0-9-]+\.(?:png|jpg|webp)$/.test(path)) return path;
    var library = /\/(?:assets|pbrmax_asset_samples)\/[^#?]*\.(?:png|jpe?g|webp)$/i.exec(path);
    return library ? path.slice(library.index) : '';
  }

  // The service was asked, and it is the service's side that failed: as good as an error of a route.
  function jobFailure(job) {
    var error = job.error || {};
    var failure = new Error(error.error || ('the job ' + job.status));
    failure.status = job.status === 'cancelled' ? 499 : 502;
    failure.detail = error.detail;
    failure.job = job.id;
    failure.cancelled = job.status === 'cancelled';
    return failure;
  }

  // Asks the service to stop a job. The request goes out even if the page is closing.
  function cancel3D(id) {
    try { fetch(baseUrl() + '/api/gen3d/' + id, { method: 'DELETE', keepalive: true }).catch(function () {}); } catch (_) {}
  }

  // Makes a 3D model. options.views are views by name ({ front: address, … }) and options.images pictures
  // without a name, each as pictureAddress() gives it or as a data URL; options.prompt and options.tags
  // are as for views. The service starts a job and this asks how it is until the model is there.
  // hooks.onStage(job) hears of every change on the way. Aborting `signal` stops asking and cancels the
  // job. Resolves with the job's result: { model_url, format, mime_type, bytes, stats, notes, … }.
  async function generate3D(options, hooks) {
    hooks = hooks || {};
    var body = { prompt: options.prompt || '', tags: options.tags || {} };
    if (options.views) body.views = options.views;
    if (options.images && options.images.length) body.images = options.images;
    // What the workshop's「高精主体」step asks of the model beyond the pictures, when it asks.
    if (options.quality) body.quality = options.quality;
    if (options.polyTarget) body.poly_target = options.polyTarget;
    if (options.seed) body.seed = options.seed;
    return runJob('/api/gen3d', body, hooks, '');
  }
  var STEPS = ['retopo', 'material', 'export']; // the steps after the model, by the names of their routes
  // One of the steps after the model on a model the service keeps: body.model is the address the model came
  // under (model_url), and the rest is what the step is asked for — topology, poly_budget, tex_res; material,
  // moss, weathering, zone; engine, name. Asked and waited for as a model is. Resolves with the job's
  // result: { step, model_url (the model as it is now), package_url (the export's package), format,
  // mime_type, bytes, stats, notes, files }.
  async function modelStep(step, body, hooks) {
    if (STEPS.indexOf(step) === -1) throw new Error('unknown step "' + step + '": ' + STEPS.join(', '));
    return runJob('/api/gen3d/' + step, body, hooks || {}, step);
  }
  // A job of the service from its start to its end: `route` starts it with `body`, then this asks how it
  // is until it is over. Aborting hooks.signal stops asking and cancels the job. Addresses in the result
  // are made full. A job that did not end well is thrown as its failure, with `step` saying which step's
  // job it was ('' for the model's).
  async function runJob(route, body, hooks, step) {
    hooks = hooks || {};
    var base = baseUrl();
    var signal = hooks.signal;
    if (signal && signal.aborted) throw stop(); // stopped before anything was asked for
    // A job can only be cancelled once it has a name. So the request that starts it is never cut off:
    // when the caller stops while it is on its way, the job is cancelled as soon as the answer names it.
    var job = null;
    var stoppedOnTheWay = false;
    var noted = function () { stoppedOnTheWay = true; };
    if (signal) signal.addEventListener('abort', noted, { once: true });
    try {
      job = (await request(route, body)).job;
      if (stoppedOnTheWay) throw stop();
      var told = '';
      var tell = function () {
        var now = job.stage + ':' + job.progress + ':' + job.status;
        if (hooks.onStage && now !== told) { told = now; hooks.onStage(job); }
      };
      while (job.status === 'running') {
        tell();
        await pause(hooks.intervalMs || 2000, signal);
        job = (await request('/api/gen3d/' + job.id, undefined, signal, 'GET')).job;
      }
      tell();
    } catch (err) {
      // Stopped here: the service stops too, so that the model is not made for nobody.
      if (stopped(err) && job) cancel3D(job.id);
      throw err;
    } finally {
      if (signal) signal.removeEventListener('abort', noted);
    }
    if (job.status !== 'done') {
      var failure = jobFailure(job);
      failure.step = step;
      throw failure;
    }
    // The addresses of the files on the service, made full: the page may have been opened from elsewhere.
    ['model_url', 'package_url'].forEach(function (key) {
      if (job.result && job.result[key]) job.result[key] = new URL(job.result[key], base).href;
    });
    return job.result;
  }

  // Turns a failure into one line for the user. Anything unexpected is shown as it is, for debugging.
  function describeError(err) {
    var message = err && err.message ? String(err.message) : String(err);
    // The service names every request; its log knows that name.
    var id = err && err.requestId ? '（请求编号 ' + err.requestId + '）' : '';
    if (err && err.code === 'network') return message;
    if (err && err.code === 'not-api') {
      // The page was not opened from the API server, so its own address has no API behind it.
      return '页面不是从接口服务打开的，在「' + baseUrl() + '」上找不到生成接口。'
        + '用 node index.mjs 的地址打开页面，或者在页面地址后加上 ?api=http://<主机>:5500。';
    }
    if (err && err.status === 429) return '生成得太频繁了，请过两分钟再试。' + id;
    if (err && err.status === 422) return '这个描述没有通过内容安全检查，换个说法再试。' + id;
    if (err && err.status === 504) return '生成超时了，请再试一次。' + id;
    if (err && err.status === 500 && /GEMINI_API_KEY/.test(message)) {
      return '服务端还没有配置 key：在 server/.env 里填 GEMINI_API_KEY，然后重启服务。' + id;
    }
    if (err && err.cancelled) return err.step ? '已停止，这一步没有做。' : '已停止，模型没有生成。';
    // A 3D job that did not end in a model. The service names it, and its log knows that name.
    var job = err && err.job ? '（任务 ' + String(err.job).replace(/^m3d-/, '').slice(0, 12) + '）' : '';
    if (/^model timeout/.test(message)) return '等了太久，模型没有生成出来。请再试一次。' + job;
    if (/^model network error/.test(message)) return '连不上出模型的服务，模型没有生成。稍后再试；一直这样的话，是服务端到模型的网络不通。' + job;
    if (/^model HTTP/.test(message)) return '出模型的服务返回了错误，模型没有生成。稍后再试；一直这样，就把任务编号发给管理员。' + job;
    if (/^model not saved/.test(message)) return '模型生成出来了，但服务端没有把它保存下来。请检查服务端的 generated 目录。' + job;
    // A job of a step after the model says what went wrong on its own; the page names the step.
    if (job) return (err.step ? '' : '模型没有生成出来：') + message + (err.detail ? '（' + err.detail + '）' : '') + job;
    if (err && err.status === 404 && /no such job/.test(message)) return '这次生成在服务端找不到了（服务可能重启过），请重新生成。';
    // The service could not reach the gateway at all: nothing was generated, so nothing was spent.
    if (/^Gemini network error/.test(message)) {
      return '连不上中转站，这一张没有生成。稍后再试；一直这样的话，是这台机器到中转站的网络不通，或者中转站暂时不可用。' + id;
    }
    var code = /HTTP (\d+)$/.exec(message);
    if (err && err.status === 502 && code) {
      // The gateway failed on its own side. Nothing was generated, so nothing was spent.
      return '中转站返回了 ' + code[1] + '，这一张没有生成。多半是中转站那边的问题，稍后再试；一直这样，就把请求编号发给中转站的管理员。' + id;
    }
    // The gateway's own error page is HTML; only its words are worth showing.
    var detail = err && err.detail ? String(err.detail).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) : '';
    return '生成失败：' + message + (detail ? '（' + detail + '）' : '') + id;
  }

  window.PBRMAX_GEN = {
    VIEW_STEPS: VIEW_STEPS,
    DEFAULT_STEPS: DEFAULT_STEPS,
    analyzeScene: analyzeScene,
    generate3D: generate3D,
    modelStep: modelStep,
    STEPS: STEPS,
    pictureAddress: pictureAddress,
    generateFourViews: generateFourViews,
    generateFourStep: generateFourStep,
    describeError: describeError,
    baseUrl: baseUrl
  };
})();
