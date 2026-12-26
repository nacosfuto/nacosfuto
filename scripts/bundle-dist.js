import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { transformToHackathonHtml } from './generateHackathonHtml.js';
import { generateDistSeoArtifacts } from './generateSeoPages.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const websiteDist = path.join(rootDir, 'apps', 'website', 'dist');
const websiteAdminDist = path.join(rootDir, 'apps', 'website-admin', 'dist');
const portalDist = path.join(rootDir, 'apps', 'portal', 'dist');
const portalAdminDist = path.join(rootDir, 'apps', 'portal-admin', 'dist');
const upskillHubDist = path.join(rootDir, 'apps', 'upskill-hub', 'dist');
const upskillAdminDist = path.join(rootDir, 'apps', 'upskill-admin', 'dist');
const electraDist = path.join(rootDir, 'apps', 'electra', 'dist');
const electraAdminDist = path.join(rootDir, 'apps', 'electra-admin', 'dist');

const targetDist = path.join(rootDir, 'dist');
const targetWebsiteAdminDist = path.join(targetDist, 'admin');
const targetPortalDist = path.join(targetDist, 'portal');
const targetPortalAdminDist = path.join(targetDist, 'portal-admin');
const targetUpskillHubDist = path.join(targetDist, 'upskill-hub');
const targetUpskillAdminDist = path.join(targetDist, 'upskill-admin');
const targetElectraDist = path.join(targetDist, 'electra');
const targetElectraAdminDist = path.join(targetDist, 'electra-admin');
const targetAssetsDist = path.join(targetDist, 'assets');

const requiredDists = [
  ['apps/website/dist', websiteDist],
  ['apps/website-admin/dist', websiteAdminDist],
  ['apps/portal/dist', portalDist],
  ['apps/portal-admin/dist', portalAdminDist],
  ['apps/upskill-hub/dist', upskillHubDist],
  ['apps/upskill-admin/dist', upskillAdminDist],
  ['apps/electra/dist', electraDist],
  ['apps/electra-admin/dist', electraAdminDist]
];
const missingDists = requiredDists.filter(([, dir]) => !fs.existsSync(dir)).map(([label]) => label);
if (missingDists.length > 0) {
  console.error(`[bundle-dist] ERROR: Missing build output(s): ${missingDists.join(', ')}. Aborting bundle to prevent partial deployment.`);
  process.exit(1);
}

console.log('[bundle-dist] Preparing unified root dist directory for all 8 applications...');

// Clean existing root dist if present
if (fs.existsSync(targetDist)) {
  fs.rmSync(targetDist, { recursive: true, force: true });
}

fs.mkdirSync(targetDist, { recursive: true });

// Helper to copy assets to root assets directory as safe fallback
function copyAssetsToRoot(sourceDir, label) {
  const assetsDir = path.join(sourceDir, 'assets');
  if (fs.existsSync(assetsDir)) {
    fs.mkdirSync(targetAssetsDist, { recursive: true });
    fs.cpSync(assetsDir, targetAssetsDist, { recursive: true });
    console.log(`[bundle-dist] Copied ${label} assets to root /assets`);
  }
}

// 1. Copy website dist into root dist
if (fs.existsSync(websiteDist)) {
  console.log('[bundle-dist] 1/5 Copying apps/website/dist -> dist (Main Website)...');
  fs.cpSync(websiteDist, targetDist, { recursive: true });

  const websiteIndex = path.join(websiteDist, 'index.html');
  if (fs.existsSync(websiteIndex)) {
    // Generate authoritative pre-rendered hackathon.html from the main website for crawler previews
    try {
      const rawWebsiteHtml = fs.readFileSync(websiteIndex, 'utf-8');
      const hackathonHtml = transformToHackathonHtml(rawWebsiteHtml);
      fs.writeFileSync(path.join(targetDist, 'hackathon.html'), hackathonHtml, 'utf-8');
      fs.writeFileSync(path.join(targetDist, 'hackathons.html'), hackathonHtml, 'utf-8');
      fs.writeFileSync(path.join(websiteDist, 'hackathon.html'), hackathonHtml, 'utf-8');
      console.log('[bundle-dist] Generated authoritative pre-rendered hackathon.html from website bundle');
    } catch (err) {
      console.warn('[bundle-dist] Warning: Failed to generate hackathon.html for website:', err.message);
    }
  }
} else {
  console.warn('[bundle-dist] Warning: apps/website/dist was not found.');
}

// 2. Copy website admin dist into dist/admin
if (fs.existsSync(websiteAdminDist)) {
  console.log('[bundle-dist] 2/5 Copying apps/website-admin/dist -> dist/admin (Website Admin)...');
  fs.mkdirSync(targetWebsiteAdminDist, { recursive: true });
  fs.cpSync(websiteAdminDist, targetWebsiteAdminDist, { recursive: true });
} else {
  console.warn('[bundle-dist] Warning: apps/website-admin/dist was not found.');
}

// 3. Copy student portal dist into dist/portal
if (fs.existsSync(portalDist)) {
  console.log('[bundle-dist] 3/5 Copying apps/portal/dist -> dist/portal (Student Portal)...');
  fs.mkdirSync(targetPortalDist, { recursive: true });
  fs.cpSync(portalDist, targetPortalDist, { recursive: true });

  const portalIndex = path.join(portalDist, 'index.html');
  if (fs.existsSync(portalIndex)) {
    fs.copyFileSync(portalIndex, path.join(targetDist, 'portal.html'));
  }

  const gatewayRedirect = path.join(portalDist, 'gateway-redirect.html');
  if (fs.existsSync(gatewayRedirect)) {
    fs.copyFileSync(gatewayRedirect, path.join(targetDist, 'gateway-redirect.html'));
  }
} else {
  console.warn('[bundle-dist] Warning: apps/portal/dist was not found.');
}

// 4. Copy portal admin dist into dist/portal-admin
if (fs.existsSync(portalAdminDist)) {
  console.log('[bundle-dist] 4/5 Copying apps/portal-admin/dist -> dist/portal-admin (Portal Admin)...');
  fs.mkdirSync(targetPortalAdminDist, { recursive: true });
  fs.cpSync(portalAdminDist, targetPortalAdminDist, { recursive: true });
} else {
  console.warn('[bundle-dist] Warning: apps/portal-admin/dist was not found.');
}

// 5. Copy upskill hub dist into dist/upskill-hub
if (fs.existsSync(upskillHubDist)) {
  console.log('[bundle-dist] 5/8 Copying apps/upskill-hub/dist -> dist/upskill-hub (Upskill Hub)...');
  fs.mkdirSync(targetUpskillHubDist, { recursive: true });
  fs.cpSync(upskillHubDist, targetUpskillHubDist, { recursive: true });

  const upskillIndex = path.join(upskillHubDist, 'index.html');
  if (fs.existsSync(upskillIndex)) {
    fs.copyFileSync(upskillIndex, path.join(targetDist, 'upskill-hub.html'));
  }
} else {
  console.warn('[bundle-dist] Warning: apps/upskill-hub/dist was not found.');
}

// 6. Copy upskill admin dist into dist/upskill-admin
if (fs.existsSync(upskillAdminDist)) {
  console.log('[bundle-dist] 6/8 Copying apps/upskill-admin/dist -> dist/upskill-admin (Upskill Admin)...');
  fs.mkdirSync(targetUpskillAdminDist, { recursive: true });
  fs.cpSync(upskillAdminDist, targetUpskillAdminDist, { recursive: true });

  const upskillAdminIndex = path.join(upskillAdminDist, 'index.html');
  if (fs.existsSync(upskillAdminIndex)) {
    fs.copyFileSync(upskillAdminIndex, path.join(targetDist, 'upskill-admin.html'));
  }
} else {
  console.warn('[bundle-dist] Warning: apps/upskill-admin/dist was not found.');
}

// 7. Copy electra voter portal dist into dist/electra
if (fs.existsSync(electraDist)) {
  console.log('[bundle-dist] 7/8 Copying apps/electra/dist -> dist/electra (Electra Voter Portal)...');
  fs.mkdirSync(targetElectraDist, { recursive: true });
  fs.cpSync(electraDist, targetElectraDist, { recursive: true });

  const electraIndex = path.join(electraDist, 'index.html');
  if (fs.existsSync(electraIndex)) {
    fs.copyFileSync(electraIndex, path.join(targetDist, 'electra.html'));
  }
} else {
  console.warn('[bundle-dist] Warning: apps/electra/dist was not found.');
}

// 8. Copy electra admin commission dist into dist/electra-admin
if (fs.existsSync(electraAdminDist)) {
  console.log('[bundle-dist] 8/8 Copying apps/electra-admin/dist -> dist/electra-admin (Electra Commission Admin)...');
  fs.mkdirSync(targetElectraAdminDist, { recursive: true });
  fs.cpSync(electraAdminDist, targetElectraAdminDist, { recursive: true });

  const electraAdminIndex = path.join(electraAdminDist, 'index.html');
  if (fs.existsSync(electraAdminIndex)) {
    fs.copyFileSync(electraAdminIndex, path.join(targetDist, 'electra-admin.html'));
  }
} else {
  console.warn('[bundle-dist] Warning: apps/electra-admin/dist was not found.');
}

console.log('[bundle-dist] Successfully assembled unified output directory at ./dist');

try {
  generateDistSeoArtifacts(targetDist);
} catch (seoErr) {
  console.warn('[bundle-dist] Warning: SEO pre-rendering error:', seoErr.message);
}

// Move root dist/index.html -> dist/website.html so Vercel's filesystem check
// does not intercept "/" on subdomains (portal., upskill., electra., admin., etc.)
// before host-based rewrites in vercel.json can run.
const rootIndexPath = path.join(targetDist, 'index.html');
const websiteHtmlPath = path.join(targetDist, 'website.html');
if (fs.existsSync(rootIndexPath)) {
  fs.renameSync(rootIndexPath, websiteHtmlPath);
  console.log('[bundle-dist] Moved dist/index.html -> dist/website.html for clean subdomain host routing');
}
