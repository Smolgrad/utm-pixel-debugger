import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTrackingUrl, detectPixelsFromDom, formatDebugMarkdown } from '../extension/analyzer.js';

test('parseTrackingUrl extracts UTM, click IDs, strips them cleanly, and keeps functional params', () => {
  const res = parseTrackingUrl(
    'https://example.com/shop?page=2&utm_source=meta&utm_medium=cpc&utm_campaign=spring&gclid=abc123&fbclid=xyz#top'
  );
  assert.equal(res.valid, true);
  assert.equal(res.utm.length, 3);
  assert.equal(res.clickIds.length, 2);
  assert.equal(res.removedCount, 5);
  assert.equal(res.cleanUrl, 'https://example.com/shop?page=2#top');
  assert.equal(res.warnings.length, 0);
});

test('parseTrackingUrl warns on incomplete or duplicate UTM tags', () => {
  const res = parseTrackingUrl('https://example.com/?utm_source=news&utm_source=dup&utm_campaign=');
  assert.ok(res.warnings.some((w) => /Duplicate/.test(w)));
  assert.ok(res.warnings.some((w) => /Empty/.test(w)));
  assert.ok(res.warnings.some((w) => /incomplete/.test(w)));
});

test('detectPixelsFromDom finds GA4, GTM, Meta, TikTok, Metrica, VK and flags duplicate script loads', () => {
  const px = detectPixelsFromDom({
    scriptSrcs: [
      'https://www.googletagmanager.com/gtag/js?id=G-ABC12345',
      'https://www.googletagmanager.com/gtm.js?id=GTM-XYZ987',
      'https://connect.facebook.net/en_US/fbevents.js',
      'https://connect.facebook.net/en_US/fbevents.js',
      'https://analytics.tiktok.com/i18n/pixel/events.js',
      'https://mc.yandex.ru/metrika/tag.js',
      'https://top-fwz1.mail.ru/js/code.js',
    ],
    inlineScripts: [
      "fbq('init', '123456789012');",
      "ttq.load('TTPIXEL12345');",
      "ym(98765432, 'init', {});",
      "_tmr.push({id: '3344556', type: 'pageView'});",
    ],
  });
  const ids = px.pixels.map((p) => p.id).sort();
  assert.deepEqual(ids, ['ga4', 'gtm', 'meta', 'tiktok', 'vk', 'ym']);
  assert.ok(px.warnings.some((w) => /Meta Pixel.*2 times/.test(w)));
  const md = formatDebugMarkdown(parseTrackingUrl('https://example.com/?utm_source=a&utm_medium=b'), px);
  assert.match(md, /Detected Pixels:\*\* 6/);
});
