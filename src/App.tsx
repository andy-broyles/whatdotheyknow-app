import { useState, useEffect, useCallback, useRef } from 'react';
import { SignalsGrid } from './components/SignalsGrid';
import { RelatedChecks } from './components/SiteChrome';
import { PRIVACY_PROMISE, SITE_URL } from './privacyCopy';
import {
  type PrivacyData,
  getIPInfo,
  getBrowserFingerprint,
  getCanvasFingerprint,
  getWebGLInfo,
  getWebRTCInfo,
  detectFonts,
  detectAdBlocker,
  getCookieStatus,
  getScreenInfo,
  getLocaleInfo,
  getUserAgent,
  parseUserAgent,
  runSpeedTests,
  getConnectionInfo,
  getHardwareInfo,
  getReferrer,
  getDoNotTrack,
  getGlobalPrivacyControl,
  getStorageEstimate,
  getAudioFingerprint,
  getMediaDeviceCounts,
  getPermissionStates,
  getClientHints,
  getSystemPreferences,
  getBatteryInfo,
  checkFingerprintHistory,
  clearFingerprintHistory,
  getWebdriver,
  getPdfViewerEnabled,
  getSpeechVoices,
  computeExposure,
  classifyWebRTC,
  maskIP,
  sanitizeForPdf,
} from './utils/privacy';

function shortGpu(webgl: PrivacyData['webgl']): string {
  if (!webgl.available) return 'Graphics hidden';
  if (/swiftshader|llvmpipe|softpipe/i.test(webgl.renderer)) return 'Software graphics';
  const chip = webgl.renderer.replace(/^ANGLE \(/, '').replace(/\)$/, '').split(',')[0]?.trim();
  return chip || webgl.renderer;
}

function shareLine(data: PrivacyData | null): string {
  if (!data) return `A live check of what a website can see from one visit. ${SITE_URL}`;
  const exp = computeExposure(data);
  return `${exp.exposedCount} of ${exp.signals.length} tracking checks worked on my browser. ${SITE_URL}`;
}

function drawShareCard(data: PrivacyData): string {
  const exp = computeExposure(data);
  const canvas = document.createElement('canvas');
  canvas.width = 840;
  canvas.height = 440;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#111111';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#f4f4f5';
  ctx.font = '700 36px sans-serif';
  ctx.fillText('What a website just saw', 48, 80);
  ctx.font = '500 28px sans-serif';
  ctx.fillText(`${exp.exposedCount} of ${exp.signals.length} tracking checks worked`, 48, 150);
  ctx.fillStyle = '#d4d4d8';
  ctx.font = '400 22px sans-serif';
  const city = data.ipInfo?.city && data.ipInfo.city !== 'Unknown' ? data.ipInfo.city : 'City not shown';
  ctx.fillText(`Approximate city: ${city}`, 48, 220);
  ctx.fillText(`Device: ${data.parsedUA.browser}`, 48, 260);
  ctx.fillText(`Timezone: ${data.locale.timezone}`, 48, 300);
  ctx.fillText('No IP address is on this card.', 48, 360);
  ctx.fillText('whatdotheyknow.app', 48, 400);
  return canvas.toDataURL('image/png');
}

const CANT_SEE = [
  ['Your name', 'A site does not know who you are unless you type it or log in.'],
  ['Your email address', 'Same rule: only if you enter it or sign in.'],
  ['Passwords and account contents', 'Those stay with the site you logged into, not every site you visit.'],
  ['Files on this computer', 'Websites cannot read your documents unless you pick a file to upload.'],
  ['Other tabs and your full history', 'A site sees this visit, not the rest of your day.'],
  ['Your exact street address', 'Your internet address usually gives a city or region, not a house number.'],
] as const;

function CantSeeSection() {
  return (
    <section className="cant-see" aria-labelledby="cant-see-heading">
      <h2 id="cant-see-heading">What a website cannot see from one visit</h2>
      <p>
        The report above is what any site can read just because you opened it. It is not a people-search.
        Those companies sell name and address records. This page does not.
      </p>
      <ul>
        {CANT_SEE.map(([label, why]) => (
          <li key={label}>
            <strong>{label}.</strong> {why}
          </li>
        ))}
      </ul>
      <p>
        If you type something, log in, or click Allow on a permission prompt, that site can see what you just
        gave it. This page never asks.
      </p>
    </section>
  );
}

function App() {
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return true;
    try {
      const stored = localStorage.getItem('wdtk-theme');
      if (stored === 'light') return false;
      if (stored === 'dark') return true;
    } catch {
      // storage blocked
    }
    return !window.matchMedia?.('(prefers-color-scheme: light)').matches;
  });
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<PrivacyData | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{ target: 'full' | 'redacted'; status: 'copied' | 'error' } | null>(null);
  const [liveMessage, setLiveMessage] = useState('');
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [redactDownload, setRedactDownload] = useState(false);
  const [shareCard, setShareCard] = useState('');
  const [shareStatus, setShareStatus] = useState('');
  const collectGen = useRef(0);
  const collectAbort = useRef<AbortController | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const collectData = useCallback(async () => {
    collectAbort.current?.abort();
    const ac = new AbortController();
    collectAbort.current = ac;
    const gen = ++collectGen.current;
    setLoading(true);
    setLiveMessage('Running live browser checks…');

    const ua = getUserAgent();
    const parsedUA = parseUserAgent(ua);
    const locale = getLocaleInfo();
    const webgl = getWebGLInfo();
    const screen = getScreenInfo();

    // Show the first-screen facts before slower checks finish.
    setData({
      ipInfo: null,
      fingerprint: 'Checking…',
      canvasFingerprint: 'Checking…',
      webgl,
      webrtc: { localIPs: [], publicIPs: [], cgnatIPs: [], mdnsCandidates: [], leaking: false },
      fonts: [],
      adBlocker: false,
      cookies: getCookieStatus(),
      screen,
      locale,
      userAgent: ua,
      parsedUA,
      speedTests: [],
      connection: getConnectionInfo(),
      hardware: getHardwareInfo(),
      referrer: getReferrer(),
      doNotTrack: getDoNotTrack(),
      gpc: getGlobalPrivacyControl(),
      storageEstimate: null,
      audioFingerprint: 'Checking…',
      mediaDevices: null,
      permissions: [],
      clientHints: { supported: false, brands: [], mobile: null, platform: null, platformVersion: null, architecture: null, model: null, fullVersion: null },
      preferences: getSystemPreferences(),
      battery: null,
      webdriver: getWebdriver(),
      pdfViewerEnabled: getPdfViewerEnabled(),
      speechVoices: null,
      fpHistory: { previousId: null, previousDate: null, matches: null, saved: false },
    });
    setLoading(false);

    // Collect all data in parallel where possible. Dual-stack IPv4/IPv6
    // enrichment updates ipInfo non-blockingly so broken IPv6 routes don't stall load.
    const [ipInfo, fingerprint, webrtc, adBlocker, mediaDevices, permissions, clientHints, battery, storageEstimate] = await Promise.all([
      getIPInfo(ac.signal, (enrichedIp) => {
        if (gen !== collectGen.current || ac.signal.aborted) return;
        setData(prev => prev ? { ...prev, ipInfo: enrichedIp } : null);
      }),
      getBrowserFingerprint(),
      getWebRTCInfo(ac.signal),
      detectAdBlocker(ac.signal),
      getMediaDeviceCounts(),
      getPermissionStates(),
      getClientHints(),
      getBatteryInfo(),
      // Measure origin storage BEFORE recording fingerprint history in localStorage.
      getStorageEstimate(),
    ]);

    if (gen !== collectGen.current || ac.signal.aborted) return;

    const fpHistory = checkFingerprintHistory(fingerprint);

    // Synchronous data
    const canvasFingerprint = getCanvasFingerprint();
    const fonts = detectFonts();
    const cookies = getCookieStatus();
    const connection = getConnectionInfo();
    const hardware = getHardwareInfo();
    const referrer = getReferrer();
    const doNotTrack = getDoNotTrack();
    const gpc = getGlobalPrivacyControl();
    const preferences = getSystemPreferences();
    const webdriver = getWebdriver();
    const pdfViewerEnabled = getPdfViewerEnabled();

    if (gen !== collectGen.current || ac.signal.aborted) return;

    setData({
      ipInfo,
      fingerprint,
      canvasFingerprint,
      webgl,
      webrtc,
      fonts,
      adBlocker,
      cookies,
      screen,
      locale,
      userAgent: ua,
      parsedUA,
      speedTests: [],
      connection,
      hardware,
      referrer,
      doNotTrack,
      gpc,
      storageEstimate,
      audioFingerprint: 'Checking…',
      mediaDevices,
      permissions,
      clientHints,
      preferences,
      battery,
      webdriver,
      pdfViewerEnabled,
      speechVoices: null,
      fpHistory,
    });

    setLoading(false);
    setLiveMessage('Live browser check complete.');

    void Promise.all([getAudioFingerprint(), getSpeechVoices()]).then(([audioFingerprint, speechVoices]) => {
      if (gen !== collectGen.current || ac.signal.aborted) return;
      setData(prev => prev ? { ...prev, audioFingerprint, speechVoices } : null);
    });

    // Run speed tests after main data is loaded (non-blocking)
    runSpeedTests((results) => {
      if (gen !== collectGen.current || ac.signal.aborted) return;
      setData(prev => prev ? { ...prev, speedTests: results } : null);
    }, ac.signal);
  }, []);

  useEffect(() => {
    collectData();
    return () => {
      collectAbort.current?.abort();
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, [collectData]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', darkMode ? '#000000' : '#ffffff');
  }, [darkMode]);

  // Follow OS theme changes until the user explicitly chooses a theme
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = (e: MediaQueryListEvent) => {
      try {
        if (localStorage.getItem('wdtk-theme')) return;
      } catch {
        // storage blocked
      }
      setDarkMode(!e.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const handleToggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    try {
      localStorage.setItem('wdtk-theme', next ? 'dark' : 'light');
    } catch {
      // storage blocked
    }
  };

  // Close the download menu on outside click or Escape key
  useEffect(() => {
    if (!downloadMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (!(e.target as Element).closest('.download-menu-wrapper')) {
        setDownloadMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDownloadMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [downloadMenuOpen]);

  const handleRefresh = () => {
    collectData();
  };

  const formatStorageBytes = (n: number) =>
    n < 1024
      ? n + ' B'
      : n < 1024 * 1024
        ? (n / 1024).toFixed(1) + ' KB'
        : n < 1024 * 1024 * 1024
          ? (n / (1024 * 1024)).toFixed(1) + ' MB'
          : (n / (1024 * 1024 * 1024)).toFixed(1) + ' GB';

  // Structured report sections — single source for text, JSON, and PDF output
  const buildSections = (redact: boolean): { heading: string; rows: [string, string][] }[] => {
    if (!data) return [];
    const mask = (ip: string) => maskIP(ip, redact);
    const webrtcState = classifyWebRTC(data.webrtc, data.ipInfo);
    const webrtcSummary =
      webrtcState === 'vpn-leak'
        ? 'Different public IP exposed: ' + data.webrtc.publicIPs.map(mask).join(', ')
        : webrtcState === 'public-same'
          ? 'Same public IP as HTTP (STUN active): ' + data.webrtc.publicIPs.map(mask).join(', ')
          : webrtcState === 'public-unverified'
            ? 'Public IP exposed via STUN (HTTP lookup blocked, could not compare): ' + data.webrtc.publicIPs.map(mask).join(', ')
            : 'No public IP exposed';

    const sections: { heading: string; rows: [string, string][] }[] = [
      {
        heading: 'Where you are and how you connect',
        rows: [
          ['Internet provider & location', data.ipInfo ? `${mask(data.ipInfo.ip)} | IPv4 ${data.ipInfo.ipv4 ? mask(data.ipInfo.ipv4) : 'none'} | IPv6 ${data.ipInfo.ipv6 ? mask(data.ipInfo.ipv6) : 'none'} | ${data.ipInfo.city}, ${data.ipInfo.region}, ${data.ipInfo.country} | ${data.ipInfo.isp}` + (data.ipInfo.vpnOrProxy !== null ? ` | VPN/proxy per ${data.ipInfo.source}: ${data.ipInfo.vpnOrProxy ? 'Yes' : 'No'}` : '') : 'Couldn’t look up (blocked or timed out)'],
          ['WebRTC (video-call leak)', webrtcSummary +
            (data.webrtc.localIPs.length || data.webrtc.mdnsCandidates.length || data.webrtc.cgnatIPs.length
              ? ' | Local/CGNAT candidates: ' + [...data.webrtc.localIPs.map(mask), ...data.webrtc.cgnatIPs.map(mask), ...data.webrtc.mdnsCandidates].join(', ')
              : '')],
          ['Connection', data.connection ? `Type ${data.connection.effectiveType ?? '?'} (Chrome guess), max download ${data.connection.downlink ?? '?'} Mbps, delay ${data.connection.rtt ?? '?'} ms, data saver ${data.connection.saveData}` : 'Not available'],
          ['Referrer', data.referrer],
        ],
      },
      {
        heading: 'Device nicknames',
        rows: [
          ['Device nickname', data.fingerprint],
          ['Same as last visit?', data.fpHistory.matches === null ? 'First recorded visit' : data.fpHistory.matches ? 'Yes: recognizable without cookies' : 'No, it changed'],
          ['Hidden drawing test', data.canvasFingerprint],
          ['Silent sound test', data.audioFingerprint],
          ['Graphics card', data.webgl.available ? data.webgl.vendor + ' / ' + data.webgl.renderer + (data.webgl.unmasked ? '' : ' (generic name)') : 'Not available'],
          ['Fonts detected', String(data.fonts.length) + ' of the families we check'],
        ],
      },
      {
        heading: 'Browser and system',
        rows: [
          ['Browser name', data.parsedUA.browser + ' / ' + data.parsedUA.os],
          ['Extra Chrome details', data.clientHints.supported ? [data.clientHints.brands.join(' / '), data.clientHints.platform, data.clientHints.platformVersion, data.clientHints.architecture].filter(Boolean).join(' | ') : 'Not supported'],
          ['Screen', `${data.screen.width}×${data.screen.height}, ${data.screen.colorDepth}-bit, ${data.screen.pixelRatio}x`],
          ['Timezone', `${data.locale.timezone} (${data.locale.utcOffset})`],
          ['Languages', data.locale.languages.join(', ')],
          ['Spoken voices', data.speechVoices ? `${data.speechVoices.count} (${data.speechVoices.names.join(', ') || 'names hidden'})` : 'Not available'],
          ['Preferences', `${data.preferences.colorScheme} mode, reduced motion ${data.preferences.reducedMotion ? 'on' : 'off'}, contrast ${data.preferences.highContrast ? 'high' : 'normal'}, gamut ${data.preferences.colorGamut}, touch ${data.preferences.touchSupport ? 'yes (' + data.preferences.maxTouchPoints + (data.preferences.maxTouchPoints === 1 ? ' point)' : ' points)') : 'no'}, ${data.preferences.pointerType}`],
          ['Hardware', (data.hardware.hardwareConcurrency != null ? data.hardware.hardwareConcurrency + ' logical processors' : 'unknown processors') + (data.hardware.deviceMemory != null ? ', ~' + data.hardware.deviceMemory + ' GB RAM' : '')],
          ['Battery', data.battery ? `${data.battery.level}%${data.battery.charging ? ' (charging)' : ''}` : 'Not exposed'],
          ['Media devices', data.mediaDevices ? `${data.mediaDevices.videoinput} camera(s), ${data.mediaDevices.audioinput} mic(s), ${data.mediaDevices.audiooutput} speaker(s)${data.mediaDevices.labelsVisible ? '' : ' (names hidden; counts may be incomplete)'}` : 'Not available'],
          ['PDF viewer', data.pdfViewerEnabled == null ? 'Not reported' : data.pdfViewerEnabled ? 'Built-in viewer on' : 'Built-in viewer off'],
          ['Automated browser', data.webdriver ? 'Yes (navigator.webdriver)' : 'No'],
        ],
      },
      {
        heading: 'Privacy settings',
        rows: [
          ['Permissions', data.permissions.length ? data.permissions.map(p => `${p.name}=${p.state}`).join(', ') : 'Not available'],
          ['Ad blocker', data.adBlocker ? 'Yes' : 'No'],
          ['Cookies', (data.cookies.enabled ? 'Enabled' : 'Disabled') + ' | This site can set cookies: ' + data.cookies.firstPartyWrite + ' | Other sites’ cookies: ' + data.cookies.thirdParty],
          ['Do Not Track', data.doNotTrack],
          ['Global Privacy Control', data.gpc],
          ['Storage', data.storageEstimate ? `${formatStorageBytes(data.storageEstimate.usage)} / ${formatStorageBytes(data.storageEstimate.quota)} (${data.storageEstimate.usagePercent})` : 'Not available'],
        ],
      },
    ];
    if (data.speedTests?.length) {
      sections.push({
        heading: 'How fast distant sites answer',
        rows: data.speedTests.map(t => [`${t.server} (${t.location})`, t.latency != null ? t.latency + ' ms' : 'Failed'] as [string, string]),
      });
    }
    return sections;
  };

  const reportTitle = (redact: boolean) => 'What Do They Know? Privacy Report' + (redact ? ' (IPs hidden; city/ISP kept)' : '');
  const REPORT_FOOTNOTE = 'Generated at whatdotheyknow.app. This site does not keep a copy of your report.';

  const buildReport = (redact: boolean) => {
    const sections = buildSections(redact);
    if (!sections.length) return '';
    const lines: string[] = [reportTitle(redact), ''];
    for (const s of sections) {
      lines.push(s.heading.toUpperCase());
      for (const [k, v] of s.rows) lines.push(`  ${k}: ${v}`);
      lines.push('');
    }
    lines.push(REPORT_FOOTNOTE);
    return lines.join('\n');
  };

  const handleCopyReport = async (redact: boolean) => {
    const report = buildReport(redact);
    if (!report) return;
    const target = redact ? 'redacted' : 'full';
    if (copyTimer.current) clearTimeout(copyTimer.current);
    try {
      await navigator.clipboard.writeText(report);
      setCopyFeedback({ target, status: 'copied' });
      setLiveMessage(redact ? 'Report copied without IP addresses.' : 'Full report copied to clipboard.');
    } catch {
      setCopyFeedback({ target, status: 'error' });
      setLiveMessage('Failed to copy report to clipboard.');
    }
    copyTimer.current = setTimeout(() => setCopyFeedback(null), 2000);
  };

  const saveBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadReport = async (format: 'pdf' | 'txt' | 'json', redact: boolean) => {
    const sections = buildSections(redact);
    if (!sections.length) return;
    setDownloadMenuOpen(false);
    const suffix = redact ? '-redacted' : '';

    if (format === 'txt') {
      saveBlob(new Blob([buildReport(redact)], { type: 'text/plain;charset=utf-8' }), `whatdotheyknow-report${suffix}.txt`);
      return;
    }

    if (format === 'json') {
      const json = {
        title: reportTitle(redact),
        generatedAt: new Date().toISOString(),
        note: REPORT_FOOTNOTE,
        sections: sections.map(s => ({
          heading: s.heading,
          values: Object.fromEntries(s.rows),
        })),
      };
      saveBlob(new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' }), `whatdotheyknow-report${suffix}.json`);
      return;
    }

    // PDF — jsPDF is lazy-loaded so it doesn't weigh down the initial bundle.
    // Generated entirely in the browser; the report never leaves the machine.
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 48;
    const labelWidth = 150;
    const valueWidth = pageWidth - margin * 2 - labelWidth;
    let y = margin;

    const ensureRoom = (needed: number) => {
      if (y + needed > pageHeight - margin) {
        doc.addPage();
        y = margin;
      }
    };

    doc.setFont('helvetica', 'bold').setFontSize(16).setTextColor(40);
    doc.text(sanitizeForPdf(reportTitle(redact)), margin, y);
    y += 20;
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(120);
    doc.text(sanitizeForPdf(new Date().toLocaleString()), margin, y);
    y += 24;

    for (const s of sections) {
      ensureRoom(40);
      doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(79, 70, 229);
      doc.text(sanitizeForPdf(s.heading), margin, y);
      y += 6;
      doc.setDrawColor(200).line(margin, y, pageWidth - margin, y);
      y += 14;

      doc.setFontSize(9);
      for (const [label, value] of s.rows) {
        const valueLines = doc.splitTextToSize(sanitizeForPdf(value), valueWidth) as string[];
        const rowHeight = Math.max(valueLines.length, 1) * 12;
        ensureRoom(rowHeight + 4);
        doc.setFont('helvetica', 'bold').setTextColor(80);
        doc.text(sanitizeForPdf(label), margin, y);
        doc.setFont('helvetica', 'normal').setTextColor(40);
        doc.text(valueLines, margin + labelWidth, y);
        y += rowHeight + 4;
      }
      y += 10;
    }

    ensureRoom(20);
    doc.setFont('helvetica', 'italic').setFontSize(8).setTextColor(140);
    doc.text(sanitizeForPdf(REPORT_FOOTNOTE), margin, y);
    doc.save(`whatdotheyknow-report${suffix}.pdf`);
  };

  const handleClearHistory = () => {
    clearFingerprintHistory();
    setData(prev => prev ? { ...prev, fpHistory: { previousId: null, previousDate: null, matches: null, saved: false } } : null);
    setLiveMessage('Saved nickname cleared from this browser.');
  };

  const cityValue = data?.ipInfo ? `${data.ipInfo.city}, ${data.ipInfo.country}` : loading ? 'Checking…' : 'a place this lookup could not name';
  const deviceValue = data ? `${data.parsedUA.os}, with ${shortGpu(data.webgl).toLowerCase()}` : 'Checking…';
  const clockValue = data?.locale.timezone ?? 'Checking…';
  const recognizeValue = !data || data.fingerprint === 'Checking…'
    ? 'Checking…'
    : data.fingerprint !== 'Unable to generate'
      ? 'can be recognized'
      : 'hid the usual clues';
  const cityDesktop = data?.ipInfo ? `${data.ipInfo.city}, ${data.ipInfo.country}` : loading ? 'Checking…' : 'Lookup blocked';
  const deviceDesktop = data ? `${data.parsedUA.os} · ${shortGpu(data.webgl)}` : 'Checking…';
  const recognizeDesktop = !data || data.fingerprint === 'Checking…'
    ? 'Checking…'
    : data.fingerprint !== 'Unable to generate'
      ? 'Yes, from device clues'
      : 'Not from these clues';
  const scoreReady = Boolean(data && data.fingerprint !== 'Checking…');
  const exposure = scoreReady && data ? computeExposure(data) : null;

  return (
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveMessage}
      </div>
      {/* Header */}
      <header className="header">
        <div className="container header-content">
          <a href="/" className="logo" aria-label="What Do They Know? Home">
            <svg className="logo-icon" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <defs>
                <linearGradient id="logoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#6366f1"/>
                  <stop offset="100%" stopColor="#8b5cf6"/>
                </linearGradient>
              </defs>
              <circle cx="50" cy="50" r="45" fill="url(#logoGrad)"/>
              <circle cx="50" cy="45" r="18" fill="white"/>
              <circle cx="50" cy="45" r="8" fill="#1e1b4b"/>
              <path d="M 50 70 Q 50 80 50 85" stroke="white" strokeWidth="6" strokeLinecap="round"/>
            </svg>
            What Do They Know?
          </a>
          <div className="header-actions header-actions-desktop">
            <button type="button" className="btn btn-secondary" onClick={() => handleCopyReport(false)} disabled={loading || !data} title="Copy full report to clipboard">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
              </svg>
              {copyFeedback?.target === 'full' ? (copyFeedback.status === 'copied' ? 'Copied!' : 'Failed') : 'Copy report'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => handleCopyReport(true)} disabled={loading || !data} title="Copy the report with IP addresses masked (city and ISP stay visible)">
              {copyFeedback?.target === 'redacted' ? (copyFeedback.status === 'copied' ? 'Copied (IPs hidden)!' : 'Failed') : 'Copy without IPs'}
            </button>
            <div
              className="download-menu-wrapper"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDownloadMenuOpen(false);
                }
              }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDownloadMenuOpen(o => !o)}
                disabled={loading || !data}
                aria-expanded={downloadMenuOpen}
                aria-controls="download-options-panel"
                title="Choose a download format"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>
                </svg>
                Download
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M6 9l6 6 6-6"/>
                </svg>
              </button>
              {downloadMenuOpen && (
                <div id="download-options-panel" className="download-menu" role="region" aria-label="Download format options">
                  <button type="button" onClick={() => handleDownloadReport('pdf', redactDownload)}>
                    PDF <span className="menu-hint">for printing</span>
                  </button>
                  <button type="button" onClick={() => handleDownloadReport('txt', redactDownload)}>
                    Text <span className="menu-hint">plain file</span>
                  </button>
                  <button type="button" onClick={() => handleDownloadReport('json', redactDownload)}>
                    JSON <span className="menu-hint">for other programs</span>
                  </button>
                  <label className="menu-checkbox">
                    <input
                      type="checkbox"
                      checked={redactDownload}
                      onChange={e => setRedactDownload(e.target.checked)}
                    />
                    Hide IP addresses
                  </label>
                </div>
              )}
            </div>
            <button type="button" className="btn btn-primary" onClick={handleRefresh} disabled={loading}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M23 4v6h-6M1 20v-6h6"/>
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
              </svg>
              Refresh
            </button>
            <button
              type="button"
              className="btn-icon"
              onClick={handleToggleTheme}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={darkMode}
              title="Switch light or dark mode"
            >
              {darkMode ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="5"/>
                  <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
                </svg>
              )}
            </button>
          </div>
          <details className="header-menu">
            <summary className="btn btn-secondary">Menu</summary>
            <div className="header-menu-panel">
              <button type="button" className="btn btn-secondary" onClick={() => handleCopyReport(false)} disabled={loading || !data}>Copy report</button>
              <button type="button" className="btn btn-secondary" onClick={() => handleCopyReport(true)} disabled={loading || !data}>Copy without IPs</button>
              <button type="button" className="btn btn-secondary" onClick={() => handleDownloadReport('txt', true)} disabled={loading || !data}>Download text, IPs hidden</button>
              <button type="button" className="btn btn-primary" onClick={handleRefresh} disabled={loading}>Refresh</button>
              <button type="button" className="btn btn-secondary" onClick={handleToggleTheme}>{darkMode ? 'Light mode' : 'Dark mode'}</button>
            </div>
          </details>
        </div>
      </header>

      {/* Hero */}
      <section className="hero">
        <div className="container">
          <h1>What does the internet know about me?</h1>
          <p>You just opened a page. Here is what it can already see.</p>
          <div className="privacy-badge">{PRIVACY_PROMISE}</div>
          <div className="fact-grid" aria-live="polite">
            <div className={`fact${cityValue !== 'Checking…' ? ' is-ready' : ''}`}><span>Approximate city</span><strong><span className="fact-lead">You’re in</span><span className="fact-desktop">{cityDesktop}</span><span className="fact-value">{cityValue}</span></strong></div>
            <div className={`fact${deviceValue !== 'Checking…' ? ' is-ready' : ''}`}><span>Device and graphics</span><strong><span className="fact-lead">You’re on</span><span className="fact-desktop">{deviceDesktop}</span><span className="fact-value">{deviceValue}</span></strong></div>
            <div className={`fact${clockValue !== 'Checking…' ? ' is-ready' : ''}`}><span>Timezone</span><strong><span className="fact-lead">Your clock says</span><span className="fact-desktop">{clockValue}</span><span className="fact-value">{clockValue}</span></strong></div>
            <div className={`fact${recognizeValue !== 'Checking…' ? ' is-ready' : ''}`}><span>Can this browser be recognized?</span><strong><span className="fact-lead">This browser</span><span className="fact-desktop">{recognizeDesktop}</span><span className="fact-value">{recognizeValue}</span></strong></div>
          </div>
          <p className={`hero-score${exposure ? ` is-ready level-${exposure.level}` : ''}`} aria-live="polite">
            {exposure ? (
              <><strong>{exposure.exposedCount}/{exposure.signals.length}</strong><span>{exposure.exposedCount} of {exposure.signals.length} tracking checks worked</span></>
            ) : (
              <><strong>–/–</strong><span>Checking tracking checks…</span></>
            )}
          </p>
        </div>
      </section>

      {/* Main Content */}
      <main className="main">
        <div className="container">
          <section className="summary-panel" aria-label="How much sites can see">
            {data && data.fingerprint !== 'Checking…' ? (() => {
              const exp = computeExposure(data);
              const levelColor = exp.level === 'low' ? 'var(--success)' : exp.level === 'medium' ? 'var(--warning)' : 'var(--danger)';
              const levelLabel = exp.level === 'low' ? 'a little' : exp.level === 'medium' ? 'a fair amount' : 'a lot';
              return (
                <>
                  <div className="summary-headline">
                    <div>
                      <h2>How much can sites see: <span style={{ color: levelColor }}>{levelLabel}</span></h2>
                      <p className="summary-sub">
                        {exp.exposedCount} of {exp.signals.length} tracking checks worked in this browser.
                      </p>
                    </div>
                    <div className="summary-score" style={{ borderColor: levelColor, color: levelColor }}>
                      {exp.exposedCount}/{exp.signals.length}
                    </div>
                  </div>
                  <ul className="summary-signals">
                    {exp.signals.map((s, i) => (
                      <li key={i} className={s.exposed ? 'signal-exposed' : 'signal-safe'}>
                        <span className="signal-dot" aria-hidden="true">{s.exposed ? '●' : '○'}</span>
                        <span className="signal-label">{s.label}</span>
                        <span className="signal-detail">{s.detail}</span>
                      </li>
                    ))}
                  </ul>
                </>
              );
            })() : (
              <p className="summary-sub">Checking what this browser exposes…</p>
            )}
          </section>
          {data && data.fingerprint !== 'Checking…' && (
            <>
              <section className="fix-panel" aria-labelledby="fix-heading">
                <h2 id="fix-heading">Three fixes for this browser</h2>
                <ol>
                  <li>{data.gpc === 'Enabled' ? 'Keep Global Privacy Control on. It asks sites not to sell or share your data.' : 'Turn on Global Privacy Control so sites get a don’t-sell signal.'}</li>
                  <li>{data.adBlocker ? 'Keep the tracker blocker. It stops many companies from collecting these clues.' : 'Use a tracker blocker such as uBlock Origin, or Firefox tracking protection.'}</li>
                  <li>To make the nickname change, use Brave’s randomization or the Tor Browser. Deleting cookies does not change it.</li>
                </ol>
              </section>
              <section className="visit-panel" aria-labelledby="visit-heading">
                <h2 id="visit-heading">Since your last visit</h2>
                <p>
                  {data.fpHistory.matches === true && data.fpHistory.previousDate
                    ? `This browser showed the same nickname as on ${new Date(data.fpHistory.previousDate).toLocaleString()}.`
                    : data.fpHistory.matches === false && data.fpHistory.previousDate
                      ? `The nickname changed since ${new Date(data.fpHistory.previousDate).toLocaleString()}.`
                      : data.fpHistory.saved === false
                        ? 'No nickname is saved in this browser.'
                        : 'This is the first visit saved on this device.'}
                  {' '}
                  <button type="button" className="inline-link-btn" onClick={handleClearHistory}>Clear saved nickname</button>
                </p>
              </section>
              <section className="share-card" aria-labelledby="share-heading">
                <h2 id="share-heading">Share a result card</h2>
                <p>The card stays on this device. It does not include your IP address.</p>
                {shareCard ? <img src={shareCard} alt="Share card with tracking check count, city, browser, and timezone. No IP address." width={840} height={440} /> : null}
                <div className="share-actions">
                  <button type="button" className="btn btn-secondary" onClick={() => setShareCard(drawShareCard(data))}>Make card</button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={async () => {
                      const text = shareLine(data);
                      try {
                        if (navigator.share) {
                          await navigator.share({ title: 'What a website just saw', text });
                          setShareStatus('Shared.');
                        } else {
                          await navigator.clipboard.writeText(text);
                          setShareStatus('Copied. This browser has no share sheet.');
                        }
                      } catch {
                        setShareStatus('Share cancelled.');
                      }
                    }}
                  >
                    Share
                  </button>
                </div>
                {shareStatus ? <p>{shareStatus}</p> : null}
              </section>
            </>
          )}
          <nav className="jump-nav" aria-label="Jump to a section">
            <a href="#location">Location</a>
            <a href="#device">Device</a>
            <a href="#tracking">Tracking</a>
          </nav>
          <h2 className="section-heading">What information your browser reveals to every website</h2>
          <p className="section-sub">
            Every site you open can see your IP address and rough location, internet provider, browser fingerprint, graphics chip, installed fonts, screen size, hardware, cookies, and whether WebRTC exposes a different public IP.
          </p>
          <SignalsGrid
            data={data}
            loading={loading}
            onClearHistory={handleClearHistory}
            formatStorageBytes={formatStorageBytes}
          />

          <CantSeeSection />

          {/* Explainer */}
          <section className="explainer" aria-labelledby="explainer-heading">
            <h2 id="explainer-heading">How sites recognize you without cookies</h2>
            <p>
              Cookies are little files a site saves on your computer. You can delete them. Trackers adapted: instead of{' '}
              <em>saving</em> an ID on your machine, they <em>build</em> one from how your machine behaves. Screen size,
              fonts, graphics chip, timezone, language, and many other details each narrow you down a little. Combined,
              they often pick one browser out of millions. Nothing to delete, nothing to clear.
            </p>
            <p>
              That’s why “clear cookies” doesn’t stop this, and why this page can recognize a return visit. Two defenses
              actually work: <strong>blend in</strong> (the Tor Browser makes everyone look the same) or <strong>add
              noise</strong> (Brave slightly randomizes drawings, sound, and graphics per site, so your nickname never
              repeats). Blocking trackers (uBlock Origin, Firefox’s tracking protection) cuts off most of the companies
              doing this in the first place.
            </p>
            <p>
              Each card above shows one clue, how it’s read, and what reduces it. To see how unique you are among a real
              crowd of people, use <a href="https://coveryourtracks.eff.org/" target="_blank" rel="noopener noreferrer">EFF’s
              Cover Your Tracks</a>. The research that started this field is the EFF’s 2010 Panopticlick paper.
            </p>
          </section>

          <RelatedChecks currentPath="/" />

          <section className="faq" aria-labelledby="faq-heading">
            <h2 id="faq-heading">Common questions</h2>
            <div className="faq-list">
              <details>
                <summary><span>What does the internet know about me?</span></summary>
                <p>
                  Any website you visit can see roughly where you are (from your IP address) and a “nickname” built from
                  how your computer looks online: screen, fonts, graphics chip, timezone, language, and more. You are not
                  asked for permission. This page runs those same checks in your browser and shows the result. We don’t
                  keep a copy of the report. Your browser may remember this nickname and your light/dark choice on this
                  device; you can clear that here.
                </p>
              </details>
              <details>
                <summary><span>What information does my browser reveal to websites?</span></summary>
                <p>
                  Your internet address and provider, a stable nickname for this browser, hidden drawing and silent sound
                  tests, your graphics card model, a sample of installed fonts, processor cores and memory, screen size,
                  timezone, language, extra Chrome details (exact Windows/macOS version), whether cookies work, and
                  whether a video-call feature can reveal your real IP even on a VPN.
                </p>
              </details>
              <details>
                <summary><span>What does every website know about you?</span></summary>
                <p>
                  A typical site you have never logged into can see your internet provider, rough location, what kind of
                  device you have, and enough clues to recognize you next time without cookies. It cannot see your name,
                  email, or files unless you type them. The report above is that “just visiting” data.
                </p>
              </details>
              <details>
                <summary><span>What every browser knows about you?</span></summary>
                <p>
                  Your browser tells every site your screen size, timezone, language, a sample of fonts, and often your
                  graphics chip. Chrome also shares extra details like the exact Windows or macOS version. This page lists
                  those clues. Names and files stay off-limits unless you type them.
                </p>
              </details>
              <details>
                <summary><span>What is the website that knows everything about you?</span></summary>
                <p>
                  No legitimate website knows everything about you from a link click. Viral posts about a “website that
                  knows everything about you” are usually pointing to a live browser-leak test like this one (or older
                  demos such as Webkay and ClickClickClick) that displays what any site can see from one visit: your IP
                  location, internet provider, device specs, and browser fingerprint. It is not a people-search or
                  data-broker record.
                </p>
              </details>
              <details>
                <summary><span>How do sites figure out who you are (or who sites think you are)?</span></summary>
                <p>
                  From a single visit, a site sees technical clues: your city and internet provider, operating system,
                  graphics card, language list, dark mode, ad blocker, and a device nickname (fingerprint). One site on
                  its own only sees those clues. When ad networks embed trackers across thousands of sites and match
                  that same nickname everywhere, they infer your habits, interests, and rough demographic profile.
                </p>
              </details>
              <details>
                <summary><span>How much does the internet know about me?</span></summary>
                <p>
                  This page counts how many tracking checks work in your browser. It does not compare you with other people.
                </p>
              </details>
              <details>
                <summary><span>Can I stop websites from fingerprinting me?</span></summary>
                <p>
                  Two things work: look like everyone else (the Tor Browser) or look different every time (Brave slightly
                  randomizes drawings, sound, and graphics per site). An ad blocker such as uBlock Origin, or Firefox’s
                  tracking protection, stops most companies from collecting the nickname. Deleting cookies does not
                  change it.
                </p>
              </details>
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="footer">
        <div className="container">
          <p style={{ marginBottom: '0.5rem' }}>
            <strong>Privacy:</strong> Your report stays on this computer. We never see it. A few tests ask other
            companies for help (where you are, the video-call leak, whether ads are blocked, a speed check), so those
            companies see your internet address, same as any website would. The ⓘ on a card says who it talked to.
            {PRIVACY_PROMISE}
          </p>
          <p>
            Tom suggested making this. Built with privacy in mind.{' '}
            <a href="https://github.com/andy-broyles/whatdotheyknow-app" target="_blank" rel="noopener noreferrer">View source on GitHub</a>
            {' · '}
            <a href="https://ko-fi.com/andybroyles" target="_blank" rel="noopener noreferrer">Tip the developer</a>
          </p>
        </div>
      </footer>
    </>
  );
}

export default App;
