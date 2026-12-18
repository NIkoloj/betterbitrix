'use strict';

const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lE8AAAAASUVORK5CYII=', 'base64');
const executable = process.argv[2] || (process.platform === 'win32'
  ? path.join(process.env['ProgramFiles(x86)'] ?? 'C:/Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe')
  : 'chromium');
// Optional local full Vue browser build for a real template-compiler regression.
const vueFixturePath = process.env.BB_TEST_VUE;
const files = new Map([
  ['/', ['../../index.html', 'text/html']],
  ['/fixture-before.js', ['fixture-before.js', 'text/javascript']],
  ['/fixture-after.js', ['fixture-after.js', 'text/javascript']]
]);

const pause = delay => new Promise(resolve => setTimeout(resolve, delay));

async function until(read, name) {
  for (let attempt = 0; attempt < Math.max(160,Number(process.env.BB_BROWSER_ATTEMPTS)||160); attempt++) {
    const result = await read().catch(() => undefined);
    if (result) return result;
    await pause(100);
  }
  throw Error('Timed out: ' + name);
}

async function resultFromChromium(profile) {
  const portFile = await until(() => fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8'), 'Chromium debugging port');
  const endpoint = 'http://127.0.0.1:' + portFile.split(/\r?\n/)[0];
  const page = await until(async () => {
    const targets = await (await fetch(endpoint + '/json/list')).json();
    return targets.find(target => target.type === 'page' && target.url.startsWith('http://127.0.0.1:'));
  }, 'fixture tab');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  try {
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    let id = 0;
    return await until(() => new Promise(resolve => {
      const request = ++id;
      const onMessage = event => {
        const message = JSON.parse(event.data);
        if (message.id !== request) return;
        socket.removeEventListener('message', onMessage);
        const text = message.result?.result?.value;
        resolve(text && text !== 'running' ? text : null);
      };
      socket.addEventListener('message', onMessage);
      socket.send(JSON.stringify({ id: request, method: 'Runtime.evaluate', params: {
        expression: 'document.querySelector("#result")?.textContent', returnByValue: true
      } }));
    }), 'fixture assertions');
  } finally { socket.close(); }
}

async function main() {
  const userscript = process.argv.includes('--klipy') ? require('../klipy-preview/build.cjs').render() : await fs.readFile(path.join(__dirname, '../../BetterBitrix.user.js'), 'utf8');
  const portable = await fs.readFile(path.join(__dirname, '../../windows/extension/runtime.js'), 'utf8');
  const fixture = await fs.readFile(path.join(__dirname, 'fixture.html'), 'utf8');
  const html = fixture.replace('<meta charset="utf-8">',
    '<meta charset="utf-8">'+(vueFixturePath?'<script src="/fixture-vue.js"></script>':'')+'<script src="/gm-fixture.js"></script><script src="/BetterBitrix.user.js"></script><script src="/portable-runtime.js"></script>');
  const temp = await fs.realpath(os.tmpdir());
  const sandbox = await fs.mkdtemp(path.join(temp, 'betterbitrix-browser-'));
  const profile = path.join(sandbox, 'profile');
  let uploaded = 0;
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    const origin = 'http://' + request.headers.host;
    if (url.pathname === '/chat') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    } else if (url.pathname === '/vote-result/testid') {
      response.writeHead(200, { 'Content-Type':'text/html; charset=utf-8' }).end(await fs.readFile(path.join(__dirname,'poll-result.fixture.html')));
    } else if (['/bitrix/components/bitrix/voting.im.edit/slider.php','/other-slider'].includes(url.pathname)) {
      response.writeHead(200, { 'Content-Type':'text/html; charset=utf-8' }).end(await fs.readFile(path.join(__dirname,'poll-slider.fixture.html')));
    } else if (url.pathname === '/fixture-vue.js' && vueFixturePath) {
      response.writeHead(200, {'Content-Type':'text/javascript; charset=utf-8'}).end(await fs.readFile(vueFixturePath));
    } else if (url.pathname === '/gm-fixture.js') {
      response.writeHead(200, {'Content-Type':'text/javascript; charset=utf-8'}).end('window.fixtureGifRoots=new WeakMap();const nativeAttach=Element.prototype.attachShadow;Element.prototype.attachShadow=function(options){const root=nativeAttach.call(this,options);if(this.matches("[data-betterbitrix-gif],[data-betterbitrix-editor-gif]"))window.fixtureGifRoots.set(this,root);return root;};window.unsafeWindow=window;window.GM_getValue=(key,fallback)=>fallback;window.GM_setValue=()=>{};window.GM_deleteValue=()=>{};window.GM_xmlhttpRequest=()=>{throw Error("unexpected network in regression")};');
    } else if (['/BetterBitrix.user.js', '/portable-runtime.js'].includes(url.pathname)) {
      const code = url.pathname === '/BetterBitrix.user.js' ? userscript : portable;
      const local = code.replace("const ORIGIN = 'https://b24.entgld.com';", `const ORIGIN = '${origin}';`)
        .replaceAll('https://picsum.photos/id/', origin + '/example-photo/')
        .replaceAll('https://api.memegen.link/images/', origin + '/example-image/')
        .replaceAll('https://i.imgflip.com/', origin + '/example-image/');
      response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(local);
    } else if (files.has(url.pathname)) {
      const [file, type] = files.get(url.pathname);
      response.writeHead(200, { 'Content-Type': type + '; charset=utf-8' }).end(await fs.readFile(path.join(__dirname, file)));
    } else if (['/a.png', '/b.png', '/disk/showFile/101/', '/disk/showFile/103/'].includes(url.pathname) ||
      url.pathname.startsWith('/example-image/')) {
      response.writeHead(200, { 'Content-Type': 'image/png' }).end(png);
    } else if (['/disk/downloadFile/102/', '/disk/downloadFile/140/'].includes(url.pathname)) {
      const name = url.pathname.includes('/102/') ? 'Screenshot+2026-12-02+163135+%281%29.png' : 'Saved+screenshot.png';
      const inline = url.search === '?&ncc=1&filename=' + name && request.method === 'GET' &&
        request.headers['sec-fetch-dest'] === 'image' && request.headers.referer === origin + '/chat' && !request.headers.range;
      if (inline) response.writeHead(200, { 'Content-Type': 'application/octet-stream' }).end(png);
      else response.writeHead(403, { 'Content-Type': 'text/html' }).end('<p>Нет изображения</p>');
    } else if (url.pathname === '/cover.png' || url.pathname === '/example-photo/1018/1200/400.jpg') {
      response.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="300"><rect width="1200" height="300" fill="#4799dc"/></svg>');
    } else if (url.pathname.startsWith('/example-photo/')) {
      response.writeHead(200, { 'Content-Type': 'image/png' }).end(png);
    } else if (request.method === 'POST' && url.pathname === '/rest/upload.json' && url.searchParams.get('auth') === 'fixture') {
      let bytes = 0;
      for await (const chunk of request) bytes += chunk.length;
      if (!bytes || !request.headers['content-type']?.startsWith('multipart/form-data;')) {
        response.writeHead(400).end();
        return;
      }
      const ID = 101 + uploaded++;
      const result = { ID, DOWNLOAD_URL: origin + '/rest/download.json?auth=fixture' };
      if (ID === 101) result.urlShow = origin + '/disk/showFile/101/?signature=fixture';
      if (ID === 102) result.NAME = 'Screenshot 2026-12-02 163135 (1).png';
      if (ID === 103) result.NAME = 'capture.png';
      await pause(120);
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ result }));
    } else response.writeHead(404).end();
  });
  let browser;
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const result = await Promise.race([
      new Promise((_, reject) => {
        browser = spawn(executable, [
          '--headless=new', '--disable-gpu', '--disable-background-networking', '--disable-component-update',
          '--disable-sync', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0',
          '--window-size=1280,900', `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/chat`
        ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
        let stderr = '';
        browser.stderr.setEncoding('utf8').on('data', data => { stderr += data; });
        browser.once('error', reject);
        browser.once('close', code => reject(Error(`Chromium exited with ${code}\n${stderr}`)));
      }),
      resultFromChromium(profile)
    ]);
    if (!result.startsWith('PASS\n')) throw Error(result);
    console.log(result);
  } finally {
    server.close();
    browser?.kill();
    const cleanup = await fs.realpath(sandbox).catch(() => null);
    if (cleanup && path.dirname(cleanup) === temp && path.basename(cleanup).startsWith('betterbitrix-browser-')) {
      await fs.rm(cleanup, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
    }
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
