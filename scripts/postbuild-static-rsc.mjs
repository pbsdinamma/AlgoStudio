import fs from 'node:fs';
import path from 'node:path';

/**
 * Next.js 16 static export writes nested segment RSC payloads under directories
 * like `out/sorting/bubble/__next.sorting/bubble/__PAGE__.txt`, whereas client
 * `<Link>` navigation fetches the flat dot-joined path
 * `/sorting/bubble/__next.sorting.bubble.__PAGE__.txt`.
 *
 * Mirror each nested `__next.*` `.txt` file to its dot-joined sibling so static
 * hosts (GitHub Pages, Netlify, Cloudflare Pages, local static servers) serve
 * both paths cleanly with zero 404s.
 */
const outDir = path.resolve(process.cwd(), 'out');

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name.startsWith('__next.')) {
        mirrorSegmentDir(dir, full, entry.name);
      } else {
        walk(full);
      }
    }
  }
}

function mirrorSegmentDir(parentDir, segDir, prefix) {
  for (const entry of fs.readdirSync(segDir, { withFileTypes: true })) {
    const full = path.join(segDir, entry.name);
    const flatName = `${prefix}.${entry.name}`;
    if (entry.isDirectory()) {
      mirrorSegmentDir(parentDir, full, flatName);
    } else if (entry.name.endsWith('.txt')) {
      const target = path.join(parentDir, flatName);
      if (!fs.existsSync(target)) {
        fs.copyFileSync(full, target);
      }
    }
  }
}

walk(outDir);
