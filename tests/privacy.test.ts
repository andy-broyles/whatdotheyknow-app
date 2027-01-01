import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  normalizeIP,
  expandIPv6,
  isValidIPv4,
  isValidIP,
  isPrivateIP,
  isCgnatIP,
  maskIP,
  sanitizeForPdf,
  isSoftwareRenderer,
  classifyWebRTC,
  parseUserAgent,
  withAddressFamilies,
  computeExposure,
  getIPInfo,
  getWebGLInfo,
  detectAdBlocker,
  runSpeedTests,
  checkFingerprintHistory,
  clearFingerprintHistory,
  hashString,
  type IPInfo,
  type PrivacyData,
  type WebRTCInfo,
} from '../src/utils/privacy.ts';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function sampleIPInfo(overrides: Partial<IPInfo> = {}): IPInfo {
  return {
    ip: '203.0.113.42',
    city: 'Austin',
    country: 'United States',
    region: 'Texas',
    isp: 'Example ISP',
    timezone: 'America/Chicago',
    latitude: 30.26,
    longitude: -97.74,
    vpnOrProxy: false,
    source: 'ipwho.is',
    ipv4: '203.0.113.42',
    ipv6: '2001:db8:abcd:ef01::1',
    ...overrides,
  };
}

function samplePrivacyData(overrides: Partial<PrivacyData> = {}): PrivacyData {
  return {
    ipInfo: sampleIPInfo(),
    fingerprint: 'abc123def456',
    canvasFingerprint: '0123456789abcdef',
    webgl: {
      vendor: 'AMD',
      renderer: 'ANGLE (AMD, Mesa Radeon RX 7900 XT, OpenGL 4.6)',
      available: true,
      unmasked: true,
    },
    webrtc: {
      localIPs: [],
      publicIPs: ['203.0.113.42'],
      cgnatIPs: [],
      mdnsCandidates: ['a1b2c3d4.local'],
      leaking: true,
    },
    fonts: ['Arial', 'Consolas', 'Courier New', 'Georgia', 'Segoe UI', 'Tahoma', 'Verdana'],
    adBlocker: true,
    cookies: { enabled: true, firstPartyWrite: 'Allowed', thirdParty: 'Not testable from this page' },
    screen: { width: 1920, height: 1080, availWidth: 1920, availHeight: 1040, colorDepth: 24, pixelRatio: 1 },
    locale: { timezone: 'America/Chicago', utcOffset: 'UTC-06:00', language: 'en-US', languages: ['en-US', 'en'], platform: 'Win32' },
    userAgent: 'Mozilla/5.0',
    parsedUA: { browser: 'Firefox', os: 'Linux' },
    speedTests: [],
    connection: null,
    hardware: { hardwareConcurrency: 8, deviceMemory: 8 },
    referrer: '(none or blocked)',
    doNotTrack: 'Not set',
    gpc: 'Enabled',
    storageEstimate: { quota: 1024 * 1024, usage: 1024, usagePercent: '0.1%' },
    audioFingerprint: '124.0434',
    mediaDevices: { audioinput: 1, audiooutput: 1, videoinput: 1, labelsVisible: false },
    permissions: [],
    clientHints: {
      supported: true,
      brands: ['Chromium 132'],
      mobile: false,
      platform: 'Linux',
      platformVersion: null,
      architecture: 'x86',
      model: null,
      fullVersion: 'Chromium 132.0.6834.83',
    },
    preferences: {
      colorScheme: 'Dark',
      reducedMotion: false,
      highContrast: false,
      invertedColors: false,
      forcedColors: false,
      colorGamut: 'sRGB',
      touchSupport: false,
      maxTouchPoints: 0,
      pointerType: 'Mouse or trackpad',
    },
    battery: null,
    fpHistory: { previousId: null, previousDate: null, matches: null, saved: true },
    webdriver: false,
    pdfViewerEnabled: true,
    speechVoices: { count: 2, names: ['English (US)', 'English (UK)'] },
    ...overrides,
  };
}

describe('IP validation & classification', () => {
  it('normalizes brackets and IPv6 zone indices', () => {
    assert.equal(normalizeIP(' [fe80::1%eth0] '), 'fe80::1');
    assert.equal(normalizeIP('203.0.113.7'), '203.0.113.7');
  });

  it('expands compressed IPv6 and rejects malformed IPv6 strings strictly', () => {
    assert.deepEqual(expandIPv6('2600::9f8e'), ['2600', '0', '0', '0', '0', '0', '0', '9f8e']);
    assert.deepEqual(expandIPv6('::1'), ['0', '0', '0', '0', '0', '0', '0', '1']);
    assert.deepEqual(expandIPv6('::ffff:203.0.113.5'), ['0', '0', '0', '0', '0', 'ffff', 'cb00', '7105']);
    assert.equal(expandIPv6(':::'), null);
    assert.equal(expandIPv6('dead:beef'), null);
    assert.equal(expandIPv6('2001::db8::1'), null);
    assert.equal(expandIPv6('fffff::1'), null);
    assert.equal(expandIPv6(':1'), null);

    assert.equal(isValidIPv4('203.0.113.42'), true);
    assert.equal(isValidIPv4('999.0.0.1'), false);
    assert.equal(isValidIPv4('Unknown'), false);
    assert.equal(isValidIP('2606:4700:4700::1111'), true);
    assert.equal(isValidIP('::ffff:203.0.113.5'), true);
    assert.equal(isValidIP(':::'), false);
    assert.equal(isValidIP('dead:beef'), false);
    assert.equal(isValidIP('Unknown'), false);
    assert.equal(isValidIP('abc.local'), false);
  });

  it('classifies RFC 1918, loopback, link-local, IPv6 local, and IPv4-mapped private IPs', () => {
    assert.equal(isPrivateIP('10.0.0.1'), true);
    assert.equal(isPrivateIP('172.16.0.1'), true);
    assert.equal(isPrivateIP('172.31.255.254'), true);
    assert.equal(isPrivateIP('172.32.0.1'), false);
    assert.equal(isPrivateIP('192.168.1.25'), true);
    assert.equal(isPrivateIP('169.254.10.20'), true);
    assert.equal(isPrivateIP('127.0.0.1'), true);
    assert.equal(isPrivateIP('::1'), true);
    assert.equal(isPrivateIP('::'), true);
    assert.equal(isPrivateIP('fe80::1234%en0'), true);
    assert.equal(isPrivateIP('fd12:3456::1'), true);
    assert.equal(isPrivateIP('::ffff:192.168.1.9'), true);
    assert.equal(isPrivateIP('::ffff:c0a8:0109'), true);
    assert.equal(isPrivateIP('::ffff:8.8.8.8'), false);
    assert.equal(isPrivateIP('8.8.8.8'), false);
  });

  it('classifies RFC 6598 CGNAT (100.64.0.0/10) accurately', () => {
    assert.equal(isCgnatIP('100.64.0.1'), true);
    assert.equal(isCgnatIP('100.127.255.254'), true);
    assert.equal(isCgnatIP('::ffff:100.100.100.100'), true);
    assert.equal(isCgnatIP('100.63.255.255'), false);
    assert.equal(isCgnatIP('100.128.0.1'), false);
  });
});

describe('maskIP & sanitizeForPdf', () => {
  it('masks IPv4, IPv6, ::-compressed IPv6 (without leaking host hextets), and IPv4-mapped IPv6', () => {
    assert.equal(maskIP('203.0.113.42', true), '203.0.xxx.xxx');
    assert.equal(maskIP('203.0.113.42', false), '203.0.113.42');
    assert.equal(maskIP('2606:4700:4700::1111', true), '2606:4700:xxxx…');
    assert.equal(maskIP('2600::9f8e', true), '2600:0:xxxx…');
    assert.equal(maskIP('fe80::1a2b', true), 'fe80:0:xxxx…');
    assert.equal(maskIP('::1', true), '::xxxx…');
    assert.equal(maskIP('::', true), '::xxxx…');
    assert.equal(maskIP('::ffff:203.0.113.42', true), '::ffff:203.0.xxx.xxx');
    assert.equal(maskIP('::ffff:cb00:712a', true), '::ffff:203.0.xxx.xxx');
    assert.equal(maskIP('Unknown', true), 'Unknown');
    assert.equal(maskIP('a1b2.local', true), 'a1b2.local');
  });

  it('normalizes smart punctuation, dimensions, and non-Latin glyphs for PDF output', () => {
    assert.equal(
      sanitizeForPdf('Couldn’t look up — 1920×1080… São Paulo | 日本語'),
      "Couldn't look up - 1920x1080... Sao Paulo | ???",
    );
  });
});

describe('WebRTC, GPU, User-Agent & Exposure heuristics', () => {
  it('separates true VPN mismatches, matching /64 IPv6 prefixes, and blocked HTTP lookups', () => {
    const ipInfo = sampleIPInfo({ ip: '198.51.100.10', ipv4: '198.51.100.10', ipv6: '2606:4700:abcd:1234::5' });
    const baseWebrtc: WebRTCInfo = { localIPs: [], publicIPs: [], cgnatIPs: [], mdnsCandidates: [], leaking: false };

    assert.equal(classifyWebRTC(baseWebrtc, ipInfo), 'none');
    assert.equal(classifyWebRTC({ ...baseWebrtc, publicIPs: ['198.51.100.10'], leaking: true }, ipInfo), 'public-same');
    assert.equal(classifyWebRTC({ ...baseWebrtc, publicIPs: ['2606:4700:abcd:1234::5'], leaking: true }, ipInfo), 'public-same');
    // RFC 8981 temporary IPv6 address inside the same /64 prefix is not a VPN leak
    assert.equal(
      classifyWebRTC({ ...baseWebrtc, publicIPs: ['2606:4700:abcd:1234:9988:7766:5544:3322'], leaking: true }, ipInfo),
      'public-same',
    );
    // Different /64 prefix or different IPv4 IS a VPN leak
    assert.equal(
      classifyWebRTC({ ...baseWebrtc, publicIPs: ['2606:4700:abcd:9999::1'], leaking: true }, ipInfo),
      'vpn-leak',
    );
    assert.equal(classifyWebRTC({ ...baseWebrtc, publicIPs: ['203.0.113.99'], leaking: true }, ipInfo), 'vpn-leak');
    // Blocked HTTP IP lookup (ipInfo === null) is 'public-unverified', not a false 'vpn-leak'
    assert.equal(classifyWebRTC({ ...baseWebrtc, publicIPs: ['203.0.113.99'], leaking: true }, null), 'public-unverified');

    const unverifiedExposure = computeExposure(
      samplePrivacyData({
        ipInfo: null,
        webrtc: { ...baseWebrtc, publicIPs: ['203.0.113.99'], leaking: true },
      }),
    );
    const rtcSig = unverifiedExposure.signals.find(s => s.label === 'Real IP leaks through calls')!;
    assert.equal(rtcSig.exposed, false);
    assert.equal(rtcSig.detail, 'STUN active (HTTP IP blocked)');
  });

  it('keeps Linux Mesa hardware GPUs exposed while treating software rasterizers as non-hardware', () => {
    assert.equal(isSoftwareRenderer('ANGLE (AMD, Mesa Radeon RX 7900 XT, OpenGL 4.6)'), false);
    assert.equal(isSoftwareRenderer('Apple M3 Pro'), false);
    assert.equal(isSoftwareRenderer('Google SwiftShader'), true);
    assert.equal(isSoftwareRenderer('llvmpipe (LLVM 17.0.6, 256 bits)'), true);
    assert.equal(isSoftwareRenderer('Microsoft Basic Render Driver'), true);

    const linuxData = samplePrivacyData();
    const expLinux = computeExposure(linuxData);
    const gpuSig = expLinux.signals.find(s => s.label === 'Graphics card name visible')!;
    const rtcSig = expLinux.signals.find(s => s.label === 'Real IP leaks through calls')!;
    assert.equal(gpuSig.exposed, true);
    assert.equal(gpuSig.detail, 'Chip name is readable');
    assert.equal(rtcSig.exposed, false);
    assert.equal(rtcSig.detail, 'Same IP as page (STUN active)');

    const swData = samplePrivacyData({
      webgl: { vendor: 'Google Inc.', renderer: 'Google SwiftShader', available: true, unmasked: true },
    });
    const swGpuSig = computeExposure(swData).signals.find(s => s.label === 'Graphics card name visible')!;
    assert.equal(swGpuSig.exposed, false);
    assert.equal(swGpuSig.detail, 'Software renderer only');
  });

  it('releases temporary WebGL contexts via WEBGL_lose_context', () => {
    const origDocument = globalThis.document;
    let lostContextCalled = false;
    globalThis.document = {
      createElement: () => ({
        getContext: () => ({
          getExtension: (name: string) => {
            if (name === 'WEBGL_debug_renderer_info') {
              return { UNMASKED_VENDOR_WEBGL: 1, UNMASKED_RENDERER_WEBGL: 2 };
            }
            if (name === 'WEBGL_lose_context') {
              return { loseContext: () => { lostContextCalled = true; } };
            }
            return null;
          },
          getParameter: (param: number) => (param === 1 ? 'TestVendor' : 'TestRenderer'),
        }),
      }),
    } as unknown as Document;

    try {
      const info = getWebGLInfo();
      assert.equal(info.vendor, 'TestVendor');
      assert.equal(info.renderer, 'TestRenderer');
      assert.equal(lostContextCalled, true);
    } finally {
      globalThis.document = origDocument;
    }
  });

  it('parses browser and OS user agents including iPadOS touch disambiguation', () => {
    assert.deepEqual(
      parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', 0),
      { browser: 'Microsoft Edge', os: 'Windows 10/11 (the UA cannot distinguish them)' },
    );
    assert.deepEqual(
      parseUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', 5),
      { browser: 'Safari', os: 'iPadOS (reports as macOS)' },
    );
  });

  it('merges dual-stack IPv4 and IPv6 families', () => {
    const base = {
      ip: '2606:4700::1',
      city: 'Dallas',
      country: 'United States',
      region: 'Texas',
      isp: 'Cloudflare',
      timezone: 'America/Chicago',
      latitude: 0,
      longitude: 0,
      vpnOrProxy: false,
      source: 'ipwho.is',
    };
    const merged = withAddressFamilies(base, '198.51.100.7', null);
    assert.equal(merged.ipv6, '2606:4700::1');
    assert.equal(merged.ipv4, '198.51.100.7');
    assert.equal(hashString('WhatDoTheyKnow').length, 16);
  });
});

describe('Fingerprint history & storage safety', () => {
  it('skips saving error strings, validates stored JSON, and re-records cleanly after clear', () => {
    const store = new Map<string, string>();
    const origStorage = globalThis.localStorage;
    globalThis.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); },
      key: () => null,
      length: 0,
    };

    try {
      clearFingerprintHistory();

      // Failed fingerprint generation must NOT poison localStorage
      const failed = checkFingerprintHistory('Unable to generate');
      assert.equal(failed.matches, null);
      assert.equal(failed.saved, false);
      assert.equal(store.has('wdtk-fingerprint-history'), false);

      // Malformed stored JSON (missing valid date) is ignored safely
      store.set('wdtk-fingerprint-history', JSON.stringify({ id: 'old', date: 'not-a-date' }));
      const firstValid = checkFingerprintHistory('visitor-1');
      assert.equal(firstValid.matches, null);
      assert.equal(firstValid.saved, true);

      // Clearing resets session memo so subsequent Refresh re-records
      clearFingerprintHistory();
      assert.equal(store.has('wdtk-fingerprint-history'), false);
      const afterClear = checkFingerprintHistory('visitor-1');
      assert.equal(afterClear.matches, null);
      assert.equal(afterClear.saved, true);
      assert.equal(store.has('wdtk-fingerprint-history'), true);
    } finally {
      clearFingerprintHistory();
      globalThis.localStorage = origStorage;
    }
  });
});

describe('Network resilience, timeouts & non-blocking dual-stack', { concurrency: false }, () => {
  it('skips rate-limited 200 error payloads, parses freeipapi ASN/timeZones, and resolves without waiting on stalled api6', async () => {
    const originalFetch = globalThis.fetch;
    let resolveDelayedV6!: (r: Response) => void;

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const host = new URL(String(input)).hostname;
      if (host === 'free.freeipapi.com' || host === 'freeipapi.com') {
        return new Response(
          JSON.stringify({
            ipAddress: '198.51.100.2',
            cityName: 'Denver',
            countryName: 'United States',
            regionName: 'Colorado',
            timeZone: 'America/Denver',
            asnOrganization: 'Example Fiber LLC',
            isProxy: false,
          }),
          { status: 200 },
        );
      }
      if (host === 'api.ipify.org') {
        return new Response(JSON.stringify({ ip: '198.51.100.2' }), { status: 200 });
      }
      if (host === 'api6.ipify.org') {
        return new Promise<Response>((resolve, reject) => {
          resolveDelayedV6 = resolve;
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
        });
      }
      throw new Error('Unexpected host: ' + host);
    }) as typeof fetch;

    try {
      let updatedFromCallback: IPInfo | null = null;
      const initial = await getIPInfo(undefined, (updated) => {
        updatedFromCallback = updated;
      });

      assert.ok(initial);
      assert.equal(initial.source, 'freeipapi.com');
      assert.equal(initial.city, 'Denver');
      assert.equal(initial.isp, 'Example Fiber LLC');
      assert.equal(initial.timezone, 'America/Denver');
      assert.equal(initial.ipv4, '198.51.100.2');
      assert.equal(initial.ipv6, null);

      resolveDelayedV6(new Response(JSON.stringify({ ip: '2001:db8::99' }), { status: 200 }));
      await new Promise(r => setTimeout(r, 20));
      assert.ok(updatedFromCallback);
      assert.equal((updatedFromCallback as IPInfo).ipv6, '2001:db8::99');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('falls back to ipify IP-only result when all geolocation trackers are blocked', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request) => {
      const host = new URL(String(input)).hostname;
      if (host === 'api.ipify.org') {
        return new Response(JSON.stringify({ ip: '203.0.113.77' }), { status: 200 });
      }
      if (host === 'api6.ipify.org') {
        throw new Error('IPv6 unreachable');
      }
      if (host === 'ipwho.is') {
        return new Response(JSON.stringify({ success: false, message: 'blocked' }), { status: 200 });
      }
      throw new Error('Blocked by uBlock');
    }) as typeof fetch;

    try {
      const res = await getIPInfo();
      assert.ok(res);
      assert.equal(res.source, 'ipify.org');
      assert.equal(res.ip, '203.0.113.77');
      assert.equal(res.ipv4, '203.0.113.77');
      assert.equal(res.ipv6, null);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('aborts detectAdBlocker and runSpeedTests cleanly when signal is aborted on blackholed hosts', async () => {
    const originalFetch = globalThis.fetch;
    const origDocument = globalThis.document;
    const origGetComputedStyle = globalThis.getComputedStyle;

    globalThis.document = {
      createElement: () => ({
        className: '',
        style: { cssText: '' },
        offsetHeight: 1,
        offsetParent: {},
        remove: () => {},
      }),
      body: { appendChild: () => {} },
    } as unknown as Document;
    globalThis.getComputedStyle = (() => ({ display: 'block' })) as unknown as typeof getComputedStyle;

    globalThis.fetch = ((_input: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      })) as typeof fetch;

    try {
      const ac = new AbortController();
      setTimeout(() => ac.abort(), 140);
      const blocked = await detectAdBlocker(ac.signal);
      assert.equal(blocked, false);

      const speedAc = new AbortController();
      setTimeout(() => speedAc.abort(), 30);
      const results = await runSpeedTests(() => {}, speedAc.signal);
      assert.equal(results.length, 5);
    } finally {
      globalThis.fetch = originalFetch;
      globalThis.document = origDocument;
      globalThis.getComputedStyle = origGetComputedStyle;
    }
  });

  it('generates a valid PDF report buffer with sanitized Unicode text via jsPDF', async () => {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    doc.setFont('helvetica', 'bold').setFontSize(16);
    doc.text(sanitizeForPdf('What Do They Know? Privacy Report (IPs hidden)'), 48, 48);
    doc.setFont('helvetica', 'normal').setFontSize(9);
    const lines = doc.splitTextToSize(
      sanitizeForPdf('Couldn’t look up — 1920×1080… Microsoft Haruka - 日本語'),
      400,
    ) as string[];
    doc.text(lines, 48, 72);
    const pdfOutput = doc.output();
    assert.ok(pdfOutput.startsWith('%PDF-'));
    assert.ok(pdfOutput.length > 500);
  });
});

describe('Security headers & CSP parity', () => {
  it('keeps vercel.json script-src SHA-256 hash in sync with index.html and pins connect-src origins', () => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
    const vercelConfig = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8')) as {
      headers: { headers: { key: string; value: string }[] }[];
    };
    const cspHeader = vercelConfig.headers[0]?.headers.find(h => h.key === 'Content-Security-Policy')?.value ?? '';
    assert.ok(cspHeader.length > 0, 'CSP header must exist in vercel.json');

    // Every executable inline <script> (excluding type="application/ld+json" and external src=) must match a SHA-256 in script-src
    const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi)];
    assert.ok(inlineScripts.length > 0, 'Expected inline theme boot script in index.html');
    for (const match of inlineScripts) {
      const sha256 = crypto.createHash('sha256').update(match[1]).digest('base64');
      assert.ok(
        cspHeader.includes(`'sha256-${sha256}'`),
        `Missing 'sha256-${sha256}' in vercel.json CSP script-src`,
      );
    }

    // connect-src must not use an open 'https:' wildcard and must cover every https:// URL in src/utils/privacy.ts
    const connectDirective = cspHeader.split(';').map(s => s.trim()).find(s => s.startsWith('connect-src ')) ?? '';
    const connectTokens = connectDirective.replace(/^connect-src\s+/, '').split(/\s+/);
    assert.equal(connectTokens.includes('https:'), false, 'connect-src should pin explicit origins instead of wildcard https:');

    const privacySrc = fs.readFileSync(path.join(ROOT_DIR, 'src/utils/privacy.ts'), 'utf8');
    const urls = [...privacySrc.matchAll(/https:\/\/[a-z0-9.-]+/gi)].map(m => m[0].toLowerCase());
    assert.ok(urls.length >= 10);
    for (const origin of new Set(urls)) {
      assert.ok(
        connectTokens.includes(origin),
        `Origin ${origin} in src/utils/privacy.ts is not allowlisted in vercel.json connect-src`,
      );
    }
  });
});

describe('VPN affiliate note', () => {
  it('uses one placeholder Surfshark URL and marks the link as sponsored', () => {
    const affiliateSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/affiliate.ts'), 'utf8');
    assert.match(affiliateSrc, /export const AFFILIATE_VPN_URL = 'https:\/\/surfshark\.com\/';/);
    assert.equal(affiliateSrc.includes('?'), false);
    assert.match(affiliateSrc, /TODO: replace this placeholder/);

    const noteSrc = fs.readFileSync(path.join(ROOT_DIR, 'src/components/VpnNote.tsx'), 'utf8');
    assert.match(noteSrc, /rel="sponsored noopener"/);
    assert.match(noteSrc, /Affiliate link: we may earn a commission, at no extra cost to you/);

    const vpnHtml = fs.readFileSync(path.join(ROOT_DIR, 'vpn-check/index.html'), 'utf8');
    assert.match(vpnHtml, /rel="sponsored noopener"/);
    assert.match(vpnHtml, /https:\/\/surfshark\.com\//);
    assert.equal(vpnHtml.includes('surfshark.com/?'), false);

    for (const page of ['what-is-my-ip', 'browser-fingerprint-test', 'am-i-being-tracked']) {
      const html = fs.readFileSync(path.join(ROOT_DIR, page, 'index.html'), 'utf8');
      assert.equal(html.includes('surfshark.com'), false, `${page} should not repeat the affiliate link`);
    }
  });
});
