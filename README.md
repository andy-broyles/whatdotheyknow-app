# What Do They Know?

A live privacy check that shows what websites can learn about you from a single visit—and what they cannot.

**Live site:** [whatdotheyknow.app](https://whatdotheyknow.app)

## Focused checks

These pages target nearby searches and reuse the same in-browser checks as the homepage:

- [`/what-does-my-browser-know-about-me/`](https://whatdotheyknow.app/what-does-my-browser-know-about-me/) — what the browser shares with every site
- [`/browser-fingerprint-test/`](https://whatdotheyknow.app/browser-fingerprint-test/) — live fingerprint values, not a uniqueness score
- [`/what-is-my-ip/`](https://whatdotheyknow.app/what-is-my-ip/) — public IPv4/IPv6, rough location, provider
- [`/am-i-being-tracked/`](https://whatdotheyknow.app/am-i-being-tracked/) — cookies, ad blocking, Do Not Track, Global Privacy Control
- [`/what-does-google-know-about-me/`](https://whatdotheyknow.app/what-does-google-know-about-me/) — visit clues plus links to Google’s own account pages
- [`/webrtc-leak-test/`](https://whatdotheyknow.app/webrtc-leak-test/) — WebRTC public IP comparison
- [`/vpn-check/`](https://whatdotheyknow.app/vpn-check/) — lookup-provider VPN/proxy flag, IPv6, timezone clue, WebRTC
- [`/post-quantum-browser-check/`](https://whatdotheyknow.app/post-quantum-browser-check/) — explainer only. This site cannot read the negotiated TLS key exchange, so the page links official browser docs and real test pages instead of guessing.

## Features

- **Tracking Exposure Summary** - Counts how many tracking surfaces your browser exposes (honest heuristic, not fake entropy math; links to EFF's Cover Your Tracks for crowd uniqueness)
- **"What you can do" tips** - Every card explains what actually mitigates that signal (Tor Browser, Brave farbling, Firefox `privacy.resistFingerprinting`, uBlock Origin, Global Privacy Control)
- **What a website cannot see** - Plain-English breakdown separating one-visit browser signals from people-search / data-broker lookups
- **Fingerprint persistence demo** - Saves your last fingerprint in your own `localStorage` (clearable in-app) to demonstrate cookie-free return-visit recognition
- **IP Address & Geolocation (IPv4 + IPv6)** - Public IPv4 and IPv6 addresses, city, region, country, ISP, and VPN/proxy status when reported by the lookup provider
- **Browser Fingerprint** - Stable visitor ID generated in-browser via FingerprintJS
- **Canvas & Audio Fingerprints** - Hidden 2D drawing and silent `OfflineAudioContext` rendering hashes
- **WebGL Graphics Card** - Unmasked GPU vendor and renderer when `WEBGL_debug_renderer_info` is available (distinguishing hardware GPUs, software rasterizers, and generic labels)
- **WebRTC Leak Test** - Compares WebRTC STUN candidates against your HTTP IP(s) so only an actual VPN/proxy bypass is flagged as a leak, separating local, `.local` mDNS, and RFC 6598 CGNAT addresses
- **Installed Fonts & Spoken Voices** - Measures 27 common font families (excluding Windows `Helvetica` aliasing) and `speechSynthesis` voice lists
- **Browser, System & Client Hints** - User agent, `navigator.webdriver`, built-in PDF viewer, Chromium high-entropy Client Hints (OS build, CPU architecture, full version), screen geometry, timezone/UTC offset, languages, CPU threads, bucketed RAM, and Battery Status
- **Privacy & Accessibility Signals** - Ad-blocker check, first-party cookie write test (honestly noting third-party cookies aren't testable from one origin), Global Privacy Control & Do Not Track, origin storage quota, camera/mic/speaker counts, permission states, and CSS media-query preferences
- **Server Response Time & Connection** - Median HTTP `HEAD` round-trip time (after warm-up) to Google, Cloudflare, AWS, Azure, and GitHub, plus Chromium Network Information API hints
- **Report Export** - Copy to clipboard, copy with IP addresses masked, or download as **PDF**, **Text (`.txt`)**, or **JSON (`.json`)** with optional IP masking (generated 100% client-side)

## Privacy

**Nothing is stored or logged by our servers**, and there are no analytics or tracking scripts. Responses are served with `Referrer-Policy: no-referrer` and a strict `Content-Security-Policy` so third-party lookups do not receive a `Referer` header pointing back to this site.

To be exact about what leaves your browser during a check:
- **IP & geolocation**: queries `ipapi.co`, falling back to `freeipapi.com` and `ipwho.is`, plus `api.ipify.org` / `api6.ipify.org` to detect dual-stack IPv4 and IPv6
- **WebRTC test**: contacts Google's public STUN server (`stun.l.google.com:19302`)
- **Ad-blocker check**: only if DOM ad-bait isn't hidden, sends a `HEAD` request to `pagead2.googlesyndication.com`
- **Response-time check**: sends `HEAD` requests for `favicon.ico` on Google, Cloudflare, AWS, Azure, and GitHub

Those servers see your IP address (as any server you connect to does) and receive no report data. Your browser stores only your light/dark theme (`wdtk-theme`) and last fingerprint (`wdtk-fingerprint-history`) locally on your device, with an in-app **Clear saved nickname** button.

## Tech Stack

- React 19
- TypeScript 5.9
- Vite 7
- [FingerprintJS](https://github.com/fingerprintjs/fingerprintjs) (open source)
- [jsPDF](https://github.com/parallax/jsPDF) (lazy-loaded on PDF download only)

## Development

```bash
# Install dependencies
npm install

# Run dev server
npm run dev

# Run unit tests (Node 22.6+ / 24+)
npm test

# Typecheck & build for production
npm run build
```

## Deployment

Configured for Vercel via `vercel.json` (including `Content-Security-Policy`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `X-Content-Type-Options`, and `X-Frame-Options`).

## Credits

Thanks, Tom

## License

MIT
