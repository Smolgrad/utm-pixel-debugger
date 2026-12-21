// Pure UTM / Click-ID parser & marketing pixel detector (zero network calls, zero eval).

export const TRACKING_KEYS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'utm_id',
  'gclid',
  'gbraid',
  'wbraid',
  'yclid',
  'fbclid',
  'ttclid',
  'msclkid',
  '_openstat',
  'mc_cid',
  'mc_eid',
  'ref',
]);

export function parseTrackingUrl(rawUrl = '') {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return { valid: false, cleanUrl: '', utm: [], clickIds: [], other: [], warnings: ['Invalid URL'] };
  }

  const utm = [];
  const clickIds = [];
  const other = [];
  const warnings = [];
  const seenKeys = new Map();
  const cleanUrlObj = new URL(u.href);

  for (const [k, v] of u.searchParams.entries()) {
    const low = k.toLowerCase();
    seenKeys.set(low, (seenKeys.get(low) || 0) + 1);
    if (low.startsWith('utm_')) {
      utm.push({ key: k, value: v });
      cleanUrlObj.searchParams.delete(k);
      if (!v.trim()) warnings.push(`Empty value for "${k}".`);
    } else if (TRACKING_KEYS.has(low)) {
      clickIds.push({ key: k, value: v });
      cleanUrlObj.searchParams.delete(k);
    } else {
      other.push({ key: k, value: v });
    }
  }

  for (const [k, count] of seenKeys.entries()) {
    if (count > 1 && (k.startsWith('utm_') || TRACKING_KEYS.has(k))) {
      warnings.push(`Duplicate parameter "${k}" appears ${count} times.`);
    }
  }

  const hasSource = utm.some((p) => p.key.toLowerCase() === 'utm_source' && p.value.trim());
  const hasMedium = utm.some((p) => p.key.toLowerCase() === 'utm_medium' && p.value.trim());
  if (utm.length > 0 && (!hasSource || !hasMedium)) {
    warnings.push('UTM tagging incomplete: include both utm_source and utm_medium.');
  }

  return {
    valid: true,
    origin: u.origin,
    cleanUrl: cleanUrlObj.href,
    utm,
    clickIds,
    other,
    warnings,
    removedCount: utm.length + clickIds.length,
  };
}

const PIXEL_RULES = [
  { id: 'ga4', name: 'Google Analytics 4', srcRe: /googletagmanager\.com\/gtag\/js\?[^"'\s]*\bid=(G-[A-Z0-9]+)/gi, idRe: /\b(G-[A-Z0-9]{6,14})\b/g },
  { id: 'gtm', name: 'Google Tag Manager', srcRe: /googletagmanager\.com\/gtm\.js\?[^"'\s]*\bid=(GTM-[A-Z0-9]+)/gi, idRe: /\b(GTM-[A-Z0-9]{5,12})\b/g },
  { id: 'gads', name: 'Google Ads Tag', srcRe: /googletagmanager\.com\/gtag\/js\?[^"'\s]*\bid=(AW-[0-9]+)/gi, idRe: /\b(AW-[0-9]{7,12})\b/g },
  { id: 'meta', name: 'Meta Pixel', srcRe: /connect\.facebook\.net\/[^"'\s]*fbevents\.js/gi, idRe: /fbq\(\s*['"]init['"]\s*,\s*['"](\d{8,20})['"]/g },
  { id: 'tiktok', name: 'TikTok Pixel', srcRe: /analytics\.tiktok\.com\/i18n\/pixel/gi, idRe: /ttq\.load\(\s*['"]([A-Z0-9]{8,24})['"]/g },
  { id: 'ym', name: 'Yandex Metrica', srcRe: /mc\.yandex\.(?:ru|com)\/metrika\/tag\.js/gi, idRe: /ym\(\s*(\d{6,12})\s*,\s*['"]init['"]/g },
  { id: 'vk', name: 'VK Pixel (Top.Mail.Ru)', srcRe: /top-fwz1\.mail\.ru\/js\/code\.js/gi, idRe: /_tmr\.push\(\{[^}]*id\s*:\s*['"]?(\d{5,12})['"]?/g },
  { id: 'clarity', name: 'Microsoft Clarity', srcRe: /clarity\.ms\/tag\/([a-z0-9]+)/gi, idRe: /clarity\.ms\/tag\/([a-z0-9]+)/gi },
  { id: 'hotjar', name: 'Hotjar', srcRe: /static\.hotjar\.com\/c\/hotjar-(\d+)\.js/gi, idRe: /hjid\s*:\s*(\d{4,12})/g },
  { id: 'linkedin', name: 'LinkedIn Insight', srcRe: /snap\.licdn\.com\/li\.lms-analytics\/insight\.min\.js/gi, idRe: /_linkedin_partner_id\s*=\s*['"]?(\d{4,12})['"]?/g },
];

export function detectPixelsFromDom({ scriptSrcs = [], inlineScripts = [] } = {}) {
  const srcBlob = (scriptSrcs || []).join('\n');
  const inlineBlob = (inlineScripts || []).join('\n');
  const fullBlob = `${srcBlob}\n${inlineBlob}`;
  const found = [];
  const warnings = [];

  for (const rule of PIXEL_RULES) {
    const srcMatches = Array.from(srcBlob.matchAll(new RegExp(rule.srcRe.source, rule.srcRe.flags)));
    const ids = new Set();
    for (const m of srcMatches) {
      if (m[1]) ids.add(m[1]);
    }
    for (const m of fullBlob.matchAll(new RegExp(rule.idRe.source, rule.idRe.flags))) {
      if (m[1]) ids.add(m[1]);
    }
    if (srcMatches.length > 0 || ids.size > 0) {
      found.push({
        id: rule.id,
        name: rule.name,
        ids: Array.from(ids),
        scriptLoads: srcMatches.length,
      });
      if (srcMatches.length > 1) {
        warnings.push(`${rule.name} script appears loaded ${srcMatches.length} times (check duplicate tags).`);
      }
      if (ids.size > 1 && rule.id !== 'gtm' && rule.id !== 'ga4') {
        warnings.push(`${rule.name} initialized with ${ids.size} different IDs (${Array.from(ids).join(', ')}).`);
      }
    }
  }

  return {
    count: found.length,
    pixels: found,
    warnings,
  };
}

export function formatDebugMarkdown(urlInfo, pixelInfo) {
  const lines = [
    '# UTM & Pixel Debugger Report',
    `- **Clean URL:** ${urlInfo.cleanUrl || 'N/A'}`,
    `- **UTM params:** ${urlInfo.utm.length}`,
    `- **Click IDs:** ${urlInfo.clickIds.length}`,
    `- **Detected Pixels:** ${pixelInfo.count}`,
    '',
  ];
  if (urlInfo.utm.length || urlInfo.clickIds.length) {
    lines.push('## Tracking Parameters');
    for (const p of [...urlInfo.utm, ...urlInfo.clickIds]) {
      lines.push(`- \`${p.key}\` = \`${p.value}\``);
    }
    lines.push('');
  }
  lines.push('## Detected Tags & Pixels');
  if (!pixelInfo.pixels.length) {
    lines.push('- None detected on this page.');
  } else {
    for (const px of pixelInfo.pixels) {
      lines.push(`- **${px.name}**${px.ids.length ? `: \`${px.ids.join('`, `')}\`` : ''} (loads: ${px.scriptLoads})`);
    }
  }
  const allWarnings = [...(urlInfo.warnings || []), ...(pixelInfo.warnings || [])];
  if (allWarnings.length) {
    lines.push('', '## Warnings');
    for (const w of allWarnings) lines.push(`- WARN: ${w}`);
  }
  return lines.join('\n') + '\n';
}
