import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  extractRootDomain,
  resolveAppUrlsForLocation,
  resolveAppUrlsForOrigin
} from '../packages/config/urls.js';

const ROOT = process.cwd();

test('extractRootDomain strips www and all known sub-app prefixes for any domain', () => {
  assert.equal(extractRootDomain('nacosfuto.com.ng'), 'nacosfuto.com.ng');
  assert.equal(extractRootDomain('www.nacosfuto.com.ng'), 'nacosfuto.com.ng');
  assert.equal(extractRootDomain('portal.nacosfuto.com.ng'), 'nacosfuto.com.ng');
  assert.equal(extractRootDomain('upskill.nacosfuto.com.ng'), 'nacosfuto.com.ng');
  assert.equal(extractRootDomain('electra.nacosfuto.com.ng'), 'nacosfuto.com.ng');
  assert.equal(extractRootDomain('admin.nacosfuto.com.ng'), 'nacosfuto.com.ng');
  assert.equal(extractRootDomain('portal-admin.nacosfuto.com.ng'), 'nacosfuto.com.ng');
  assert.equal(extractRootDomain('upskill-admin.nacosfuto.com.ng'), 'nacosfuto.com.ng');
  assert.equal(extractRootDomain('electra-admin.nacosfuto.com.ng'), 'nacosfuto.com.ng');

  // Works automatically if domain changes later
  assert.equal(extractRootDomain('portal.newdomain.org'), 'newdomain.org');
  assert.equal(extractRootDomain('upskill.campus.edu.ng'), 'campus.edu.ng');
});

test('resolveAppUrlsForLocation derives dynamic subdomains on custom domains without hardcoding', () => {
  const fromApex = resolveAppUrlsForLocation({ protocol: 'https:', hostname: 'nacosfuto.com.ng', port: '' });
  assert.deepEqual(fromApex, {
    website: 'https://nacosfuto.com.ng',
    portal: 'https://portal.nacosfuto.com.ng',
    websiteAdmin: 'https://admin.nacosfuto.com.ng',
    portalAdmin: 'https://portal-admin.nacosfuto.com.ng',
    adminHub: 'https://nacosfuto.com.ng/admin-hub',
    upskillHub: 'https://upskill.nacosfuto.com.ng',
    upskillAdmin: 'https://upskill-admin.nacosfuto.com.ng',
    electra: 'https://electra.nacosfuto.com.ng',
    electraAdmin: 'https://electra-admin.nacosfuto.com.ng'
  });

  // Navigating from a sub-app subdomain resolves the exact same sibling URLs
  const fromPortal = resolveAppUrlsForLocation({ protocol: 'https:', hostname: 'portal.nacosfuto.com.ng', port: '' });
  assert.deepEqual(fromPortal, fromApex);

  // Changing to a completely different future domain routes automatically
  const fromFutureDomain = resolveAppUrlsForLocation({ protocol: 'https:', hostname: 'upskill.futurenacos.org', port: '' });
  assert.equal(fromFutureDomain.website, 'https://futurenacos.org');
  assert.equal(fromFutureDomain.portal, 'https://portal.futurenacos.org');
  assert.equal(fromFutureDomain.upskillHub, 'https://upskill.futurenacos.org');
  assert.equal(fromFutureDomain.electra, 'https://electra.futurenacos.org');
  assert.equal(fromFutureDomain.websiteAdmin, 'https://admin.futurenacos.org');
  assert.equal(fromFutureDomain.portalAdmin, 'https://portal-admin.futurenacos.org');
  assert.equal(fromFutureDomain.upskillAdmin, 'https://upskill-admin.futurenacos.org');
  assert.equal(fromFutureDomain.electraAdmin, 'https://electra-admin.futurenacos.org');
});

test('resolveAppUrlsForLocation handles local dev, Vercel previews, and env overrides', () => {
  const localDev = resolveAppUrlsForLocation({ protocol: 'http:', hostname: 'localhost', port: '5173' });
  assert.equal(localDev.portal, 'http://localhost:5174');
  assert.equal(localDev.upskillHub, 'http://localhost:5177');
  assert.equal(localDev.electra, 'http://localhost:5178');

  const vercelPreview = resolveAppUrlsForLocation({ protocol: 'https:', hostname: 'nacosfuto-git-main.vercel.app', port: '' });
  assert.equal(vercelPreview.portal, '/portal');
  assert.equal(vercelPreview.upskillHub, '/upskill-hub');
  assert.equal(vercelPreview.electra, '/electra');

  const withOverride = resolveAppUrlsForLocation(
    { protocol: 'https:', hostname: 'nacosfuto.com.ng', port: '' },
    { VITE_PORTAL_URL: 'https://custom-portal.example.com' }
  );
  assert.equal(withOverride.portal, 'https://custom-portal.example.com');
  assert.equal(withOverride.upskillHub, 'https://upskill.nacosfuto.com.ng');
});

test('resolveAppUrlsForOrigin works server-side for any origin or host', () => {
  const derived = resolveAppUrlsForOrigin('https://admin.example.org');
  assert.equal(derived.website, 'https://example.org');
  assert.equal(derived.portal, 'https://portal.example.org');
  assert.equal(derived.portalAdmin, 'https://portal-admin.example.org');
  assert.equal(derived.electraAdmin, 'https://electra-admin.example.org');
});

test('vercel.json has domain-agnostic host rewrites for all 7 subdomains and guards apex redirects', () => {
  const vercelConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const rewriteHosts = new Set(
    vercelConfig.rewrites
      .flatMap((r) => r.has || [])
      .filter((h) => h.type === 'host')
      .map((h) => h.value)
  );

  for (const hostPattern of [
    '^portal\\..+',
    '^upskill\\..+',
    '^electra\\..+',
    '^admin\\..+',
    '^portal-admin\\..+',
    '^upskill-admin\\..+',
    '^electra-admin\\..+'
  ]) {
    assert.ok(rewriteHosts.has(hostPattern), `Missing host rewrite pattern in vercel.json: ${hostPattern}`);
  }

  for (const removedSource of ['/login', '/dashboard', '/results', '/courses', '/upskill', '/admin-login']) {
    const rule = vercelConfig.redirects.find((r) => r.source === removedSource);
    assert.equal(rule, undefined, `Legacy cross-app redirect for ${removedSource} should be removed`);
  }

  // Root "/" must route to /website.html (not static /index.html) so Vercel's filesystem check
  // never hijacks "/" on subdomains before host-based rewrites run.
  const bundleDist = fs.readFileSync(path.join(ROOT, 'scripts/bundle-dist.js'), 'utf8');
  assert.match(bundleDist, /website\.html/, 'bundle-dist.js must move root index.html to website.html');
  assert.ok(
    vercelConfig.rewrites.some((r) => r.source === '/' && r.destination === '/website.html'),
    'vercel.json must rewrite apex "/" to /website.html'
  );
  for (const [hostPattern, dest] of [
    ['^portal\\..+', '/portal/app.html'],
    ['^upskill\\..+', '/upskill-hub/app.html'],
    ['^electra\\..+', '/electra/app.html'],
    ['^admin\\..+', '/admin/app.html'],
    ['^portal-admin\\..+', '/portal-admin/app.html'],
    ['^upskill-admin\\..+', '/upskill-admin/app.html'],
    ['^electra-admin\\..+', '/electra-admin/app.html']
  ]) {
    assert.ok(
      vercelConfig.rewrites.some(
        (r) => r.source === '/' && r.destination === dest && r.has?.some((h) => h.type === 'host' && h.value === hostPattern)
      ),
      `vercel.json must explicitly rewrite "/" on ${hostPattern} to ${dest}`
    );
  }

  // Legacy path-based rewrites (/portal, /electra, /upskill-hub, /admin, etc.) must NOT exist on the apex domain
  for (const legacyPath of ['/portal', '/electra', '/upskill-hub', '/admin', '/portal-admin', '/upskill-admin', '/electra-admin']) {
    assert.equal(
      vercelConfig.rewrites.some((r) => r.source === legacyPath && !r.has),
      false,
      `Legacy apex rewrite for ${legacyPath} must be removed so it returns 404`
    );
  }
});

test('DesktopNav uses getAppUrls() for Portal CTA instead of hardcoded /portal fallback', () => {
  const desktopNav = fs.readFileSync(path.join(ROOT, 'apps/website/src/components/Nav/DesktopNav.jsx'), 'utf8');
  assert.doesNotMatch(desktopNav, /:\s*["']\/portal["']/, 'DesktopNav must not hardcode "/portal"');
  assert.match(desktopNav, /urls\.portal/, 'DesktopNav must route Portal CTA through getAppUrls().portal');
});

test('Admin session-expiry routes never 404 on admin subdomains or /administration paths', () => {
  const vercelConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));

  // Admin subdomain prefix pass-through rules must only match files with extensions,
  // so SPA routes like /admin/login or /portal-admin/login always rewrite to app.html.
  for (const [prefix, hostPattern, appHtml] of [
    ['/admin', '^admin\\..+', '/admin/app.html'],
    ['/portal-admin', '^portal-admin\\..+', '/portal-admin/app.html'],
    ['/upskill-admin', '^upskill-admin\\..+', '/upskill-admin/app.html'],
    ['/electra-admin', '^electra-admin\\..+', '/electra-admin/app.html']
  ]) {
    const greedyPassThrough = vercelConfig.rewrites.find(
      (r) => r.source === `${prefix}/(.*)` && r.has?.some((h) => h.type === 'host' && h.value === hostPattern)
    );
    assert.equal(greedyPassThrough, undefined, `${hostPattern} must not greedily pass through extensionless ${prefix}/(.*) routes`);

    const spaFallback = vercelConfig.rewrites.find(
      (r) => r.source === '/((?!api/|.*\\.).*)' && r.destination === appHtml && r.has?.some((h) => h.type === 'host' && h.value === hostPattern)
    );
    assert.ok(spaFallback, `${hostPattern} must rewrite all non-file SPA paths to ${appHtml}`);
  }

  // Protected routes must use React Router navigate() instead of prefix-sniffing window.location.pathname.startsWith('/admin')
  const websiteGuard = fs.readFileSync(path.join(ROOT, 'apps/website-admin/src/components/AdminProtectedRoute.jsx'), 'utf8');
  assert.doesNotMatch(websiteGuard, /pathname\.startsWith\(['"]\/admin['"]\)/, 'AdminProtectedRoute must not match /administration via startsWith("/admin")');
  assert.match(websiteGuard, /navigate\(['"]\/login\?reason=session_expired['"]/, 'AdminProtectedRoute must navigate to /login?reason=session_expired');

  const portalGuard = fs.readFileSync(path.join(ROOT, 'apps/portal-admin/src/components/PortalAdminProtectedRoute.jsx'), 'utf8');
  assert.doesNotMatch(portalGuard, /pathname\.startsWith\(['"]\/portal-admin['"]\)/, 'PortalAdminProtectedRoute must not use window.location.href prefix sniffing');
  assert.match(portalGuard, /navigate\(['"]\/login\?reason=session_expired['"]/, 'PortalAdminProtectedRoute must navigate to /login?reason=session_expired');
});
