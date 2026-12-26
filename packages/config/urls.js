/**
 * Dynamic cross-app routing helper with zero hardcoded domains.
 *
 * Automatically resolves URLs for all 8 applications depending on runtime environment:
 * 1. Explicit environment variable overrides (VITE_PORTAL_URL, VITE_UPSKILL_HUB_URL, etc.)
 * 2. Local development multi-port dev servers (localhost / 127.0.0.1 / LAN IPs -> :5173..:5180)
 * 3. Platform preview hosts (*.vercel.app, *.netlify.app, *.pages.dev) -> unified relative paths
 * 4. Any custom domain (e.g. nacosfuto.com.ng, or any future domain) -> automatic subdomain routing:
 *      - website       -> https://<rootDomain>
 *      - portal        -> https://portal.<rootDomain>
 *      - upskillHub    -> https://upskill.<rootDomain>
 *      - electra       -> https://electra.<rootDomain>
 *      - websiteAdmin  -> https://admin.<rootDomain>
 *      - portalAdmin   -> https://portal-admin.<rootDomain>
 *      - upskillAdmin  -> https://upskill-admin.<rootDomain>
 *      - electraAdmin  -> https://electra-admin.<rootDomain>
 *      - adminHub      -> https://<rootDomain>/admin-hub
 */

export const APP_SUBDOMAINS = Object.freeze({
  portal: 'portal',
  upskillHub: 'upskill',
  electra: 'electra',
  websiteAdmin: 'admin',
  portalAdmin: 'portal-admin',
  upskillAdmin: 'upskill-admin',
  electraAdmin: 'electra-admin'
});

const KNOWN_SUBDOMAIN_PREFIXES = Object.freeze([
  'www',
  ...Object.values(APP_SUBDOMAINS)
]);

const PREVIEW_HOST_SUFFIXES = Object.freeze([
  '.vercel.app',
  '.netlify.app',
  '.pages.dev',
  '.onrender.com',
  '.ngrok-free.app',
  '.ngrok.io'
]);

const DEV_PORTS = new Set([
  '5173',
  '5174',
  '5175',
  '5176',
  '5177',
  '5178',
  '5179',
  '5180'
]);

export function isLocalHostname(hostname = '') {
  const host = String(hostname || '').toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    /^192\.168\./.test(host) ||
    /^10\./.test(host) ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host)
  );
}

export function isPreviewHostname(hostname = '') {
  const host = String(hostname || '').toLowerCase();
  return PREVIEW_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

/**
 * Strips any known NACOS app subdomain prefix (or www.) from a hostname
 * to recover the apex/root domain dynamically — works for any domain name.
 */
export function extractRootDomain(hostname = '') {
  const clean = String(hostname || '')
    .toLowerCase()
    .trim()
    .replace(/:\d+$/, '')
    .replace(/\.+$/, '');

  if (!clean) return '';

  for (const prefix of KNOWN_SUBDOMAIN_PREFIXES) {
    const token = `${prefix}.`;
    if (clean.startsWith(token) && clean.length > token.length) {
      return clean.slice(token.length);
    }
  }

  return clean;
}

/**
 * Pure, testable URL resolver for any browser location + env map.
 */
export function resolveAppUrlsForLocation(locationLike, env = {}) {
  const envPortal = env.VITE_PORTAL_URL || '';
  const envWebsite = env.VITE_WEBSITE_URL || '';
  const envWebAdmin = env.VITE_WEBSITE_ADMIN_URL || '';
  const envPortalAdmin = env.VITE_PORTAL_ADMIN_URL || '';
  const envUpskillHub = env.VITE_UPSKILL_HUB_URL || '';
  const envUpskillAdmin = env.VITE_UPSKILL_ADMIN_URL || '';
  const envElectra = env.VITE_ELECTRA_URL || '';
  const envElectraAdmin = env.VITE_ELECTRA_ADMIN_URL || '';
  const routingMode = String(env.VITE_ROUTING_MODE || '').toLowerCase().trim();

  if (!locationLike || !locationLike.hostname) {
    return {
      website: envWebsite || '/',
      portal: envPortal || '/portal',
      websiteAdmin: envWebAdmin || '/admin',
      portalAdmin: envPortalAdmin || '/portal-admin',
      adminHub: '/admin-hub',
      upskillHub: envUpskillHub || '/upskill-hub',
      upskillAdmin: envUpskillAdmin || '/upskill-admin',
      electra: envElectra || '/electra',
      electraAdmin: envElectraAdmin || '/electra-admin'
    };
  }

  const protocol = locationLike.protocol || 'https:';
  const hostname = String(locationLike.hostname || '').toLowerCase();
  const port = String(locationLike.port || '');

  const isLocal = isLocalHostname(hostname);
  const isMultiPortDev = Boolean(env.DEV) || (isLocal && DEV_PORTS.has(port));

  if (isMultiPortDev) {
    return {
      website: envWebsite || `${protocol}//${hostname}:5173`,
      portal: envPortal || `${protocol}//${hostname}:5174`,
      websiteAdmin: envWebAdmin || `${protocol}//${hostname}:5175`,
      portalAdmin: envPortalAdmin || `${protocol}//${hostname}:5176`,
      adminHub: `${protocol}//${hostname}:5173/admin-hub`,
      upskillHub: envUpskillHub || `${protocol}//${hostname}:5177`,
      upskillAdmin: envUpskillAdmin || `${protocol}//${hostname}:5180`,
      electra: envElectra || `${protocol}//${hostname}:5178`,
      electraAdmin: envElectraAdmin || `${protocol}//${hostname}:5179`
    };
  }

  // Fallback to unified relative paths on preview platforms (e.g. *.vercel.app),
  // raw IP addresses, single-label hosts, or when explicitly forced via VITE_ROUTING_MODE=path.
  const isIpAddress = /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);
  const usePathRouting =
    routingMode === 'path' ||
    isLocal ||
    isIpAddress ||
    !hostname.includes('.') ||
    isPreviewHostname(hostname);

  if (usePathRouting) {
    return {
      website: envWebsite || '/',
      portal: envPortal || '/portal',
      websiteAdmin: envWebAdmin || '/admin',
      portalAdmin: envPortalAdmin || '/portal-admin',
      adminHub: '/admin-hub',
      upskillHub: envUpskillHub || '/upskill-hub',
      upskillAdmin: envUpskillAdmin || '/upskill-admin',
      electra: envElectra || '/electra',
      electraAdmin: envElectraAdmin || '/electra-admin'
    };
  }

  // Dynamic subdomain routing for any custom domain (zero hardcoded domain names)
  const rootDomain = extractRootDomain(hostname);
  const portSuffix = port && port !== '80' && port !== '443' ? `:${port}` : '';
  const buildOrigin = (sub) => `${protocol}//${sub ? `${sub}.` : ''}${rootDomain}${portSuffix}`;

  const websiteUrl = envWebsite || buildOrigin('');

  return {
    website: websiteUrl,
    portal: envPortal || buildOrigin(APP_SUBDOMAINS.portal),
    websiteAdmin: envWebAdmin || buildOrigin(APP_SUBDOMAINS.websiteAdmin),
    portalAdmin: envPortalAdmin || buildOrigin(APP_SUBDOMAINS.portalAdmin),
    adminHub: `${websiteUrl.replace(/\/+$/, '')}/admin-hub`,
    upskillHub: envUpskillHub || buildOrigin(APP_SUBDOMAINS.upskillHub),
    upskillAdmin: envUpskillAdmin || buildOrigin(APP_SUBDOMAINS.upskillAdmin),
    electra: envElectra || buildOrigin(APP_SUBDOMAINS.electra),
    electraAdmin: envElectraAdmin || buildOrigin(APP_SUBDOMAINS.electraAdmin)
  };
}

/**
 * Server-side helper: derives all app URLs dynamically from an origin or host string
 * (e.g. req.headers.origin, req.headers.host, or PUBLIC_SITE_URL).
 */
export function resolveAppUrlsForOrigin(originOrHost, env = {}) {
  const raw = String(originOrHost || '').trim();
  if (!raw) {
    return resolveAppUrlsForLocation(null, env);
  }
  try {
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const parsed = new URL(normalized);
    return resolveAppUrlsForLocation(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port
      },
      env
    );
  } catch {
    return resolveAppUrlsForLocation(null, env);
  }
}

export function getAppUrls() {
  const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};
  if (typeof window === 'undefined') {
    return resolveAppUrlsForLocation(null, env);
  }
  return resolveAppUrlsForLocation(window.location, env);
}
