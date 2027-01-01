import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { RelatedChecks, SiteFooter, SiteHeader } from '../components/SiteChrome';
import { VpnNote } from '../components/VpnNote';
import { useTheme } from '../hooks/useTheme';
import { type ToolPageMeta } from '../seo/pages';
import { clearFingerprintHistory } from '../utils/privacy';
import { PRIVACY_PROMISE } from '../privacyCopy';
import {
  placeholderRows,
  runFocusedCheck,
  type FocusedResult,
  type ResultRow,
} from '../utils/focusedChecks';

function Sources({ slug }: { slug: ToolPageMeta['slug'] }) {
  const links: Record<ToolPageMeta['slug'], { href: string; label: string }[]> = {
    browser: [
      { href: 'https://developer.mozilla.org/en-US/docs/Web/API/Navigator/userAgent', label: 'MDN: Navigator.userAgent' },
      { href: 'https://support.apple.com/guide/safari/prevent-cross-site-tracking-sfri40732/mac', label: 'Apple: Safari fingerprinting protection' },
    ],
    fingerprint: [
      { href: 'https://coveryourtracks.eff.org/learn', label: 'EFF: How fingerprinting works' },
      { href: 'https://www.eff.org/pages/cover-your-tracks', label: 'EFF Cover Your Tracks' },
    ],
    ip: [
      { href: 'https://search.ftc.gov/system/files/documents/reports/cross-device-tracking-federal-trade-commission-staff-report-january-2017/ftc_cross-device_tracking_report_1-23-17.pdf', label: 'FTC staff report on cross-device tracking' },
      { href: 'https://oag.ca.gov/privacy/ccpa', label: 'California Attorney General: CCPA' },
    ],
    tracking: [
      { href: 'https://support.google.com/chrome/answer/95647?hl=EN', label: 'Chrome Help: cookies' },
      { href: 'https://support.mozilla.org/en-US/kb/third-party-cookies-firefox-tracking-protection', label: 'Firefox Help: third-party cookies' },
      { href: 'https://support.apple.com/guide/safari/prevent-cross-site-tracking-sfri40732/mac', label: 'Apple: prevent cross-site tracking' },
      { href: 'https://support.mozilla.org/en-US/kb/global-privacy-control', label: 'Firefox Help: Global Privacy Control' },
      { href: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/DNT', label: 'MDN: DNT is deprecated' },
      { href: 'https://oag.ca.gov/privacy/ccpa', label: 'California Attorney General: CCPA opt-out via GPC' },
    ],
    google: [
      { href: 'https://myactivity.google.com/', label: 'Google My Activity' },
      { href: 'https://myadcenter.google.com/', label: 'Google My Ad Center' },
      { href: 'https://adssettings.google.com/', label: 'Google ad settings' },
      { href: 'https://takeout.google.com/', label: 'Google Takeout' },
      { href: 'https://support.google.com/accounts/answer/9784401?hl=en', label: 'Google Help: manage My Activity' },
    ],
    webrtc: [
      { href: 'https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API', label: 'MDN: WebRTC API' },
      { href: 'https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Connectivity', label: 'MDN: WebRTC connectivity and ICE' },
    ],
    vpn: [
      { href: 'https://search.ftc.gov/system/files/documents/reports/cross-device-tracking-federal-trade-commission-staff-report-january-2017/ftc_cross-device_tracking_report_1-23-17.pdf', label: 'FTC staff report: IP addresses and tracking' },
      { href: '/webrtc-leak-test/', label: 'WebRTC leak test on this site' },
    ],
    pq: [
      { href: 'https://security.googleblog.com/2024/09/a-new-path-for-kyber-on-web.html', label: 'Chrome: ML-KEM in Chrome 131' },
      { href: 'https://blog.mozilla.org/en/mozilla/post-quantum-transition/', label: 'Mozilla: post-quantum transition' },
      { href: 'https://support.apple.com/en-us/122756', label: 'Apple: quantum-secure TLS' },
      { href: 'https://vercel.com/docs/cdn-security/encryption', label: 'Vercel: TLS and X25519MLKEM768' },
      { href: 'https://www.rfc-editor.org/rfc/rfc10024.html', label: 'RFC 10024: hybrid TLS key agreement' },
      { href: 'https://www.iana.org/assignments/tls-parameters/tls-parameters.xhtml#tls-parameters-8', label: 'IANA TLS Supported Groups' },
      { href: 'https://pq.cloudflareresearch.com/', label: 'Cloudflare Research: post-quantum key agreement test' },
      { href: 'https://developer.chrome.com/docs/devtools/security', label: 'Chrome DevTools Privacy and security panel' },
      { href: 'https://source.firefox.dev/docs/devtools-user/network_monitor/request_details/', label: 'Firefox DevTools network request details' },
    ],
  };

  return (
    <section className="explainer" aria-labelledby="sources-heading">
      <h2 id="sources-heading">Sources</h2>
      <ul className="source-list">
        {links[slug].map((link) => (
          <li key={link.href}>
            <a href={link.href} target={link.href.startsWith('/') ? undefined : '_blank'} rel={link.href.startsWith('/') ? undefined : 'noopener noreferrer'}>
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function GoogleAccountLinks() {
  return (
    <section className="explainer" aria-labelledby="google-links-heading">
      <h2 id="google-links-heading">See what Google saved in your account</h2>
      <p>
        This site cannot open your Google Account. Sign in on Google’s own pages to review activity and ad settings.
        Opening those links is a visit to Google.
      </p>
      <ul className="source-list">
        <li><a href="https://myactivity.google.com/" target="_blank" rel="noopener noreferrer">My Activity</a> — searches and other saved activity</li>
        <li><a href="https://myadcenter.google.com/" target="_blank" rel="noopener noreferrer">My Ad Center</a> — ad personalization controls</li>
        <li><a href="https://adssettings.google.com/" target="_blank" rel="noopener noreferrer">Ad Settings</a> — Google’s ad settings page</li>
        <li><a href="https://takeout.google.com/" target="_blank" rel="noopener noreferrer">Google Takeout</a> — download a copy of your data</li>
      </ul>
    </section>
  );
}

function PqExplainer() {
  return (
    <section className="explainer pq-explainer" aria-labelledby="pq-limit-heading">
      <h2>In plain language</h2>
      <p>
        When your browser opens a secure page, it agrees on a lock with the site. Newer browsers can use a stronger
        lock called X25519MLKEM768. This page cannot see which lock your visit used, so it does not guess. Use the
        checks below if you want to see the real result for a connection.
      </p>
      <h2 id="pq-limit-heading">Why this page does not run a live handshake test</h2>
      <p>
        Hybrid post-quantum key exchange, usually named <code>X25519MLKEM768</code>, combines classical X25519 with
        ML-KEM-768. IANA lists that group as recommended, codepoint 4588 (<code>0x11EC</code>), and RFC 10024
        specifies it for TLS 1.3. The connection is protected by the hybrid only when both the browser and the
        server agree on that group.
      </p>
      <p>
        This site cannot show that result honestly. Page JavaScript never sees the TLS handshake. Vercel terminates
        HTTPS on its CDN and documents JA3 and JA4 fingerprint hashes for Functions, not the negotiated group name.
        A client can offer <code>X25519MLKEM768</code> and still fall back to <code>X25519</code> if the server
        declines it. Guessing from the browser name would be wrong whenever a policy, proxy, or older server
        changes the outcome.
      </p>
      <p>
        A third-party trace, such as Cloudflare’s <code>/cdn-cgi/trace</code>, can report the <code>kex</code> value
        for a connection to Cloudflare. That is a real measurement of that hop. It is not a measurement of the
        connection to this site, and calling Cloudflare would add a new outside request. This page therefore stays
        an explainer and points to official docs and real test pages.
      </p>
      <h2>What current browsers do</h2>
      <ul className="plain-list">
        <li>Chrome offered the standardized ML-KEM hybrid starting in Chrome 131, replacing the earlier Kyber codepoint.</li>
        <li>Firefox has supported post-quantum TLS since October 2024. Desktop Firefox 132 enabled the hybrid by default. Firefox for Android added ML-KEM in version 145.</li>
        <li>Apple says iOS 26, iPadOS 26, macOS Tahoe 26, and visionOS 26 advertise <code>X25519MLKEM768</code> in TLS 1.3 automatically.</li>
        <li>Vercel says it enables <code>X25519MLKEM768</code> by default for TLS 1.3, and that compatible browsers negotiate it unless a local policy or TLS-inspecting proxy interferes.</li>
      </ul>
      <h2>How to check a real connection</h2>
      <ul className="plain-list">
        <li>
          Open <a href="https://pq.cloudflareresearch.com/" target="_blank" rel="noopener noreferrer">Cloudflare Research: Post-Quantum Key Agreement</a> or
          fetch <a href="https://pq.cloudflareresearch.com/cdn-cgi/trace" target="_blank" rel="noopener noreferrer">pq.cloudflareresearch.com/cdn-cgi/trace</a> and
          read the <code>kex=</code> line. <code>X25519MLKEM768</code> means that hop used the hybrid.
        </li>
        <li>
          In Chrome, open DevTools, then the Privacy and security panel, reload, and inspect the origin’s connection details.
        </li>
        <li>
          In Firefox, open the Network Monitor, select the document request, and open the Security tab. Firefox labels the field Key Exchange Group.
        </li>
        <li>
          On macOS Tahoe 26, Apple documents <code>nscurl --tls-diagnostics https://test.example</code> for checking a server.
        </li>
      </ul>
    </section>
  );
}

function ResultPanel({
  loading,
  summary,
  rows,
  notes,
  extra,
}: {
  loading: boolean;
  summary: string;
  rows: ResultRow[];
  notes: string[];
  extra?: ReactNode;
}) {
  return (
    <section className="result-panel" aria-live="polite" aria-busy={loading}>
      <h2>Live result</h2>
      <p className="result-summary">{summary}</p>
      <dl className="result-rows">
        {rows.map((row, index) => (
          <div className={`result-row${index === 0 ? ' result-lead' : ''}${row.value !== 'Checking…' ? ' is-ready' : ''}`} key={row.label}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
      {notes.length > 0 && (
        <ul className="result-notes">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      {extra}
    </section>
  );
}

export function ToolPage({ page }: { page: ToolPageMeta }) {
  const { darkMode, toggleTheme } = useTheme();
  const isLive = page.slug !== 'pq';
  const [loading, setLoading] = useState(isLive);
  const [result, setResult] = useState<FocusedResult | null>(null);
  const gen = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(async () => {
    if (page.slug === 'pq') return;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    const current = ++gen.current;
    setLoading(true);
    setResult(null);
    try {
      const next = await runFocusedCheck(page.slug, ac.signal, (partial) => {
        if (current !== gen.current || ac.signal.aborted) return;
        setResult(partial);
      });
      if (current !== gen.current || ac.signal.aborted) return;
      setResult(next);
    } finally {
      if (current === gen.current) setLoading(false);
    }
  }, [page.slug]);

  useEffect(() => {
    document.title = page.title;
    run();
    return () => abortRef.current?.abort();
  }, [page.title, run]);

  const rows = result?.rows ?? (page.slug === 'pq' ? [] : placeholderRows(page.slug));
  const summary = result?.summary ?? (loading ? 'Running the live check…' : 'No result yet.');

  return (
    <>
      <SiteHeader
        darkMode={darkMode}
        onToggleTheme={toggleTheme}
        actions={
          isLive ? (
            <button type="button" className="btn btn-primary" onClick={run} disabled={loading}>
              Refresh
            </button>
          ) : (
            <a className="btn btn-secondary" href="/">Full check</a>
          )
        }
      />
      <section className="hero tool-hero">
        <div className="container">
          <p className="crumb"><a href="/">Home</a></p>
          <h1>{page.h1}</h1>
          <p>{page.slug === 'pq' ? 'A plain answer first, then the technical notes.' : page.lead.split('. ')[0] + '.'}</p>
          <div className="privacy-badge">{PRIVACY_PROMISE}</div>
        </div>
      </section>
      <main className="main">
        <div className="container">
          {page.slug === 'pq' ? (
            <PqExplainer />
          ) : (
            <ResultPanel
              loading={loading}
              summary={summary}
              rows={rows}
              notes={result?.notes ?? []}
              extra={
                page.slug === 'fingerprint' && result?.fingerprintHistory?.saved !== false ? (
                  <p className="result-clear">
                    <button
                      type="button"
                      className="inline-link-btn"
                      onClick={() => {
                        clearFingerprintHistory();
                        setResult((prev) =>
                          prev
                            ? {
                                ...prev,
                                fingerprintHistory: { previousId: null, previousDate: null, matches: null, saved: false },
                                rows: prev.rows.map((row) =>
                                  row.label === 'Same as last visit?' ? { ...row, value: 'No saved nickname in this browser' } : row,
                                ),
                              }
                            : prev,
                        );
                      }}
                    >
                      Clear saved nickname
                    </button>
                  </p>
                ) : null
              }
            />
          )}
          {page.slug === 'vpn' ? <VpnNote /> : null}
          <p className="outside-note">{page.outside}</p>
          {page.slug === 'google' && <GoogleAccountLinks />}
          <Sources slug={page.slug} />
          <section className="faq" aria-labelledby="faq-heading">
            <h2 id="faq-heading">Common questions</h2>
            <div className="faq-list">
              {page.faqs.map((item) => (
                <details key={item.q}>
                  <summary><span>{item.q}</span></summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </section>
          <RelatedChecks currentPath={page.path} />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
