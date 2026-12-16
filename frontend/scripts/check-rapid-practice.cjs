// Visual/interaction check with isolated fixtures; never writes to the real backend.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const preview = spawn(process.execPath, [path.resolve(__dirname, '../node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', '5197', '--strictPort'], { cwd: path.resolve(__dirname, '..'), stdio: 'ignore', windowsHide: true });
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=9257', '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'aptis-roadmap-')), 'about:blank'], { stdio: 'ignore', windowsHide: true });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let ws;
let row, doc, submissions = 0, correct;
const user = { id: 99001, email: 'roadmap@example.invalid', fullName: 'Học viên thử nghiệm', roles: ['STUDENT'], enabled: true, proExpiresAt: '2030-01-01T00:00:00', accessExpiresAt: '2030-01-01T00:00:00' };
(async () => {
  let targets;
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch('http://127.0.0.1:5197')).ok) targets = await (await fetch('http://127.0.0.1:9257/json')).json();
      if (targets) break;
    } catch {}
    await delay(200);
  }
  assert.ok(targets, 'Preview and Chrome must start');
  ws = new WebSocket(targets.find(item => item.type === 'page').webSocketDebuggerUrl);
  await new Promise(resolve => ws.addEventListener('open', resolve, { once: true }));
  let nextId = 1; const pending = new Map(); const errors = [];
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = nextId++; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  ws.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.id) { const p = pending.get(message.id); pending.delete(message.id); message.error ? p?.reject(message.error) : p?.resolve(message.result); }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    if (message.method === 'Fetch.requestPaused') {
      const { requestId, request } = message.params;
      const url = new URL(request.url); let data = [];
      if (!url.pathname.startsWith('/api/')) { send('Fetch.continueRequest', { requestId }); return; }
      if (url.pathname.endsWith('/auth/me')) data = user;
      else if (url.pathname.endsWith('/auth/heartbeat')) data = { user, visitorId: 'roadmap-test', onlineCount: 1 };
      else if (url.pathname.endsWith('/subscription/me')) data = { active: true, proActive: true, expiresAt: user.proExpiresAt, daysLeft: 999 };
      else if (url.pathname.endsWith('/ui-settings')) data = { studentTheme: 'light', studentSkin: 'default' };

      else if (url.pathname.endsWith('/rapid-keys/lessons/admin')) {
        data = { rows: [row], total: 1, stats: { lessons: 1, questions: 1, published: 0, hidden: 0, incomplete: 1 } };
      } else if (url.pathname.endsWith('/lessons/admin/bulk')) {
        const command = JSON.parse(request.postData);
        if (command.action === 'PRIORITY' && command.selection.ids[0] === row.id) row.priority = command.value;
        data = 1;
      } else if (url.pathname.endsWith('/lessons/admin/import')) {
        const input = JSON.parse(request.postData);
        data = { total: 1, success: Number(input.mode === 'SKIP'), failed: 0, added: 1, updated: 0, skipped: 0,
          orderingRows: 1, entries: [{row:2, title:'Traffic', action:'ADDED'}] };
      }
      else if (url.pathname.endsWith('/rapid-keys/lessons')) {
        const offset = Number(url.searchParams.get('page')) * 20;
        data = { rows: Array.from({length: Math.min(20, 230 - offset)}, (_, i) => ({ ...row, id: offset + i + 1 })), total: 230 };
        if (url.searchParams.get('priority') === 'HIGH') data = { rows: [], total: 0 };
      }
      else if (url.pathname.endsWith('/lessons/230')) data = { row: {...row, id: 230}, document: doc };
      else if (url.pathname.endsWith('/lessons/230/progress')) data = {};
      else if (url.pathname.endsWith('/lessons/1')) data = { row, document: doc };
      else if (url.pathname.endsWith('/lessons/1/progress')) {
        if (request.method === 'POST') {
          submissions++;
          const payload = JSON.parse(request.postData);
          const expected = payload.keyOrder ? doc.keyEn.split(' → ').map((_, i) => String(i)) : doc.questions[0].correctIds;
          correct = JSON.stringify(payload.answerIds) === JSON.stringify(expected);
        }
        data = request.method === 'POST' ? { correct, progress: { q: correct } } : {};
      }
      send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: 'http://127.0.0.1:5197' }, { name: 'Access-Control-Allow-Credentials', value: 'true' }, { name: 'Access-Control-Allow-Headers', value: 'Authorization,Content-Type' }, { name: 'Access-Control-Allow-Methods', value: 'GET,POST,OPTIONS' }], body: Buffer.from(JSON.stringify({ success: true, data })).toString('base64') }).catch(error => errors.push(String(error)));
    }
  });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*://*/api/*' }] });
  const token = 'preview.' + Buffer.from(JSON.stringify({ exp: 2000000000 })).toString('base64url') + '.preview';
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('aptis-esol-auth', ${JSON.stringify(JSON.stringify({ state: { user, accessToken: token, refreshToken: null }, version: 0 }))}); localStorage.setItem('aptis-theme','light');` });
  const evaluate = async expression => { const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.text); return result.result.value; };

  for (const width of [360, 1280]) for (const skill of ['READING','LISTENING']) for (const part of [1,2,3,4]) {
    const order = skill === 'READING' && part === 2;
    const keys = ['train', 'home', 'dinner', 'music', 'sleep'];
    if (order) keys.push('morning', 'return');
    row = { id: 1, skill, part, title: 'Travel', priority: 'HIGH', questionCount: 1 };
    doc = { keyEn: keys.join(' → '), questions: [{ id: 'q', kind: order ? 'ORDER' : 'CHOICE', text: 'Where did they meet?',
      options: (order ? keys.slice(0,5) : keys).map(text => ({id:text, text})), correctIds: order ? keys.slice(0,5) : [keys[0]] }] };
    const multi = skill === 'LISTENING' && part === 4;
    if (multi) doc.questions[0].correctIds = keys.slice(0, 2);
    submissions = 0;
    await send('Emulation.setDeviceMetricsOverride', { width, height: 850, deviceScaleFactor: 1, mobile: width < 600 });
    await send('Page.navigate', { url: 'http://127.0.0.1:5197/app/rapid-keys?luyen=1&skill=' + skill + '&part=' + part });
    await delay(450);
    for (let i=0; i<45 && !await evaluate("!!document.querySelector('.practice-bottom-bar')"); i++) await delay(120);
    console.log(skill, part, width);
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    assert.ok(await evaluate(`(() => {
      const wantCorrect = innerWidth > 600;
      const option = [...document.querySelectorAll('.rapid-key-choice')].find(b =>
        b.textContent.startsWith('train → home → dinner → music → sleep → morning → return') === wantCorrect)
        ?? document.querySelectorAll('.practice-listening-card input')[wantCorrect ? 0 : 1];
      if (option) option.click();
      else {
        const select = document.querySelector('.practice-listening-card select');
        if (!select) return false;
        select.selectedIndex = wantCorrect ? 1 : 2;
        select.dispatchEvent(new Event('change',{bubbles:true}));
      }
      return true;
    })()`));
    await delay(100);
    assert.ok(await evaluate("!document.querySelector('.practice-bottom-bar').innerText.includes('Kiểm tra')"));
    if (multi) {
      assert.equal(submissions, 0);
      await evaluate("document.querySelectorAll('.practice-listening-card input')[innerWidth > 600 ? 1 : 2].click()");
    }
    await delay(350);
    assert.equal(submissions, 1);
    assert.equal(correct, width > 600);
    assert.ok(await evaluate(correct ? "document.body.innerText.includes('Chính xác')" : "document.body.innerText.includes('Chưa chính xác')"));
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    await evaluate("document.querySelectorAll('.practice-bottom-bar button')[1].click()");
    await delay(100);
    assert.ok(await evaluate("!document.body.innerText.toLowerCase().includes('chính xác')"));
    if (part === 2 && skill === 'READING') {
      await evaluate("const filter = document.querySelector('.question-navigator select'); filter.value='HIGH'; filter.dispatchEvent(new Event('change',{bubbles:true}))");
      await delay(400);
      assert.ok(await evaluate("location.search.includes('priority=HIGH') && document.body.innerText.includes('Xem tất cả bài')"));
      await evaluate("document.querySelector('.rapid-empty button').click()");
      await delay(400);
      assert.ok(await evaluate("!location.search.includes('priority') && !!document.querySelector('.rapid-key-choice')"));
    }
    if (part === 1 && skill === 'READING') {
      const strip = "document.querySelector('.question-navigator nav div')";
      assert.equal(await evaluate(strip + '.children.length'), 230);
      if (width > 1000) assert.ok(await evaluate(strip + '.children[25].offsetLeft < ' + strip + '.clientWidth'));
      await evaluate("document.querySelector('[aria-label=\"Cuộn sang phải\"]').click()");
      await delay(600);
      assert.ok(await evaluate(strip + '.scrollLeft > 0'));
      await evaluate(strip + '.lastElementChild.click()');
      await delay(500);
      assert.ok(await evaluate(strip + ".lastElementChild.matches('[aria-current=step]')"));
      assert.ok(await evaluate(strip + '.lastElementChild.getBoundingClientRect().right <= innerWidth'));
      assert.ok(await evaluate("document.body.innerText.includes('Kết thúc')"));
    }
  }
  user.roles = ['ADMIN'];
  row = { ...row, skill:'READING', part:2, priority:'NONE', status:'DRAFT' };
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "const authData = JSON.parse(localStorage.getItem('aptis-esol-auth')); authData.state.user.roles=['ADMIN']; localStorage.setItem('aptis-esol-auth',JSON.stringify(authData));" });
  await send('Page.navigate', { url: 'http://127.0.0.1:5197/admin/rapid-keys' });
  for (let i=0;i<50 && !await evaluate("!!document.querySelector('.rapid-admin select[aria-label^=Mức]')");i++) await delay(120);
  assert.ok(await evaluate(`(() => {
    const select = document.querySelector('.rapid-admin select[aria-label^=Mức]');
    if (!select) return false;
    select.value='HIGH';
    select.dispatchEvent(new Event('change', {bubbles:true}));
    return true;
  })()`), await evaluate("document.body.innerText.slice(0,300)"));
  await delay(500);
  assert.equal(row.priority,'HIGH');
  await evaluate("[...document.querySelectorAll('button')].find(b=>b.innerText.includes('Import CSV')).click()");
  await delay(150);
  await evaluate(`(() => {
    const input = document.querySelector('input[type=file]');
    const dt = new DataTransfer();
    dt.items.add(new File(['skill,part,title\\nREADING,3,Traffic'], 'test.csv'));
    input.files = dt.files;
    input.dispatchEvent(new Event('change',{bubbles:true}));
  })()`);
  await delay(500);
  assert.ok(await evaluate("document.body.innerText.includes('Nhập 1 bài')"));
  assert.deepEqual(errors, []);
  console.log('All eight practice screens passed');
  await send('Browser.close');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { ws?.close(); chrome.kill(); preview.kill(); });
