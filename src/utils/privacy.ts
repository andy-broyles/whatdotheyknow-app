// Types
export interface IPInfo {
  ip: string;
  city: string;
  country: string;
  region: string;
  isp: string;
  timezone: string;
  latitude: number;
  longitude: number;
  // true/false when the API reports VPN or proxy; null = API doesn't say.
  // Datacenter/hosting alone is not treated as a VPN.
  vpnOrProxy: boolean | null;
  source: string;
  /** Public IPv4 if we saw one; null if this connection doesn't appear to have it. */
  ipv4: string | null;
  /** Public IPv6 if we saw one; null if this connection doesn't appear to have it. */
  ipv6: string | null;
}

export interface WebRTCInfo {
  localIPs: string[];
  publicIPs: string[];
  cgnatIPs: string[];
  mdnsCandidates: string[];
  // True when any public IP was observed in WebRTC ICE candidates.
  // Use classifyWebRTC(webrtc, ipInfo) to distinguish an actual VPN/proxy
  // mismatch ('vpn-leak') from matching the HTTP IP ('public-same').
  leaking: boolean;
}

export type WebRTCExposureState = 'vpn-leak' | 'public-same' | 'public-unverified' | 'none';

export interface WebGLInfo {
  vendor: string;
  renderer: string;
  available: boolean;
  /** True only when WEBGL_debug_renderer_info gave an unmasked name. */
  unmasked: boolean;
}

const IP_LOOKUP_TIMEOUT_MS = 3000;
const IPIFY_TIMEOUT_MS = 3000;
const ADBLOCK_TIMEOUT_MS = 2000;
const LATENCY_TIMEOUT_MS = 2500;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<Response> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

export function normalizeIP(ip: string): string {
  return ip.trim().replace(/^\[/, '').replace(/\]$/, '').split('%')[0];
}

export function isValidIPv4(ip: string): boolean {
  const host = normalizeIP(ip);
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
  const parts = host.split('.').map(Number);
  return parts.length === 4 && parts.every(n => Number.isInteger(n) && n >= 0 && n <= 255);
}

// Expand a valid IPv6 string (including '::' zero-compression and trailing
// dotted-quad IPv4 such as '::ffff:203.0.113.5') into 8 canonical lowercase
// 16-bit hex groups, or return null if the address is not valid IPv6.
export function expandIPv6(ip: string): string[] | null {
  const host = normalizeIP(ip);
  if (!host || !host.includes(':')) return null;

  const doubleColonParts = host.split('::');
  if (doubleColonParts.length > 2) return null;

  const convertTailIPv4 = (groups: string[]): string[] | null => {
    if (groups.length === 0) return groups;
    const last = groups[groups.length - 1];
    if (!last.includes('.')) return groups;
    if (!isValidIPv4(last)) return null;
    const [a, b, c, d] = last.split('.').map(Number);
    const hi = (((a << 8) | b) >>> 0).toString(16);
    const lo = (((c << 8) | d) >>> 0).toString(16);
    return [...groups.slice(0, -1), hi, lo];
  };

  let groups: string[];
  if (doubleColonParts.length === 1) {
    if (host.startsWith(':') || host.endsWith(':')) return null;
    const converted = convertTailIPv4(host.split(':'));
    if (!converted || converted.length !== 8) return null;
    groups = converted;
  } else {
    const rawLeft = doubleColonParts[0] ? doubleColonParts[0].split(':') : [];
    const rawRight = doubleColonParts[1] ? doubleColonParts[1].split(':') : [];
    const right = convertTailIPv4(rawRight);
    if (!right) return null;
    const missing = 8 - (rawLeft.length + right.length);
    if (missing < 1) return null;
    groups = [...rawLeft, ...Array<string>(missing).fill('0'), ...right];
  }

  if (!groups.every(g => /^[0-9a-f]{1,4}$/i.test(g))) return null;
  return groups.map(g => parseInt(g, 16).toString(16));
}

function unwrapIPv4Mapped(host: string): string | null {
  const m = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(host);
  if (m && isValidIPv4(m[1])) return m[1];
  const expanded = expandIPv6(host);
  if (expanded && expanded.slice(0, 5).every(g => g === '0') && expanded[5] === 'ffff') {
    const hi = parseInt(expanded[6], 16);
    const lo = parseInt(expanded[7], 16);
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }
  return null;
}

export function isValidIP(ip: string): boolean {
  const host = normalizeIP(ip);
  if (!host) return false;
  return isValidIPv4(host) || expandIPv6(host) !== null;
}

// Mask an IPv4 or IPv6 address for safer sharing while leaving non-IP labels intact.
export function maskIP(ip: string, redact = true): string {
  if (!redact || !ip) return ip;
  const host = normalizeIP(ip);
  const mapped = unwrapIPv4Mapped(host);
  if (mapped && isValidIPv4(mapped)) {
    return '::ffff:' + mapped.split('.').slice(0, 2).join('.') + '.xxx.xxx';
  }
  if (isValidIPv4(host)) {
    return host.split('.').slice(0, 2).join('.') + '.xxx.xxx';
  }
  const expanded = expandIPv6(host);
  if (expanded) {
    if (expanded.slice(0, 7).every(g => g === '0')) return '::xxxx…';
    return expanded.slice(0, 2).join(':') + ':xxxx…';
  }
  return ip;
}

// jsPDF's built-in Type1 Helvetica font only encodes WinAnsi / Latin-1 cleanly.
// Normalize smart punctuation and replace unsupported >U+00FF glyphs so PDFs never garble.
export function sanitizeForPdf(text: string): string {
  return text
    .replace(/[\u2018\u2019\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201F]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, '?');
}

export function isSoftwareRenderer(renderer: string): boolean {
  // Note: Linux Mesa drivers ('ANGLE (AMD, Mesa Radeon RX 7900...)') report real
  // GPU hardware and are intentionally NOT treated as software rasterizers.
  return /swiftshader|llvmpipe|softpipe|basic render/i.test(renderer);
}

export function classifyWebRTC(webrtc: WebRTCInfo, ipInfo: IPInfo | null): WebRTCExposureState {
  if (webrtc.publicIPs.length === 0) return 'none';
  if (!ipInfo) return 'public-unverified';

  const knownExact = new Set<string>();
  const knownV6Prefixes = new Set<string>();

  for (const raw of [ipInfo.ip, ipInfo.ipv4, ipInfo.ipv6]) {
    if (typeof raw !== 'string' || !raw) continue;
    const norm = normalizeIP(raw).toLowerCase();
    const mapped = unwrapIPv4Mapped(norm);
    if (mapped) {
      knownExact.add(mapped);
      continue;
    }
    const expanded = expandIPv6(norm);
    if (expanded) {
      knownExact.add(expanded.join(':'));
      knownV6Prefixes.add(expanded.slice(0, 4).join(':'));
    } else {
      knownExact.add(norm);
    }
  }

  const hasMismatch = webrtc.publicIPs.some((ip) => {
    const norm = normalizeIP(ip).toLowerCase();
    const mapped = unwrapIPv4Mapped(norm);
    if (mapped) return !knownExact.has(mapped);
    const expanded = expandIPv6(norm);
    if (expanded) {
      return !knownExact.has(expanded.join(':')) && !knownV6Prefixes.has(expanded.slice(0, 4).join(':'));
    }
    return !knownExact.has(norm);
  });

  return hasMismatch ? 'vpn-leak' : 'public-same';
}

async function fetchIpify(url: string, signal?: AbortSignal, timeoutMs = IPIFY_TIMEOUT_MS): Promise<string | null> {
  try {
    const response = await fetchWithTimeout(url, {}, timeoutMs, signal);
    if (!response.ok) return null;
    const data = (await response.json()) as { ip?: unknown };
    return typeof data.ip === 'string' && isValidIP(data.ip) ? normalizeIP(data.ip) : null;
  } catch {
    return null;
  }
}

export function withAddressFamilies(
  info: Omit<IPInfo, 'ipv4' | 'ipv6'>,
  ipv4: string | null,
  ipv6: string | null,
): IPInfo {
  const geoIsV6 = info.ip.includes(':');
  return {
    ...info,
    ipv4: geoIsV6 ? ipv4 : info.ip,
    ipv6: geoIsV6 ? info.ip : ipv6,
  };
}

// Get IP and geolocation info, with optional non-blocking dual-stack enrichment
// so a blackholed IPv6 route never stalls initial page render for 3 seconds.
export async function getIPInfo(
  signal?: AbortSignal,
  onFamiliesUpdate?: (updated: IPInfo) => void,
): Promise<IPInfo | null> {
  const otherFamilies = Promise.all([
    fetchIpify('https://api.ipify.org?format=json', signal),
    fetchIpify('https://api6.ipify.org?format=json', signal),
  ]);

  const apis = [
    {
      url: 'https://ipapi.co/json/',
      parse: (data: Record<string, unknown>) => {
        if (data.error === true) return null;
        return {
          ip: typeof data.ip === 'string' ? normalizeIP(data.ip) : '',
          city: (data.city as string) || 'Unknown',
          country: (data.country_name as string) || 'Unknown',
          region: (data.region as string) || 'Unknown',
          isp: (data.org as string) || 'Unknown',
          timezone: (data.timezone as string) || 'Unknown',
          latitude: (data.latitude as number) || 0,
          longitude: (data.longitude as number) || 0,
          vpnOrProxy: null, // ipapi.co free tier doesn't report proxy status
          source: 'ipapi.co',
        };
      },
    },
    {
      url: 'https://freeipapi.com/api/json',
      parse: (data: Record<string, unknown>) => ({
        ip: typeof data.ipAddress === 'string' ? normalizeIP(data.ipAddress) : '',
        city: (data.cityName as string) || 'Unknown',
        country: (data.countryName as string) || 'Unknown',
        region: (data.regionName as string) || 'Unknown',
        isp: (data.asnOrganization as string) || (data.isp as string) || 'Unknown',
        timezone:
          (data.timeZone as string) ||
          (Array.isArray(data.timeZones) && typeof data.timeZones[0] === 'string' ? data.timeZones[0] : '') ||
          'Unknown',
        latitude: (data.latitude as number) || 0,
        longitude: (data.longitude as number) || 0,
        vpnOrProxy: typeof data.isProxy === 'boolean' ? data.isProxy : null,
        source: 'freeipapi.com',
      }),
    },
    {
      url: 'https://ipwho.is/',
      parse: (data: Record<string, unknown>) => {
        if (data.success === false) return null;
        const security = data.security as Record<string, unknown> | undefined;
        const conn = data.connection as Record<string, unknown> | undefined;
        let vpnOrProxy: boolean | null = null;
        if (security && (typeof security.vpn === 'boolean' || typeof security.proxy === 'boolean')) {
          vpnOrProxy = security.vpn === true || security.proxy === true;
        }
        return {
          ip: typeof data.ip === 'string' ? normalizeIP(data.ip) : '',
          city: (data.city as string) || 'Unknown',
          country: (data.country as string) || 'Unknown',
          region: (data.region as string) || 'Unknown',
          isp: (conn?.isp as string) || 'Unknown',
          timezone: ((data.timezone as Record<string, unknown>)?.id as string) || 'Unknown',
          latitude: (data.latitude as number) || 0,
          longitude: (data.longitude as number) || 0,
          vpnOrProxy,
          source: 'ipwho.is',
        };
      },
    },
  ];

  for (const api of apis) {
    if (signal?.aborted) return null;
    try {
      const response = await fetchWithTimeout(api.url, {}, IP_LOOKUP_TIMEOUT_MS, signal);
      if (response.ok) {
        const data = (await response.json()) as Record<string, unknown>;
        const result = api.parse(data);
        if (result && isValidIP(result.ip)) {
          if (onFamiliesUpdate) {
            const initial = withAddressFamilies(result, null, null);
            otherFamilies.then(([ipv4, ipv6]) => {
              if (signal?.aborted) return;
              const enriched = withAddressFamilies(result, ipv4, ipv6);
              if (enriched.ipv4 !== initial.ipv4 || enriched.ipv6 !== initial.ipv6) {
                onFamiliesUpdate(enriched);
              }
            });
            return initial;
          }
          const [ipv4, ipv6] = await otherFamilies;
          return withAddressFamilies(result, ipv4, ipv6);
        }
      }
    } catch {
      if (signal?.aborted) return null;
      // Timeout, network error, or abort — try the next API
      continue;
    }
  }

  // All geolocation databases failed or were blocked (e.g. uBlock privacy lists),
  // so check whether plain IP echo (ipify) still succeeded.
  if (signal?.aborted) return null;
  const [ipv4, ipv6] = await otherFamilies;
  const primary = ipv4 ?? ipv6;
  if (primary) {
    return {
      ip: primary,
      city: 'Hidden (geo lookup blocked)',
      country: 'Unknown',
      region: 'Unknown',
      isp: 'Not available (geo lookup blocked)',
      timezone: 'Unknown',
      latitude: 0,
      longitude: 0,
      vpnOrProxy: null,
      source: 'ipify.org',
      ipv4,
      ipv6,
    };
  }

  return null;
}

// Get browser fingerprint using FingerprintJS (lazy-loaded to keep the critical bundle lean)
export async function getBrowserFingerprint(): Promise<string> {
  try {
    const { default: FingerprintJS } = await import('@fingerprintjs/fingerprintjs');
    const fp = await FingerprintJS.load();
    const result = await fp.get();
    return result.visitorId;
  } catch {
    return 'Unable to generate';
  }
}

// Generate canvas fingerprint
export function getCanvasFingerprint(): string {
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'Not available';

    canvas.width = 200;
    canvas.height = 50;

    // Draw various elements to create unique fingerprint
    ctx.textBaseline = 'top';
    ctx.font = '14px Arial';
    ctx.fillStyle = '#f60';
    ctx.fillRect(125, 1, 62, 20);
    ctx.fillStyle = '#069';
    ctx.fillText('WhatDoTheyKnow', 2, 15);
    ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
    ctx.fillText('Canvas FP', 4, 35);

    // Get data URL and hash it
    const dataUrl = canvas.toDataURL();
    return hashString(dataUrl);
  } catch {
    return 'Not available';
  }
}

// FNV-1a in two passes (forward + reverse) for a 16-hex-char digest.
// Not cryptographic — just a stable, readable identifier.
export function hashString(str: string): string {
  const fnv = (s: string): string => {
    let hash = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      hash ^= s.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  };
  return fnv(str) + fnv(str.split('').reverse().join(''));
}

// Get WebGL info
export function getWebGLInfo(): WebGLInfo {
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;

    if (!gl) {
      return { vendor: 'Not available', renderer: 'Not available', available: false, unmasked: false };
    }

    try {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');

      if (debugInfo) {
        return {
          vendor: gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) || 'Unknown',
          renderer: gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || 'Unknown',
          available: true,
          unmasked: true,
        };
      }

      return {
        vendor: gl.getParameter(gl.VENDOR) || 'Unknown',
        renderer: gl.getParameter(gl.RENDERER) || 'Unknown',
        available: true,
        unmasked: false,
      };
    } finally {
      // Release the temporary WebGL context immediately so repeated Refresh
      // clicks never hit the browser's per-tab WebGL context limit (8-16).
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    return { vendor: 'Not available', renderer: 'Not available', available: false, unmasked: false };
  }
}

// RFC 1918 / link-local / loopback IPv4 and private/link-local/loopback/documentation IPv6
export function isPrivateIP(ip: string): boolean {
  const host = normalizeIP(ip);
  const mapped = unwrapIPv4Mapped(host);
  const target = mapped ?? host;

  if (target.includes(':')) {
    const g = expandIPv6(target);
    if (!g) return false;
    const first = parseInt(g[0], 16);
    const allFirstSevenZero = g.slice(0, 7).every(x => x === '0');
    return (
      (allFirstSevenZero && (g[7] === '0' || g[7] === '1')) || // :: or ::1
      (first & 0xffc0) === 0xfe80 || // fe80::/10 link-local
      (first & 0xfe00) === 0xfc00 || // fc00::/7 unique local
      (g[0] === '100' && g[1] === '0' && g[2] === '0' && g[3] === '0') || // 100::/64 discard
      (g[0] === '2001' && g[1] === 'db8') // 2001:db8::/32 documentation
    );
  }
  if (!isValidIPv4(target)) return false;
  const [a, b] = target.split('.').map(Number);
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    a === 0
  );
}

// Carrier-grade NAT (RFC 6598): 100.64.0.0/10. Shared by many subscribers
// behind an ISP; not a globally routable address, so not a public IP leak.
export function isCgnatIP(ip: string): boolean {
  const host = normalizeIP(ip);
  const target = unwrapIPv4Mapped(host) ?? host;
  if (!isValidIPv4(target)) return false;
  const [a, b] = target.split('.').map(Number);
  return a === 100 && b >= 64 && b <= 127;
}

function iceAddresses(candidate: RTCIceCandidate): string[] {
  const ext = candidate as RTCIceCandidate & { address?: string | null; relatedAddress?: string | null };
  const found: string[] = [];
  const parts = candidate.candidate ? candidate.candidate.trim().split(/\s+/) : [];
  const primary = ext.address || (parts.length >= 5 ? parts[4] : null);
  if (primary) found.push(normalizeIP(primary));

  let related = ext.relatedAddress ?? null;
  if (!related) {
    const raddrIdx = parts.indexOf('raddr');
    if (raddrIdx !== -1 && parts[raddrIdx + 1]) {
      related = parts[raddrIdx + 1];
    }
  }
  if (related) found.push(normalizeIP(related));

  return found.filter(addr => addr && addr !== '0.0.0.0' && addr !== '::');
}

// Detect WebRTC leaks
export async function getWebRTCInfo(signal?: AbortSignal): Promise<WebRTCInfo> {
  const result: WebRTCInfo = {
    localIPs: [],
    publicIPs: [],
    cgnatIPs: [],
    mdnsCandidates: [],
    leaking: false,
  };

  if (!window.RTCPeerConnection || signal?.aborted) {
    return result;
  }

  try {
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });

    const localIPs = new Set<string>();
    const publicIPs = new Set<string>();
    const cgnatIPs = new Set<string>();
    const mdns = new Set<string>();

    pc.createDataChannel('');

    const offer = await pc.createOffer();
    if (signal?.aborted) {
      pc.close();
      return result;
    }
    await pc.setLocalDescription(offer);
    if (signal?.aborted) {
      pc.close();
      return result;
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        signal?.removeEventListener('abort', finish);
        clearTimeout(timeout);
        pc.onicecandidate = null;
        pc.onicegatheringstatechange = null;
        pc.close();
        result.localIPs = Array.from(localIPs);
        result.publicIPs = Array.from(publicIPs);
        result.cgnatIPs = Array.from(cgnatIPs);
        result.mdnsCandidates = Array.from(mdns);
        result.leaking = publicIPs.size > 0;
        resolve(result);
      };

      const timeout = setTimeout(finish, 3000);
      signal?.addEventListener('abort', finish, { once: true });
      if (signal?.aborted) {
        finish();
        return;
      }

      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          finish();
        }
      };

      pc.onicecandidate = (event) => {
        // Browsers signal end-of-candidates with either a null candidate OR an
        // RTCIceCandidate whose candidate SDP string is empty.
        if (!event.candidate || !event.candidate.candidate) {
          finish();
          return;
        }

        for (const ip of iceAddresses(event.candidate)) {
          if (/\.local$/i.test(ip)) {
            mdns.add(ip);
          } else if (isPrivateIP(ip)) {
            localIPs.add(ip);
          } else if (isCgnatIP(ip)) {
            cgnatIPs.add(ip);
          } else if (isValidIP(ip)) {
            publicIPs.add(ip);
          }
        }
      };
    });
  } catch {
    return result;
  }
}

// Detect installed fonts (basic detection).
// Helvetica / Helvetica Neue are omitted: Windows commonly aliases them to Arial,
// which would report Helvetica as installed when it is not.
export function detectFonts(): string[] {
  const baseFonts = ['monospace', 'sans-serif', 'serif'];
  const testFonts = [
    'Arial', 'Arial Black', 'Comic Sans MS', 'Courier New', 'Georgia',
    'Impact', 'Lucida Console', 'Lucida Sans Unicode', 'Palatino Linotype',
    'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'MS Gothic',
    'MS PGothic', 'MS UI Gothic', 'Meiryo', 'Yu Gothic', 'Segoe UI',
    'Roboto', 'Open Sans', 'Monaco',
    'Consolas', 'Menlo', 'Ubuntu', 'Cantarell', 'Fira Sans',
  ];

  const detected: string[] = [];
  const testString = 'mmmmmmmmmmlli';
  const testSize = '72px';

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return detected;

  const getWidth = (font: string): number => {
    ctx.font = `${testSize} ${font}`;
    return ctx.measureText(testString).width;
  };

  const baseWidths = baseFonts.map(getWidth);

  for (const font of testFonts) {
    let isDetected = false;
    for (let i = 0; i < baseFonts.length; i++) {
      const width = getWidth(`'${font}', ${baseFonts[i]}`);
      if (width !== baseWidths[i]) {
        isDetected = true;
        break;
      }
    }
    if (isDetected) {
      detected.push(font);
    }
  }

  return detected;
}

// Detect ad blocker
export async function detectAdBlocker(signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return false;
  const bait = document.createElement('div');
  bait.className = 'adsbox ad-banner ad-placeholder pub_300x250 pub_300x250m pub_728x90 text-ad textAd text_ad text_ads text-ads text-ad-links';
  bait.style.cssText = 'position: absolute; top: -10px; left: -10px; width: 1px; height: 1px;';

  try {
    document.body.appendChild(bait);
    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      }, 100);
      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener('abort', onAbort, { once: true });
    });

    const baitBlocked =
      bait.offsetHeight === 0 ||
      bait.offsetParent === null ||
      getComputedStyle(bait).display === 'none';

    // Bait already caught it — skip the extra request to Google.
    if (baitBlocked) return true;

    try {
      await fetchWithTimeout(
        'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js',
        { method: 'HEAD', mode: 'no-cors' },
        ADBLOCK_TIMEOUT_MS,
        signal,
      );
    } catch {
      if (signal?.aborted) return false;
      return true;
    }

    return false;
  } catch {
    return false;
  } finally {
    bait.remove();
  }
}

// Check cookie status.
// Note: third-party cookies genuinely cannot be tested from a single
// first-party page — that requires an embedded cross-site iframe. We report
// a first-party write test and are explicit about that limitation.
export function getCookieStatus(): { enabled: boolean; firstPartyWrite: string; thirdParty: string } {
  const enabled = navigator.cookieEnabled;
  let firstPartyWrite = 'Unknown';

  try {
    document.cookie = 'testcookie=1; SameSite=Lax; path=/';
    if (document.cookie.indexOf('testcookie') !== -1) {
      document.cookie = 'testcookie=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/';
      firstPartyWrite = 'Allowed';
    } else {
      firstPartyWrite = 'Blocked';
    }
  } catch {
    firstPartyWrite = 'Unable to test';
  }

  return { enabled, firstPartyWrite, thirdParty: 'Not testable from this page' };
}

// Get screen info
export function getScreenInfo() {
  return {
    width: window.screen.width,
    height: window.screen.height,
    availWidth: window.screen.availWidth,
    availHeight: window.screen.availHeight,
    colorDepth: window.screen.colorDepth,
    pixelRatio: window.devicePixelRatio,
  };
}
export type ScreenInfo = ReturnType<typeof getScreenInfo>;

// Get timezone and language
export function getLocaleInfo() {
  const offsetMin = -new Date().getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return {
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    utcOffset: `UTC${sign}${hh}:${mm}`,
    language: navigator.language,
    languages: navigator.languages ? [...navigator.languages] : [navigator.language],
    platform: navigator.platform,
  };
}
export type LocaleInfo = ReturnType<typeof getLocaleInfo>;

// Get user agent
export function getUserAgent(): string {
  return navigator.userAgent;
}

// Parse user agent for display
export function parseUserAgent(ua: string, maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0) {
  let browser = 'Unknown';
  let os = 'Unknown';

  // Detect browser — order matters: Opera/Edge/Samsung UAs all contain "Chrome/"
  if (ua.includes('Firefox/') && !ua.includes('Seamonkey')) browser = 'Firefox';
  else if (ua.includes('Edg/') || ua.includes('EdgA/') || ua.includes('EdgiOS/')) browser = 'Microsoft Edge';
  else if (ua.includes('OPR/') || ua.includes('Opera')) browser = 'Opera';
  else if (ua.includes('SamsungBrowser/')) browser = 'Samsung Internet';
  else if (ua.includes('Chrome/') || ua.includes('CriOS/')) browser = 'Chrome (or Chromium-based)';
  else if (ua.includes('Safari/')) browser = 'Safari';

  // Detect OS — mobile checks first ("Android" UAs also contain "Linux")
  if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad') || ua.includes('iPod')) os = 'iOS';
  else if (ua.includes('Windows NT 10')) os = 'Windows 10/11 (the UA cannot distinguish them)';
  else if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Mac OS X')) os = maxTouchPoints > 1 ? 'iPadOS (reports as macOS)' : 'macOS';
  else if (ua.includes('CrOS')) os = 'ChromeOS';
  else if (ua.includes('Linux')) os = 'Linux';

  return { browser, os };
}

// Network / connection (Network Information API)
export interface ConnectionInfo {
  effectiveType: string | null;
  downlink: number | null;
  rtt: number | null;
  saveData: boolean | null;
}

export function getConnectionInfo(): ConnectionInfo | null {
  const nav = navigator as Navigator & { connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean } };
  if (!nav.connection) return null;
  const c = nav.connection;
  return {
    effectiveType: c.effectiveType ?? null,
    downlink: c.downlink ?? null,
    rtt: c.rtt ?? null,
    saveData: c.saveData ?? null,
  };
}

// Hardware (fingerprint signals)
export function getHardwareInfo() {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    hardwareConcurrency: navigator.hardwareConcurrency ?? null,
    deviceMemory: nav.deviceMemory ?? null,
  };
}
export type HardwareInfo = ReturnType<typeof getHardwareInfo>;

// Referrer (where you came from)
export function getReferrer(): string {
  const r = document.referrer;
  return r || '(none or blocked)';
}

// Do Not Track (largely obsolete — Firefox removed it; most sites ignore it)
export function getDoNotTrack(): string {
  const nav = navigator as Navigator & { msDoNotTrack?: string };
  const dnt = navigator.doNotTrack ?? nav.msDoNotTrack ?? (window as Window & { doNotTrack?: string }).doNotTrack;
  if (dnt === '1' || dnt === 'yes') return 'Yes';
  if (dnt === '0' || dnt === 'no') return 'No';
  return 'Not set';
}

// Global Privacy Control — the successor signal to DNT, legally enforceable
// under some laws (e.g. California CCPA/CPRA, Colorado CPA).
export function getGlobalPrivacyControl(): string {
  const gpc = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl;
  if (gpc === true) return 'Enabled';
  if (gpc === false) return 'Disabled';
  return 'Not supported';
}

// Storage estimate (quota / usage for tracking storage)
export async function getStorageEstimate(): Promise<{ quota: number; usage: number; usagePercent: string } | null> {
  try {
    if (!navigator.storage?.estimate) return null;
    const est = await navigator.storage.estimate();
    const quota = Number(est.quota ?? 0);
    const usage = Number(est.usage ?? 0);
    const usagePercent = quota > 0 ? ((usage / quota) * 100).toFixed(1) + '%' : '—';
    return { quota, usage, usagePercent };
  } catch {
    return null;
  }
}

// Audio fingerprint: render a fixed oscillator through a compressor in an
// OfflineAudioContext and hash the output samples. Like canvas, tiny
// hardware/driver differences in float math make the result identifying.
export async function getAudioFingerprint(): Promise<string> {
  try {
    const OfflineCtx = window.OfflineAudioContext ||
      (window as Window & { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
    if (!OfflineCtx) return 'Not available';

    const ctx = new OfflineCtx(1, 44100, 44100);
    const oscillator = ctx.createOscillator();
    oscillator.type = 'triangle';
    oscillator.frequency.value = 10000;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -50;
    compressor.knee.value = 40;
    compressor.ratio.value = 12;
    compressor.attack.value = 0;
    compressor.release.value = 0.25;

    oscillator.connect(compressor);
    compressor.connect(ctx.destination);
    oscillator.start(0);

    const buffer = await ctx.startRendering();
    const samples = buffer.getChannelData(0);
    // Sum a slice of samples — the standard audio-fingerprint reduction
    let sum = 0;
    for (let i = 4500; i < 5000; i++) sum += Math.abs(samples[i]);
    return sum.toString();
  } catch {
    return 'Not available';
  }
}

// Media device counts — enumerable WITHOUT any permission prompt
// (labels stay hidden until permission is granted, but counts leak)
export async function getMediaDeviceCounts(): Promise<{ audioinput: number; audiooutput: number; videoinput: number; labelsVisible: boolean } | null> {
  try {
    if (!navigator.mediaDevices?.enumerateDevices) return null;
    const devices = await navigator.mediaDevices.enumerateDevices();
    const counts = { audioinput: 0, audiooutput: 0, videoinput: 0 };
    let labelsVisible = false;
    for (const d of devices) {
      if (d.kind in counts) counts[d.kind as keyof typeof counts]++;
      if (d.label) labelsVisible = true;
    }
    return { ...counts, labelsVisible };
  } catch {
    return null;
  }
}

export function getWebdriver(): boolean {
  return navigator.webdriver === true;
}

export function getPdfViewerEnabled(): boolean | null {
  return typeof navigator.pdfViewerEnabled === 'boolean' ? navigator.pdfViewerEnabled : null;
}

export async function getSpeechVoices(): Promise<{ count: number; names: string[] } | null> {
  if (!('speechSynthesis' in window)) return null;
  const read = () => window.speechSynthesis.getVoices().map(v => v.name).filter(Boolean);
  let names = read();
  if (names.length === 0) {
    names = await new Promise<string[]>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.speechSynthesis.removeEventListener('voiceschanged', finish);
        resolve(read());
      };
      window.speechSynthesis.addEventListener('voiceschanged', finish);
      setTimeout(finish, 200);
    });
  }
  return { count: names.length, names: names.slice(0, 8) };
}

// Permission states — what you've already granted, silently re-usable by sites
export interface PermissionState_ {
  name: string;
  state: string;
}

export async function getPermissionStates(): Promise<PermissionState_[]> {
  if (!navigator.permissions?.query) return [];
  const names = ['geolocation', 'notifications', 'camera', 'microphone', 'clipboard-read', 'midi'];
  const results: PermissionState_[] = [];
  for (const name of names) {
    try {
      const status = await navigator.permissions.query({ name: name as PermissionName });
      results.push({ name, state: status.state });
    } catch {
      // Permission name not supported in this browser — skip rather than guess
    }
  }
  return results;
}

// Client hints via User-Agent Client Hints API (Chromium).
// High-entropy values (exact OS version, architecture, device model) are
// available to any script that asks — no permission needed.
export interface ClientHintsInfo {
  supported: boolean;
  brands: string[];
  mobile: boolean | null;
  platform: string | null;
  platformVersion: string | null;
  architecture: string | null;
  model: string | null;
  fullVersion: string | null;
}

export async function getClientHints(): Promise<ClientHintsInfo> {
  const uad = (navigator as Navigator & {
    userAgentData?: {
      brands: { brand: string; version: string }[];
      mobile: boolean;
      platform: string;
      getHighEntropyValues(hints: string[]): Promise<Record<string, unknown>>;
    };
  }).userAgentData;

  if (!uad) {
    return { supported: false, brands: [], mobile: null, platform: null, platformVersion: null, architecture: null, model: null, fullVersion: null };
  }

  const isGreaseBrand = (brand: string) => /not[\s_-]?a[\s_-]?brand/i.test(brand) || brand.includes('Not');

  const result: ClientHintsInfo = {
    supported: true,
    brands: uad.brands.filter(b => !isGreaseBrand(b.brand)).map(b => `${b.brand} ${b.version}`),
    mobile: uad.mobile,
    platform: uad.platform,
    platformVersion: null,
    architecture: null,
    model: null,
    fullVersion: null,
  };

  try {
    const high = await uad.getHighEntropyValues(['platformVersion', 'architecture', 'model', 'fullVersionList', 'uaFullVersion']);
    const pv = typeof high.platformVersion === 'string' ? high.platformVersion.trim() : '';
    // Chromium on Linux returns '0.0.0' because kernel versions aren't exposed via UA-CH
    result.platformVersion = pv && pv !== '0.0.0' ? pv : null;
    result.architecture = (high.architecture as string) || null;
    result.model = (high.model as string) || null;

    const fullList = Array.isArray(high.fullVersionList)
      ? (high.fullVersionList as { brand?: string; version?: string }[])
          .filter(b => b.brand && !isGreaseBrand(b.brand) && b.version)
          .map(b => `${b.brand} ${b.version}`)
      : [];
    result.fullVersion = fullList.length > 0 ? fullList.join(', ') : ((high.uaFullVersion as string) || null);
  } catch {
    // high-entropy values denied — low-entropy data above is still valid
  }
  return result;
}

// System preferences readable via CSS media queries — each is a fingerprint bit
export function getSystemPreferences() {
  const mq = (q: string) => window.matchMedia(q).matches;
  return {
    colorScheme: mq('(prefers-color-scheme: dark)') ? 'Dark' : 'Light',
    reducedMotion: mq('(prefers-reduced-motion: reduce)'),
    highContrast: mq('(prefers-contrast: more)'),
    invertedColors: mq('(inverted-colors: inverted)'),
    forcedColors: mq('(forced-colors: active)'),
    colorGamut: mq('(color-gamut: p3)') ? 'P3' : mq('(color-gamut: srgb)') ? 'sRGB' : 'Not reported',
    touchSupport: navigator.maxTouchPoints > 0,
    maxTouchPoints: navigator.maxTouchPoints,
    pointerType: mq('(pointer: coarse)') ? 'Touch' : mq('(pointer: fine)') ? 'Mouse or trackpad' : 'None detected',
  };
}
export type SystemPreferences = ReturnType<typeof getSystemPreferences>;

// Battery Status API (Chromium only; removed from Firefox/Safari for privacy)
export async function getBatteryInfo(): Promise<{ level: number; charging: boolean } | null> {
  try {
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> };
    if (!nav.getBattery) return null;
    const battery = await nav.getBattery();
    return { level: Math.round(battery.level * 100), charging: battery.charging };
  } catch {
    return null;
  }
}

// Fingerprint persistence demo. Saved in the user's own localStorage along
// with theme preference. It demonstrates that a nickname can survive cookies.
const FP_HISTORY_KEY = 'wdtk-fingerprint-history';

export interface FingerprintHistory {
  previousId: string | null;
  previousDate: string | null;
  matches: boolean | null; // null on first visit or when not saved
  saved?: boolean;
}

// Compare-and-record only once per page load — otherwise StrictMode's double
// effect (or the Refresh button) would record the current visit and then
// immediately "match" it, telling first-time visitors they were seen before.
let fpHistoryThisLoad: FingerprintHistory | null = null;

export function checkFingerprintHistory(currentId: string): FingerprintHistory {
  if (!currentId || currentId === 'Unable to generate') {
    return { previousId: null, previousDate: null, matches: null, saved: false };
  }
  if (fpHistoryThisLoad) return fpHistoryThisLoad;
  try {
    const raw = localStorage.getItem(FP_HISTORY_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    const prev =
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as { id?: unknown }).id === 'string' &&
      (parsed as { id: string }).id !== '' &&
      (parsed as { id: string }).id !== 'Unable to generate' &&
      typeof (parsed as { date?: unknown }).date === 'string' &&
      !Number.isNaN(Date.parse((parsed as { date: string }).date))
        ? (parsed as { id: string; date: string })
        : null;
    localStorage.setItem(FP_HISTORY_KEY, JSON.stringify({ id: currentId, date: new Date().toISOString() }));
    fpHistoryThisLoad = prev
      ? { previousId: prev.id, previousDate: prev.date, matches: prev.id === currentId, saved: true }
      : { previousId: null, previousDate: null, matches: null, saved: true };
    return fpHistoryThisLoad;
  } catch {
    return { previousId: null, previousDate: null, matches: null, saved: false };
  }
}

export function clearFingerprintHistory(): void {
  try {
    localStorage.removeItem(FP_HISTORY_KEY);
  } catch {
    // storage unavailable — nothing to clear
  }
  // Reset session memo so a subsequent Refresh re-records cleanly as a fresh visit.
  fpHistoryThisLoad = null;
}

// Speed test types
export interface SpeedTestResult {
  server: string;
  location: string;
  latency: number | null;
  status: 'pending' | 'testing' | 'done' | 'error';
}

export interface PrivacyData {
  ipInfo: IPInfo | null;
  fingerprint: string;
  canvasFingerprint: string;
  webgl: WebGLInfo;
  webrtc: WebRTCInfo;
  fonts: string[];
  adBlocker: boolean;
  cookies: { enabled: boolean; firstPartyWrite: string; thirdParty: string };
  screen: ScreenInfo;
  locale: LocaleInfo;
  userAgent: string;
  parsedUA: { browser: string; os: string };
  speedTests: SpeedTestResult[];
  connection: ConnectionInfo | null;
  hardware: HardwareInfo;
  referrer: string;
  doNotTrack: string;
  gpc: string;
  storageEstimate: { quota: number; usage: number; usagePercent: string } | null;
  audioFingerprint: string;
  mediaDevices: { audioinput: number; audiooutput: number; videoinput: number; labelsVisible: boolean } | null;
  permissions: PermissionState_[];
  clientHints: ClientHintsInfo;
  preferences: SystemPreferences;
  battery: { level: number; charging: boolean } | null;
  fpHistory: FingerprintHistory;
  webdriver: boolean;
  pdfViewerEnabled: boolean | null;
  speechVoices: { count: number; names: string[] } | null;
}

export interface ExposureSignal {
  label: string;
  exposed: boolean;
  detail: string;
}

// Honest heuristic, not entropy math: counts which tracking surfaces this
// browser exposes. Real uniqueness measurement needs a population database
// (like EFF's Cover Your Tracks); we say so in the UI.
export function computeExposure(data: PrivacyData): {
  signals: ExposureSignal[];
  exposedCount: number;
  level: 'low' | 'medium' | 'high';
} {
  const gpuHardwareVisible = data.webgl.unmasked && !isSoftwareRenderer(data.webgl.renderer);
  const webrtcState = classifyWebRTC(data.webrtc, data.ipInfo);

  const signals: ExposureSignal[] = [
    {
      label: 'Location from your IP',
      exposed: !!data.ipInfo,
      detail: !data.ipInfo
        ? 'Lookup blocked'
        : data.ipInfo.source === 'ipify.org'
          ? 'IP visible (city lookup blocked)'
          : `${data.ipInfo.city}, ${data.ipInfo.country}`,
    },
    {
      label: 'Reusable device nickname',
      exposed: data.fingerprint !== 'Unable to generate',
      detail: data.fpHistory.matches === true ? 'Matched your previous visit' : 'Generated this visit',
    },
    {
      label: 'Hidden drawing test works',
      exposed: data.canvasFingerprint !== 'Not available',
      detail: data.canvasFingerprint !== 'Not available' ? 'Sites can read a drawing ID' : 'Blocked or unavailable',
    },
    {
      label: 'Silent sound test works',
      exposed: data.audioFingerprint !== 'Not available',
      detail: data.audioFingerprint !== 'Not available' ? 'Sites can read a sound ID' : 'Blocked or unavailable',
    },
    {
      label: 'Graphics card name visible',
      exposed: gpuHardwareVisible,
      detail: gpuHardwareVisible
        ? 'Chip name is readable'
        : data.webgl.unmasked
          ? 'Software renderer only'
          : data.webgl.available
            ? 'Generic name only'
            : 'Graphics info unavailable',
    },
    {
      label: 'Real IP leaks through calls',
      exposed: webrtcState === 'vpn-leak',
      detail:
        webrtcState === 'vpn-leak'
          ? 'Different public IP leaked'
          : webrtcState === 'public-same'
            ? 'Same IP as page (STUN active)'
            : webrtcState === 'public-unverified'
              ? 'STUN active (HTTP IP blocked)'
              : 'No public address leaked',
    },
    {
      label: 'Fonts can be listed',
      exposed: data.fonts.length > 5,
      detail: `${data.fonts.length} fonts detected`,
    },
    {
      label: 'Memory size is readable',
      exposed: data.hardware.deviceMemory != null,
      detail: data.hardware.deviceMemory != null ? 'CPU cores + RAM readable' : 'RAM hidden (cores still visible)',
    },
    {
      label: 'Chrome shared extra details',
      exposed: data.clientHints.platformVersion != null,
      detail: data.clientHints.platformVersion != null ? 'Exact OS version readable' : 'Not available',
    },
    {
      label: 'No “don’t sell my data” signal',
      exposed: data.gpc !== 'Enabled',
      detail: data.gpc === 'Enabled' ? 'Don’t-sell signal on' : 'Don’t-sell signal off or unsupported',
    },
  ];
  const exposedCount = signals.filter(s => s.exposed).length;
  const level = exposedCount <= 3 ? 'low' : exposedCount <= 6 ? 'medium' : 'high';
  return { signals, exposedCount, level };
}

// Test latency to a server. cache: 'no-store' bypasses the local browser cache
// without appending random query strings that would bust remote CDN edge caches.
async function testLatency(url: string, signal?: AbortSignal): Promise<number | null> {
  try {
    const start = performance.now();
    await fetchWithTimeout(
      url,
      {
        method: 'HEAD',
        mode: 'no-cors',
        cache: 'no-store',
      },
      LATENCY_TIMEOUT_MS,
      signal,
    );
    const end = performance.now();
    return Math.round(end - start);
  } catch {
    return null;
  }
}

// Run speed tests to multiple servers
export async function runSpeedTests(
  onUpdate: (results: SpeedTestResult[]) => void,
  signal?: AbortSignal,
): Promise<SpeedTestResult[]> {
  const servers = [
    { url: 'https://www.google.com/favicon.ico', server: 'Google', location: 'Global CDN' },
    { url: 'https://www.cloudflare.com/favicon.ico', server: 'Cloudflare', location: 'Global CDN' },
    { url: 'https://aws.amazon.com/favicon.ico', server: 'Amazon AWS', location: 'Global' },
    { url: 'https://azure.microsoft.com/favicon.ico', server: 'Microsoft Azure', location: 'Global' },
    { url: 'https://github.com/favicon.ico', server: 'GitHub', location: 'Global CDN' },
  ];

  const results: SpeedTestResult[] = servers.map(s => ({
    server: s.server,
    location: s.location,
    latency: null,
    status: 'pending' as const,
  }));

  if (signal?.aborted) return results;
  onUpdate([...results]);

  // Test each server sequentially for more accurate results
  for (let i = 0; i < servers.length; i++) {
    if (signal?.aborted) return results;
    results[i].status = 'testing';
    onUpdate([...results]);

    // Warm-up request so DNS resolution and TLS handshake don't inflate
    // the first measurement, then run 3 tests and take the median.
    await testLatency(servers[i].url, signal);
    if (signal?.aborted) return results;

    const latencies: number[] = [];
    for (let j = 0; j < 3; j++) {
      if (signal?.aborted) return results;
      const latency = await testLatency(servers[i].url, signal);
      if (latency !== null) {
        latencies.push(latency);
      }
    }

    if (latencies.length > 0) {
      latencies.sort((a, b) => a - b);
      results[i].latency = latencies[Math.floor(latencies.length / 2)];
      results[i].status = 'done';
    } else {
      results[i].status = 'error';
    }

    onUpdate([...results]);
  }

  return results;
}
