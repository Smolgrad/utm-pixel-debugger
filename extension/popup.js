import { parseTrackingUrl, detectPixelsFromDom, formatDebugMarkdown } from './analyzer.js';

let latestUrlInfo = null;
let latestPixelInfo = null;
const $ = (id) => document.getElementById(id);

function collectScripts() {
  const scripts = Array.from(document.querySelectorAll('script'));
  const scriptSrcs = [];
  const inlineScripts = [];
  for (const s of scripts) {
    if (s.src) scriptSrcs.push(s.src);
    else if (s.textContent) inlineScripts.push(s.textContent.slice(0, 6000));
  }
  return { url: location.href, scriptSrcs, inlineScripts };
}

function render(urlInfo, pixelInfo) {
  latestUrlInfo = urlInfo;
  latestPixelInfo = pixelInfo;
  $('countBadge').textContent = String(pixelInfo.count + urlInfo.removedCount);

  const allWarnings = [...(urlInfo.warnings || []), ...(pixelInfo.warnings || [])];
  if (allWarnings.length) {
    $('warningsCard').classList.remove('hidden');
    const wl = $('warningsList');
    wl.innerHTML = '';
    for (const w of allWarnings) {
      const li = document.createElement('li');
      li.textContent = w;
      wl.appendChild(li);
    }
  } else {
    $('warningsCard').classList.add('hidden');
  }

  const pl = $('paramsList');
  pl.innerHTML = '';
  const allParams = [...urlInfo.utm, ...urlInfo.clickIds];
  if (!allParams.length) {
    const li = document.createElement('li');
    li.textContent = 'No UTM or click ID parameters in URL.';
    pl.appendChild(li);
  } else {
    for (const p of allParams) {
      const li = document.createElement('li');
      const k = document.createElement('strong');
      k.textContent = p.key;
      const v = document.createElement('span');
      v.className = 'val';
      v.textContent = p.value || '(empty)';
      li.append(k, v);
      pl.appendChild(li);
    }
  }

  const pxList = $('pixelsList');
  pxList.innerHTML = '';
  if (!pixelInfo.pixels.length) {
    const li = document.createElement('li');
    li.textContent = 'No known tracking tags detected.';
    pxList.appendChild(li);
  } else {
    for (const px of pixelInfo.pixels) {
      const li = document.createElement('li');
      const nm = document.createElement('strong');
      nm.textContent = px.name;
      const meta = document.createElement('span');
      meta.className = 'val';
      meta.textContent = px.ids.length ? px.ids.join(', ') : `detected (${px.scriptLoads})`;
      li.append(nm, meta);
      pxList.appendChild(li);
    }
  }

  $('loading').classList.add('hidden');
  $('errorBox').classList.add('hidden');
  $('results').classList.remove('hidden');
}

async function runScan() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || !/^https?:\/\//i.test(tab.url)) {
      throw new Error('Open any http(s) webpage to inspect UTM tags and pixels.');
    }
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: collectScripts,
    });
    render(parseTrackingUrl(result.url), detectPixelsFromDom(result));
  } catch (e) {
    $('loading').classList.add('hidden');
    $('errorBox').textContent = String(e?.message || e);
    $('errorBox').classList.remove('hidden');
  }
}

$('copyCleanBtn').addEventListener('click', async () => {
  if (!latestUrlInfo?.cleanUrl) return;
  await navigator.clipboard.writeText(latestUrlInfo.cleanUrl);
  $('copyCleanBtn').textContent = 'Copied!';
  setTimeout(() => ($('copyCleanBtn').textContent = 'Copy Clean URL'), 1200);
});
$('copyMdBtn').addEventListener('click', async () => {
  if (!latestUrlInfo || !latestPixelInfo) return;
  await navigator.clipboard.writeText(formatDebugMarkdown(latestUrlInfo, latestPixelInfo));
  $('copyMdBtn').textContent = 'Copied!';
  setTimeout(() => ($('copyMdBtn').textContent = 'Copy Report'), 1200);
});

runScan();
