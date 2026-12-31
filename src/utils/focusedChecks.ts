import {
  checkFingerprintHistory,
  classifyWebRTC,
  detectAdBlocker,
  detectFonts,
  getAudioFingerprint,
  getBrowserFingerprint,
  getCanvasFingerprint,
  getClientHints,
  getCookieStatus,
  getDoNotTrack,
  getGlobalPrivacyControl,
  getHardwareInfo,
  getIPInfo,
  getLocaleInfo,
  getMediaDeviceCounts,
  getReferrer,
  getScreenInfo,
  getUserAgent,
  getWebGLInfo,
  getWebRTCInfo,
  parseUserAgent,
  type FingerprintHistory,
  type IPInfo,
  type WebRTCInfo,
} from './privacy';
import type { LiveSlug } from '../seo/pages';

export interface ResultRow {
  label: string;
  value: string;
}

export interface FocusedResult {
  summary: string;
  rows: ResultRow[];
  notes: string[];
  fingerprintHistory?: FingerprintHistory;
}

const CHECKING = 'Checking…';

export function placeholderRows(slug: LiveSlug): ResultRow[] {
  return rowLabels(slug).map((label) => ({ label, value: CHECKING }));
}

function rowLabels(slug: LiveSlug): string[] {
  switch (slug) {
    case 'browser':
      return [
        'Browser',
        'Operating system',
        'User agent',
        'Chrome extra details',
        'Screen',
        'Timezone',
        'Languages',
        'Fonts detected',
        'Logical processors',
        'Memory',
        'Cookies enabled',
        'Do Not Track',
        'Global Privacy Control',
      ];
    case 'fingerprint':
      return [
        'Device nickname',
        'Same as last visit?',
        'Hidden drawing test',
        'Silent sound test',
        'Graphics card',
        'Fonts detected',
        'Screen',
        'Timezone and language',
        'Hardware',
      ];
    case 'ip':
      return [
        'Public IP',
        'IPv4',
        'IPv6',
        'City',
        'Region',
        'Country',
        'Internet provider',
        'Lookup source',
      ];
    case 'tracking':
      return [
        'Cookies enabled',
        'This site can set cookies',
        'Other sites’ cookies',
        'Ad blocker',
        'Do Not Track',
        'Global Privacy Control',
        'How you arrived',
      ];
    case 'google':
      return [
        'Browser',
        'Operating system',
        'Screen',
        'Timezone',
        'Languages',
        'Chrome extra details',
        'Cookies enabled',
        'Account data on this page',
      ];
    case 'webrtc':
      return [
        'HTTP IP this page sees',
        'WebRTC result',
        'Public IPs from WebRTC',
        'Home-network addresses',
        'Shared-provider addresses',
        'Hidden .local names',
      ];
    case 'vpn':
      return [
        'Public IP',
        'IPv4',
        'IPv6',
        'City and country',
        'Internet provider',
        'VPN/proxy reported',
        'Browser timezone',
        'IP timezone',
        'Timezone clue',
        'WebRTC comparison',
      ];
  }
}

function dash(value: string | null | undefined): string {
  return value && value.trim() ? value : 'Not available';
}

function ipOrBlocked(info: IPInfo | null): string {
  return info?.ip ?? 'Couldn’t look up (blocked or timed out)';
}

export async function runFocusedCheck(
  slug: LiveSlug,
  signal: AbortSignal,
  onPartial?: (result: FocusedResult) => void,
): Promise<FocusedResult> {
  switch (slug) {
    case 'browser':
      return collectBrowser();
    case 'fingerprint':
      return collectFingerprint();
    case 'ip':
      return collectIp(signal, onPartial);
    case 'tracking':
      return collectTracking(signal);
    case 'google':
      return collectGoogleVisit();
    case 'webrtc':
      return collectWebrtc(signal, onPartial);
    case 'vpn':
      return collectVpn(signal, onPartial);
  }
}

async function collectBrowser(): Promise<FocusedResult> {
  const ua = getUserAgent();
  const parsed = parseUserAgent(ua);
  const [clientHints, media] = await Promise.all([getClientHints(), getMediaDeviceCounts()]);
  const screen = getScreenInfo();
  const locale = getLocaleInfo();
  const fonts = detectFonts();
  const hardware = getHardwareInfo();
  const cookies = getCookieStatus();
  const hints = clientHints.supported
    ? [clientHints.brands.join(' / '), clientHints.platform, clientHints.platformVersion, clientHints.architecture]
        .filter(Boolean)
        .join(' | ')
    : 'Not supported';

  return {
    summary: `${parsed.browser} on ${parsed.os}. ${fonts.length} of the font families we check were detected.`,
    rows: [
      { label: 'Browser', value: parsed.browser },
      { label: 'Operating system', value: parsed.os },
      { label: 'User agent', value: ua },
      { label: 'Chrome extra details', value: hints },
      { label: 'Screen', value: `${screen.width}×${screen.height}, ${screen.colorDepth}-bit, ${screen.pixelRatio}x` },
      { label: 'Timezone', value: `${locale.timezone} (${locale.utcOffset})` },
      { label: 'Languages', value: locale.languages.join(', ') },
      { label: 'Fonts detected', value: `${fonts.length}: ${fonts.slice(0, 8).join(', ') || 'none'}` },
      { label: 'Logical processors', value: hardware.hardwareConcurrency != null ? String(hardware.hardwareConcurrency) : 'Not reported' },
      { label: 'Memory', value: hardware.deviceMemory != null ? `~${hardware.deviceMemory} GB` : 'Not reported' },
      { label: 'Cookies enabled', value: cookies.enabled ? 'Yes' : 'No' },
      { label: 'Do Not Track', value: getDoNotTrack() },
      { label: 'Global Privacy Control', value: getGlobalPrivacyControl() },
    ],
    notes: [
      media
        ? `This browser listed ${media.videoinput} camera(s), ${media.audioinput} mic(s), and ${media.audiooutput} speaker(s) without a permission prompt. Names stay hidden until you allow access.`
        : 'Camera and microphone counts were not available.',
      'This page did not ask for location, camera, or microphone permission.',
    ],
  };
}

async function collectFingerprint(): Promise<FocusedResult> {
  const [fingerprint, audio] = await Promise.all([getBrowserFingerprint(), getAudioFingerprint()]);
  const canvas = getCanvasFingerprint();
  const webgl = getWebGLInfo();
  const fonts = detectFonts();
  const screen = getScreenInfo();
  const locale = getLocaleInfo();
  const hardware = getHardwareInfo();
  const history = checkFingerprintHistory(fingerprint);
  const gpu = webgl.available
    ? `${webgl.vendor} / ${webgl.renderer}${webgl.unmasked ? '' : ' (generic name)'}`
    : 'Not available';
  const sameVisit =
    history.matches === null
      ? history.saved === false
        ? 'No saved nickname in this browser'
        : 'First recorded visit'
      : history.matches
        ? 'Yes: recognizable without cookies'
        : 'No, it changed';

  return {
    summary:
      fingerprint === 'Unable to generate'
        ? 'This browser did not produce a nickname.'
        : 'This browser produced a reusable nickname from local signals.',
    rows: [
      { label: 'Device nickname', value: fingerprint },
      { label: 'Same as last visit?', value: sameVisit },
      { label: 'Hidden drawing test', value: canvas },
      { label: 'Silent sound test', value: audio },
      { label: 'Graphics card', value: gpu },
      { label: 'Fonts detected', value: `${fonts.length} of the families we check` },
      { label: 'Screen', value: `${screen.width}×${screen.height}` },
      { label: 'Timezone and language', value: `${locale.timezone}, ${locale.languages.join(', ')}` },
      {
        label: 'Hardware',
        value:
          (hardware.hardwareConcurrency != null ? `${hardware.hardwareConcurrency} logical processors` : 'unknown processors') +
          (hardware.deviceMemory != null ? `, ~${hardware.deviceMemory} GB RAM` : ''),
      },
    ],
    notes: [
      'This is not a uniqueness score. EFF’s Cover Your Tracks compares a fingerprint with other visitors.',
      'A VPN does not change these browser values.',
    ],
    fingerprintHistory: history,
  };
}

function ipRows(info: IPInfo | null): ResultRow[] {
  return [
    { label: 'Public IP', value: ipOrBlocked(info) },
    { label: 'IPv4', value: info ? dash(info.ipv4) : 'Couldn’t look up' },
    { label: 'IPv6', value: info ? (info.ipv6 ?? 'None detected') : 'Couldn’t look up' },
    { label: 'City', value: info?.city ?? 'Couldn’t look up' },
    { label: 'Region', value: info?.region ?? 'Couldn’t look up' },
    { label: 'Country', value: info?.country ?? 'Couldn’t look up' },
    { label: 'Internet provider', value: info?.isp ?? 'Couldn’t look up' },
    { label: 'Lookup source', value: info?.source ?? 'None' },
  ];
}

async function collectIp(
  signal: AbortSignal,
  onPartial?: (result: FocusedResult) => void,
): Promise<FocusedResult> {
  const info = await getIPInfo(signal, (enriched) => {
    if (signal.aborted) return;
    onPartial?.(ipResult(enriched));
  });
  return ipResult(info);
}

function ipResult(info: IPInfo | null): FocusedResult {
  return {
    summary: info
      ? `Sites can see ${info.ip}${info.city && info.city !== 'Unknown' ? `, which maps to about ${info.city}, ${info.country}` : ''}.`
      : 'The IP lookup was blocked or timed out.',
    rows: ipRows(info),
    notes: [
      'The city is an estimate from a location database. It is not a street address.',
      'If a privacy tool blocked the lookup, that is expected.',
    ],
  };
}

async function collectTracking(signal: AbortSignal): Promise<FocusedResult> {
  const cookies = getCookieStatus();
  const adBlocker = await detectAdBlocker(signal);
  return {
    summary: adBlocker
      ? 'An ad blocker looks active in this browser. That can stop many tracker requests, but it is not a full tracking report.'
      : 'No ad blocker was spotted. Sites can still be limited by browser cookie settings and Global Privacy Control.',
    rows: [
      { label: 'Cookies enabled', value: cookies.enabled ? 'Yes' : 'No' },
      { label: 'This site can set cookies', value: cookies.firstPartyWrite },
      { label: 'Other sites’ cookies', value: cookies.thirdParty },
      { label: 'Ad blocker', value: adBlocker ? 'Looks like yes' : 'Looks like no' },
      { label: 'Do Not Track', value: getDoNotTrack() },
      { label: 'Global Privacy Control', value: getGlobalPrivacyControl() },
      { label: 'How you arrived', value: getReferrer() },
    ],
    notes: [
      'Third-party cookies are listed as not testable because this page does not embed another company’s site.',
      'Do Not Track is deprecated. Global Privacy Control is the current don’t-sell-or-share signal, and sites can still ignore it.',
    ],
  };
}

async function collectGoogleVisit(): Promise<FocusedResult> {
  const ua = getUserAgent();
  const parsed = parseUserAgent(ua);
  const clientHints = await getClientHints();
  const screen = getScreenInfo();
  const locale = getLocaleInfo();
  const cookies = getCookieStatus();
  const hints = clientHints.supported
    ? [clientHints.platform, clientHints.platformVersion, clientHints.architecture].filter(Boolean).join(' | ')
    : 'Not supported';

  return {
    summary: 'These are visit clues Google can read if you open a Google page in this browser. Account history is only on Google’s own signed-in pages.',
    rows: [
      { label: 'Browser', value: parsed.browser },
      { label: 'Operating system', value: parsed.os },
      { label: 'Screen', value: `${screen.width}×${screen.height}` },
      { label: 'Timezone', value: `${locale.timezone} (${locale.utcOffset})` },
      { label: 'Languages', value: locale.languages.join(', ') },
      { label: 'Chrome extra details', value: hints },
      { label: 'Cookies enabled', value: cookies.enabled ? 'Yes' : 'No' },
      { label: 'Account data on this page', value: 'Not available — this site cannot open your Google Account' },
    ],
    notes: [
      'Use My Activity, My Ad Center, ad settings, and Takeout on Google’s sites to review account data.',
    ],
  };
}

function webrtcSummary(webrtc: WebRTCInfo, ipInfo: IPInfo | null): string {
  const state = classifyWebRTC(webrtc, ipInfo);
  if (state === 'vpn-leak') return 'WebRTC showed a different public IP from the one this page sees over HTTP.';
  if (state === 'public-same') return 'WebRTC is active and showed the same public IP this page already sees.';
  if (state === 'public-unverified') return 'WebRTC showed a public IP, but the HTTP lookup was blocked, so the two could not be compared.';
  return 'No public IP was exposed through WebRTC in this run.';
}

function webrtcRows(webrtc: WebRTCInfo, ipInfo: IPInfo | null): ResultRow[] {
  return [
    { label: 'HTTP IP this page sees', value: ipOrBlocked(ipInfo) },
    { label: 'WebRTC result', value: webrtcSummary(webrtc, ipInfo) },
    { label: 'Public IPs from WebRTC', value: webrtc.publicIPs.join(', ') || 'None' },
    { label: 'Home-network addresses', value: webrtc.localIPs.join(', ') || 'None' },
    { label: 'Shared-provider addresses', value: webrtc.cgnatIPs.join(', ') || 'None' },
    { label: 'Hidden .local names', value: webrtc.mdnsCandidates.join(', ') || 'None' },
  ];
}

async function collectWebrtc(
  signal: AbortSignal,
  onPartial?: (result: FocusedResult) => void,
): Promise<FocusedResult> {
  const [ipInfo, webrtc] = await Promise.all([
    getIPInfo(signal, (enriched) => {
      if (signal.aborted) return;
      onPartial?.({
        summary: 'Waiting for the WebRTC comparison…',
        rows: webrtcRows({ localIPs: [], publicIPs: [], cgnatIPs: [], mdnsCandidates: [], leaking: false }, enriched).map((row) =>
          row.label === 'HTTP IP this page sees' ? row : { ...row, value: CHECKING },
        ),
        notes: [],
      });
    }),
    getWebRTCInfo(signal),
  ]);
  return {
    summary: webrtcSummary(webrtc, ipInfo),
    rows: webrtcRows(webrtc, ipInfo),
    notes: [
      'Home-network addresses, shared-provider addresses, and .local names are not a public-internet leak.',
      'Re-run this test while a VPN is connected if you want to check that VPN.',
    ],
  };
}

function vpnFlag(info: IPInfo | null): string {
  if (!info) return 'Couldn’t look up';
  if (info.vpnOrProxy === true) return `Yes (per ${info.source})`;
  if (info.vpnOrProxy === false) return `No (per ${info.source})`;
  return `Not reported by ${info.source}`;
}

function timezoneClue(info: IPInfo | null, browserTz: string): string {
  if (!info || !info.timezone || info.timezone === 'Unknown') return 'IP timezone not available';
  if (info.timezone === browserTz) return 'Browser timezone matches the IP timezone';
  return `Browser timezone (${browserTz}) differs from IP timezone (${info.timezone}). That can happen with travel or a VPN; it is a clue, not proof.`;
}

async function collectVpn(
  signal: AbortSignal,
  onPartial?: (result: FocusedResult) => void,
): Promise<FocusedResult> {
  const locale = getLocaleInfo();
  const [ipInfo, webrtc] = await Promise.all([
    getIPInfo(signal, (enriched) => {
      if (signal.aborted) return;
      onPartial?.(vpnResult(enriched, { localIPs: [], publicIPs: [], cgnatIPs: [], mdnsCandidates: [], leaking: false }, locale.timezone, true));
    }),
    getWebRTCInfo(signal),
  ]);
  return vpnResult(ipInfo, webrtc, locale.timezone, false);
}

function vpnResult(ipInfo: IPInfo | null, webrtc: WebRTCInfo, browserTz: string, webrtcPending: boolean): FocusedResult {
  const webrtcText = webrtcPending ? CHECKING : webrtcSummary(webrtc, ipInfo);
  const flag = vpnFlag(ipInfo);
  let summary = 'Lookup finished.';
  if (!ipInfo) summary = 'The IP lookup was blocked or timed out, so this page cannot say whether the address looks like a VPN.';
  else if (ipInfo.vpnOrProxy === true) summary = `${ipInfo.source} reports this IP as a VPN or proxy.`;
  else if (ipInfo.vpnOrProxy === false) summary = `${ipInfo.source} does not report this IP as a VPN or proxy.`;
  else summary = `${ipInfo.source} did not report VPN or proxy status.`;

  return {
    summary,
    rows: [
      { label: 'Public IP', value: ipOrBlocked(ipInfo) },
      { label: 'IPv4', value: ipInfo ? dash(ipInfo.ipv4) : 'Couldn’t look up' },
      { label: 'IPv6', value: ipInfo ? (ipInfo.ipv6 ?? 'None detected') : 'Couldn’t look up' },
      { label: 'City and country', value: ipInfo ? `${ipInfo.city}, ${ipInfo.country}` : 'Couldn’t look up' },
      { label: 'Internet provider', value: ipInfo?.isp ?? 'Couldn’t look up' },
      { label: 'VPN/proxy reported', value: flag },
      { label: 'Browser timezone', value: browserTz },
      { label: 'IP timezone', value: ipInfo?.timezone ?? 'Couldn’t look up' },
      { label: 'Timezone clue', value: timezoneClue(ipInfo, browserTz) },
      { label: 'WebRTC comparison', value: webrtcText },
    ],
    notes: [
      'VPN and proxy labels come from the lookup provider, not from a test we run ourselves.',
      'If IPv6 is visible while you expect a VPN, check whether that VPN covers IPv6.',
    ],
  };
}
