import catalog from './catalog.json';

export type PageSlug = 'browser' | 'fingerprint' | 'ip' | 'tracking' | 'google' | 'webrtc' | 'vpn' | 'pq';
export type LiveSlug = Exclude<PageSlug, 'pq'>;

export interface FaqItem {
  q: string;
  a: string;
}

export interface ToolPageMeta {
  slug: PageSlug;
  path: string;
  query: string;
  title: string;
  description: string;
  h1: string;
  lead: string;
  outside: string;
  faqs: FaqItem[];
}

export const SITE_URL = catalog.siteUrl;
export const TOOL_PAGES = catalog.pages as ToolPageMeta[];

export function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  const trimmed = pathname.replace(/\/+$/, '');
  return `${trimmed}/`;
}

export function pageFromPath(pathname: string): ToolPageMeta | null {
  const path = normalizePath(pathname);
  return TOOL_PAGES.find((page) => page.path === path) ?? null;
}

export function siblingPages(currentPath: string): ToolPageMeta[] {
  return TOOL_PAGES.filter((page) => page.path !== currentPath);
}
