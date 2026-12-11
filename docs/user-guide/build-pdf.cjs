'use strict';

// Render the Markdown guide offline. No third-party packages are needed.
// Windows: node docs/user-guide/build-pdf.cjs [path-to-chrome-or-edge]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');

const title = 'BetterBitrix: чат в отдельном окне Chrome';
const basename = 'BetterBitrix-guide';
const source = fs.readFileSync(path.join(__dirname, basename + '.md'), 'utf8').trim().replace(/\r\n/g, '\n');
const encode = value => value.replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const inline = value => encode(value)
  .replace(/\x60([^\x60]+)\x60/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>')
  .replace(/\[([^\[\]]+)\]\((https:\/\/[^()\s]+)\)/g, '<a href="$2">$1</a>');
const figure = (alt, file) => {
  if (!/^assets\/[a-z0-9-]+\.svg$/.test(file)) throw new Error('Invalid figure path: ' + file);
  const base64 = fs.readFileSync(path.join(__dirname, file)).toString('base64');
  return '<figure><img alt="' + encode(alt) + '" src="data:image/svg+xml;base64,' + base64 + '"></figure>';
};
function render(lines) {
  const html = [];
  let list = '';
  const closeList = () => { if (list) html.push('</' + list + '>'); list = ''; };
  for (const raw of lines.split('\n')) {
    const line = raw.trim();
    const item = line.match(/^(\d+\.|-) (.*)$/);
    if (item) {
      const kind = item[1] === '-' ? 'ul' : 'ol';
      if (kind !== list) { closeList(); list = kind; html.push('<' + kind + '>'); }
      html.push('<li>' + inline(item[2]) + '</li>');
      continue;
    }
    closeList();
    if (!line) continue;
    const img = line.match(/^!\[([^\]]+)\]\(([^()]+)\)$/);
    if (img) html.push(figure(img[1],img[2]));
    else if (line.startsWith('### ')) html.push('<h3>' + inline(line.slice(4)) + '</h3>');
    else if (line.startsWith('> ')) html.push('<aside>' + inline(line.slice(2)) + '</aside>');
    else html.push('<p>' + inline(line) + '</p>');
  }
  closeList();
  return html.join('\n');
}
const [lead, ...sections] = source.split(/^## /m);
if (!lead.startsWith('# ') || sections.length !== 7) throw new Error('Expected a title and seven guide sections');
const [head, ...subtitle] = lead.split('\n');
const pages = sections.map((section, i) => {
  const [heading, ...body] = section.trim().split('\n');
  return '<article><header><span>BETTERBITRIX / ' + (i < 3 ? 'УСТАНОВКА' : 'ИСПОЛЬЗОВАНИЕ') + '</span><span>WINDOWS · CHROME</span></header>' +
    (i === 0 ? '<h1>' + inline(head.slice(2)) + '</h1><div class="sub">' + subtitle
      .map(l => l.replace(/^> /, '').trim()).filter(Boolean).map(inline).join(' · ') + '</div>' : '') +
    '<h2>' + inline(heading) + '</h2><main>' + render(body.join('\n')) + '</main>' +
    '<footer><span>BETTERBITRIX · РУКОВОДСТВО</span><span>' + (i + 1) + ' / ' + sections.length + '</span></footer></article>';
}).join('\n');
const css = String.raw`
@page { size:A4; margin:0; }
:root { color:#172e46; background:white; font-family:"Segoe UI",Arial,sans-serif; }
* { box-sizing:border-box; }
body { margin:0; font-size:11.4pt; line-height:1.45; print-color-adjust:exact; -webkit-print-color-adjust:exact; }
article { position:relative; width:210mm; min-height:297mm; padding:13mm 15mm 20mm; break-after:page; }
article:last-child { break-after:auto; }
header, footer { display:flex; justify-content:space-between; color:#356173; letter-spacing:.07em; font-size:8.5pt; font-weight:700; }
header { margin-bottom:10mm; padding-bottom:3.5mm; border-bottom:1.5pt solid #54bfb1; }
footer { position:absolute; bottom:10mm; left:15mm; right:15mm; border-top:1px solid #c7d8e5; padding-top:2.3mm; }
h1 { font-size:31pt; margin:0 0 2mm; line-height:1.07; color:#112b43; letter-spacing:-.025em; }
.sub { font-size:9pt; color:#4b647b; margin:0 0 6mm; }
h2 { font-size:24pt; line-height:1.11; margin:0 0 5mm; color:#112b43; letter-spacing:-.02em; }
h3 { color:#075d64; font-size:14pt; margin:5.2mm 0 1.2mm; line-height:1.15; }
figure { margin:0 0 5mm; break-inside:avoid; }
img { display:block; width:100%; height:auto; }
p { margin:0 0 3.3mm; }
ol,ul { margin:0 0 4mm; padding-left:6mm; }
li { padding-left:1.5mm; margin:0 0 2.6mm; }
li::marker { color:#075d64; font-weight:750; }
strong { font-weight:700; }
aside { margin:4mm 0; border-left:3pt solid #0f817e; background:#e8f6f3; border-radius:0 2mm 2mm 0; padding:3mm 4mm; font-size:10.4pt; break-inside:avoid; }
a { color:#134f95; text-decoration:underline; text-underline-offset:2px; }
code { background:#ecf3f8; color:#19486d; border-radius:3px; padding:0 3px; font-size:.95em; font-family:Consolas,monospace; }
`;
const html = '<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>' +
  encode(title) + '</title><style>' + css + '</style></head><body>' + pages + '</body></html>';
const browser = process.argv[2] || [
  [process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe'],
  [process.env['ProgramFiles(x86)'], 'Google/Chrome/Application/chrome.exe'],
  [process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'],
  [process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe']
].map(([base, name]) => base && path.join(base, name)).find(candidate => candidate && fs.existsSync(candidate));
if (!browser) throw new Error('Specify the path to Chromium, Chrome or Edge as the first argument');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'betterbitrix-guide-print-'));
try {
  const htmlPath = path.join(tmp, 'guide.html');
  const pdfPath = path.join(tmp, basename + '.pdf');
  fs.writeFileSync(htmlPath, html);
  const result = spawnSync(browser, [
    '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--no-pdf-header-footer',
    '--user-data-dir=' + path.join(tmp, 'profile'),
    '--print-to-pdf=' + pdfPath, pathToFileURL(htmlPath).href,
  ], { encoding:'utf8', timeout:60000, windowsHide:true });
  if (result.status !== 0 || !fs.existsSync(pdfPath)) {
    throw new Error('Browser PDF export failed: ' + (result.error || result.stderr || result.status));
  }
  fs.copyFileSync(pdfPath, path.join(__dirname, basename + '.pdf'));
  console.log('Created ' + basename + '.pdf');
} finally {
  // The target is the dedicated absolute directory returned by mkdtempSync.
  try { fs.rmSync(tmp, { recursive:true, force:true, maxRetries:4, retryDelay:150 }); }
  catch (error) { console.warn('Could not clean isolated PDF renderer profile: ' + error.message); }
}
