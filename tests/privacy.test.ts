import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeIP,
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
  hashString,
  type IPInfo,
  type PrivacyData,
  type WebRTCInfo,
} from '../src/utils/privacy.ts';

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
    fpHistory: { previousId: null, previousDate: null, matches: null },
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

  it('validates IPv4 and IPv6 strings strictly', () => {
    assert.equal(isValidIPv4('203.0.113.42'), true);
    assert.equal(isValidIPv4('999.0.0.1'), false);
    assert.equal(isValidIPv4('Unknown'), false);
    assert.equal(isValidIP('2606:4700:4700::1111'), true);
    assert.equal(isValidIP('::ffff:203.0.113.5'), true);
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
  it('masks IPv4, IPv6, compressed IPv6, and IPv4-mapped IPv6 without mangling non-IP strings', () => {
    assert.equal(maskIP('203.0.113.42', true), '203.0.xxx.xxx');
    assert.equal(maskIP('203.0.113.42', false), '203.0.113.42');
    assert.equal(maskIP('2606:4700:4700::1111', true), '2606:4700:xxxx…');
    assert.equal(maskIP('::1', true), '1:xxxx…');
    assert.equal(maskIP('::', true), '::xxxx…');
    assert.equal(maskIP('::ffff:203.0.113.42', true), '::ffff:203.0.xxx.xxx');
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
  it('separates true VPN mismatches from normal STUN candidates matching HTTP IP', () => {
    const ipInfo = sampleIPInfo({ ip: '198.51.100.10', ipv4: '198.51.100.10', ipv6: '2606:4700::5' });
    const baseWebrtc: WebRTCInfo = { localIPs: [], publicIPs: [], cgnatIPs: [], mdnsCandidates: [], leaking: false };

    assert.equal(classifyWebRTC(baseWebrtc, ipInfo), 'none');
    assert.equal(classifyWebRTC({ ...baseWebrtc, publicIPs: ['198.51.100.10'], leaking: true }, ipInfo), 'public-same');
    assert.equal(classifyWebRTC({ ...baseWebrtc, publicIPs: ['2606:4700::5'], leaking: true }, ipInfo), 'public-same');
    assert.equal(classifyWebRTC({ ...baseWebrtc, publicIPs: ['203.0.113.99'], leaking: true }, ipInfo), 'vpn-leak');
    assert.equal(classifyWebRTC({ ...baseWebrtc, publicIPs: ['203.0.113.99'], leaking: true }, null), 'vpn-leak');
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

describe('getIPInfo resilience & non-blocking dual-stack', { concurrency: false }, () => {
  it('skips rate-limited 200 error payloads and resolves without waiting on stalled api6', async () => {
    const originalFetch = globalThis.fetch;
    let resolveDelayedV6!: (r: Response) => void;

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const host = new URL(String(input)).hostname;
      if (host === 'ipapi.co') {
        // Simulates ipapi.co returning 200 OK with { error: true, ip: ... }
        return new Response(JSON.stringify({ error: true, reason: 'RateLimited', ip: '198.51.100.2' }), { status: 200 });
      }
      if (host === 'freeipapi.com') {
        return new Response(
          JSON.stringify({
            ipAddress: '198.51.100.2',
            cityName: 'Denver',
            countryName: 'United States',
            regionName: 'Colorado',
            timeZone: 'America/Denver',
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
      assert.equal(initial.ipv4, '198.51.100.2');
      assert.equal(initial.ipv6, null);

      // Now finish the slow IPv6 ipify request and verify non-blocking enrichment fires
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
