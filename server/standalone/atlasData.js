/**
 * Broadband Atlas: serve public/atlas-data/ straight from disk.
 *
 * Vite serves public/ from a file list it builds at startup and keeps up to
 * date through its file watcher. atlas-data is left out of the watcher (tens
 * of thousands of address tiles cost too much memory to watch), so files the
 * pipeline copies in later were unknown to Vite and fell through to the app's
 * index.html. This middleware runs first and reads each request from disk,
 * so a fresh pipeline run shows up on the next page load, no restart needed.
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(
  new URL('../../public/atlas-data/', import.meta.url),
);

const TYPES = Object.freeze({
  '.json': 'application/json; charset=utf-8',
  '.geojson': 'application/geo+json; charset=utf-8',
  '.geojsonl': 'application/x-ndjson; charset=utf-8',
  '.parquet': 'application/vnd.apache.parquet',
});

/**
 * The file a request path names inside `root`, or null when it would leave
 * `root` or has no servable type. Pure, for tests.
 * @param {string} root Absolute directory served.
 * @param {string} url Request path after the /atlas-data mount point.
 */
export function atlasDataFile(root, url) {
  let name;
  try {
    name = decodeURIComponent(String(url).split('?')[0]);
  } catch {
    return null;
  }
  const file = path.resolve(root, `.${path.posix.normalize(`/${name}`)}`);
  const inside = path.relative(root, file);
  if (!inside || inside.startsWith('..') || path.isAbsolute(inside))
    return null;
  return TYPES[path.extname(file).toLowerCase()] ? file : null;
}

export function createAtlasDataHandler(root = ROOT) {
  return async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const file = atlasDataFile(root, req.url);
    if (!file) return next();
    let info;
    try {
      info = await stat(file);
    } catch {
      info = null;
    }
    if (!info?.isFile()) {
      // A missing tile is a 404, not the app page: the layer treats it as empty.
      res.statusCode = 404;
      res.end();
      return;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', TYPES[path.extname(file).toLowerCase()]);
    res.setHeader('Content-Length', info.size);
    res.setHeader('Cache-Control', 'no-cache');
    if (req.method === 'HEAD') return res.end();
    createReadStream(file)
      .on('error', () => res.destroy())
      .pipe(res);
  };
}

/** @returns {import('vite').Plugin} */
export function atlasDataPlugin(root = ROOT) {
  const handler = createAtlasDataHandler(root);
  return {
    name: 'broadband-atlas-data',
    configureServer({ middlewares }) {
      middlewares.use('/atlas-data', handler);
    },
    configurePreviewServer({ middlewares }) {
      middlewares.use('/atlas-data', handler);
    },
  };
}
