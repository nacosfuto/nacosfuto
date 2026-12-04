/**
 * @file scripts/generateSeoPages.js
 * Generates crawler-ready pre-rendered HTML snapshots for static routes across
 * all public platforms (Website, ELECTRA, Upskill Hub, Student Portal) as well
 * as noindex HTML snapshots for private/authenticated routes, plus sitemap.xml
 * and robots.txt in the unified dist directory.
 */

import fs from 'fs';
import path from 'path';
import {
  WEBSITE_ROUTES,
  ELECTRA_ROUTES,
  UPSKILL_ROUTES,
  PORTAL_ROUTES,
  resolveWebsiteSeo,
  resolveElectraSeo,
  resolveUpskillSeo,
  resolvePortalSeo,
  generateSitemapXml,
  generateRobotsTxt
} from '../packages/config/seo.js';

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function replaceOrInsertMeta(html, attrName, attrValue, content) {
  if (!content) return html;
  const escaped = escapeHtml(content);
  const tag = `<meta ${attrName}="${attrValue}" content="${escaped}" />`;
  const regex = new RegExp(`<meta\\s+${attrName}=["']${attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`, 'i');
  if (regex.test(html)) {
    return html.replace(regex, tag);
  }
  return html.replace(/<\/head>/i, `    ${tag}\n  </head>`);
}

export function injectSeoIntoHtml(baseHtml, seo, headingText = '') {
  let result = baseHtml;

  const safeTitle = escapeHtml(seo.title);
  result = result.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);

  result = replaceOrInsertMeta(result, 'name', 'title', seo.title);
  result = replaceOrInsertMeta(result, 'name', 'description', seo.description);
  if (seo.keywords) {
    result = replaceOrInsertMeta(result, 'name', 'keywords', seo.keywords);
  }
  result = replaceOrInsertMeta(result, 'name', 'robots', seo.robots);
  result = replaceOrInsertMeta(result, 'name', 'googlebot', seo.robots);

  // Canonical
  const canonicalTag = `<link rel="canonical" href="${escapeHtml(seo.canonicalUrl)}" />`;
  if (/<link\s+rel=["']canonical["'][^>]*>/i.test(result)) {
    result = result.replace(/<link\s+rel=["']canonical["'][^>]*>/i, canonicalTag);
  } else {
    result = result.replace(/<\/head>/i, `    ${canonicalTag}\n  </head>`);
  }

  // Open Graph
  result = replaceOrInsertMeta(result, 'property', 'og:type', seo.ogType || 'website');
  result = replaceOrInsertMeta(result, 'property', 'og:site_name', seo.ogSiteName);
  result = replaceOrInsertMeta(result, 'property', 'og:title', seo.title);
  result = replaceOrInsertMeta(result, 'property', 'og:description', seo.description);
  result = replaceOrInsertMeta(result, 'property', 'og:url', seo.canonicalUrl);
  result = replaceOrInsertMeta(result, 'property', 'og:image', seo.image);
  if (seo.imageAlt) {
    result = replaceOrInsertMeta(result, 'property', 'og:image:alt', seo.imageAlt);
  }

  // Twitter / X
  result = replaceOrInsertMeta(result, 'name', 'twitter:card', 'summary_large_image');
  result = replaceOrInsertMeta(result, 'name', 'twitter:title', seo.title);
  result = replaceOrInsertMeta(result, 'name', 'twitter:description', seo.description);
  result = replaceOrInsertMeta(result, 'name', 'twitter:url', seo.canonicalUrl);
  result = replaceOrInsertMeta(result, 'name', 'twitter:image', seo.image);
  if (seo.imageAlt) {
    result = replaceOrInsertMeta(result, 'name', 'twitter:image:alt', seo.imageAlt);
  }

  // Structured Data (replace existing script or remove if null)
  const ldRegex = /<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi;
  if (seo.structuredData) {
    const ldTag = `<script type="application/ld+json" data-nacos-seo="true">\n${JSON.stringify(seo.structuredData, null, 2)}\n    </script>`;
    if (ldRegex.test(result)) {
      let replaced = false;
      result = result.replace(ldRegex, () => {
        if (replaced) return '';
        replaced = true;
        return ldTag;
      });
    } else {
      result = result.replace(/<\/head>/i, `    ${ldTag}\n  </head>`);
    }
  } else {
    result = result.replace(ldRegex, '');
  }

  // Crawler-friendly <noscript> summary
  if (/<noscript>[\s\S]*?<\/noscript>/i.test(result)) {
    const h1Text = escapeHtml(headingText || seo.title.split('|')[0].trim());
    const noscriptHtml = `<noscript>
      <div style="padding: 24px; font-family: sans-serif; max-width: 760px; margin: 0 auto; line-height: 1.6;">
        <h1>${h1Text}</h1>
        <p>${escapeHtml(seo.description)}</p>
        <p><a href="/">NACOS FUTO Home</a> | <a href="/portal">Student Portal</a> | <a href="/upskill-hub">Upskill</a> | <a href="/electra">Electoral</a></p>
      </div>
    </noscript>`;
    result = result.replace(/<noscript>[\s\S]*?<\/noscript>/i, noscriptHtml);
  }

  return result;
}

export function generateDistSeoArtifacts(targetDist) {
  const seoDir = path.join(targetDist, 'seo-pages');
  fs.mkdirSync(seoDir, { recursive: true });

  // 1. Authoritative sitemap.xml & robots.txt
  fs.writeFileSync(path.join(targetDist, 'sitemap.xml'), generateSitemapXml(), 'utf8');
  fs.writeFileSync(path.join(targetDist, 'robots.txt'), generateRobotsTxt(), 'utf8');

  let generatedCount = 0;

  const writeSnapshot = (baseHtmlPath, outputRelPath, seo) => {
    if (!fs.existsSync(baseHtmlPath)) return;
    const baseHtml = fs.readFileSync(baseHtmlPath, 'utf8');
    const rendered = injectSeoIntoHtml(baseHtml, seo);
    const outPath = path.join(seoDir, outputRelPath);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, rendered, 'utf8');
    generatedCount += 1;
  };

  const websiteIndex = path.join(targetDist, 'index.html');
  const electraIndex = path.join(targetDist, 'electra', 'index.html');
  const upskillIndex = path.join(targetDist, 'upskill-hub', 'index.html');
  const portalIndex = path.join(targetDist, 'portal', 'index.html');

  // Website static routes (excluding / and /hackathons/the-agentic-build which already has hackathon.html)
  for (const routePath of Object.keys(WEBSITE_ROUTES)) {
    if (routePath === '/') continue;
    const slug = routePath.replace(/^\//, '').replace(/\//g, '--');
    writeSnapshot(websiteIndex, path.join('website', `${slug}.html`), resolveWebsiteSeo(routePath));
  }
  // Noindex snapshots for private website gateways & thin placeholder pages
  writeSnapshot(websiteIndex, path.join('website', 'admin-hub.html'), resolveWebsiteSeo('/admin-hub'));
  writeSnapshot(websiteIndex, path.join('website', 'verify-id.html'), resolveWebsiteSeo('/verify/id/check'));
  writeSnapshot(websiteIndex, path.join('website', 'placeholder.html'), resolveWebsiteSeo('/admission-portal'));

  // Electra static routes
  for (const routePath of Object.keys(ELECTRA_ROUTES)) {
    if (routePath === '/electra') continue;
    const slug = routePath.replace(/^\/electra\//, '').replace(/\//g, '--');
    writeSnapshot(electraIndex, path.join('electra', `${slug}.html`), resolveElectraSeo(routePath));
  }
  writeSnapshot(electraIndex, path.join('electra', 'vote.html'), resolveElectraSeo('/electra/vote'));

  // Upskill static routes
  for (const routePath of Object.keys(UPSKILL_ROUTES)) {
    if (routePath === '/upskill-hub') continue;
    const slug = routePath.replace(/^\/upskill-hub\//, '').replace(/\//g, '--');
    writeSnapshot(upskillIndex, path.join('upskill', `${slug}.html`), resolveUpskillSeo(routePath));
  }
  writeSnapshot(upskillIndex, path.join('upskill', 'private.html'), resolveUpskillSeo('/upskill-hub/my-learning'));

  // Portal static routes
  for (const routePath of Object.keys(PORTAL_ROUTES)) {
    if (routePath === '/portal') continue;
    const slug = routePath.replace(/^\/portal\//, '').replace(/\//g, '--');
    writeSnapshot(portalIndex, path.join('portal', `${slug}.html`), resolvePortalSeo(routePath));
  }
  // Portal private routes noindex HTML snapshot
  writeSnapshot(portalIndex, path.join('portal', 'private.html'), resolvePortalSeo('/portal/dashboard'));

  console.log(`[seo-prerender] Generated ${generatedCount} pre-rendered SEO HTML pages + sitemap.xml + robots.txt`);
}
