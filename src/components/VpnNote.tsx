import { AFFILIATE_VPN_URL } from '../affiliate';

export function VpnNote() {
  return (
    <p className="vpn-note">
      Want to hide your IP? A VPN does that. We’d use{' '}
      <a href={AFFILIATE_VPN_URL} target="_blank" rel="sponsored noopener">
        Surfshark
      </a>
      . (Affiliate link: we may earn a commission, at no extra cost to you.) Opening that link leaves this site.
    </p>
  );
}
