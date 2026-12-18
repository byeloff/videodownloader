/**
 * Stream previews for the popup cards: an identity for each HLS/DASH stream
 * (so the same video found under several manifest URLs shows once), its
 * running time, and one small encoded frame to use as the thumbnail.
 *
 * Fetches only from the stream's own host: the manifest (which the popup's
 * quality list fetches anyway) and one low-quality segment.
 *
 * Inventing Fire with AI — by Rich Crane
 */

import {
  parseMasterPlaylist, parseMediaPlaylistDetailed, isMasterPlaylist,
  withQueryFallback,
} from '../utils/hls-parser.js';
import { parseMpd } from '../utils/dash-parser.js';
import { fetchWithStrategy, fetchTextWithStrategy } from '../utils/fetch-strategy.js';
import { importAesKey, decryptSegment, ivFromHex, ivFromSequenceNumber } from '../utils/aes-decrypt.js';
import { extractTsKeyframe } from '../utils/ts-keyframe.js';

const MAX_PARALLEL = 3;
const MAX_CACHED = 300;
/** Frame from ~10% into the video, at most this far in (seconds). */
const FRAME_AT_MAX = 20;

/** sourceUrl → Promise<Preview> */
const byUrl = new Map();
/** stream identity → Promise<frame|null>, so duplicates fetch one segment */
const framesByKey = new Map();

let running = 0;
const waiting = [];

/**
 * @typedef {Object} Preview
 * @property {string|null} key       — same value for the same video
 * @property {number|null} duration  — seconds
 * @property {{ type: 'h264', codec: string, data: string } | { type: 'mp4', data: string } | null} frame
 *           data is base64: an H.264 keyframe (Annex B), or init + one fMP4 segment
 */

/**
 * @param {{ url: string, streamType: 'hls'|'dash', tabId: number|null, frameId: number|null,
 *           authHeaders?: object, authOrigin?: string|null }} req
 * @returns {Promise<Preview>}
 */
export function previewStream(req) {
  if (!byUrl.has(req.url)) {
    if (byUrl.size >= MAX_CACHED) byUrl.delete(byUrl.keys().next().value);
    const promise = limited(() => buildPreview(req)).catch(() => ({ key: null, duration: null, frame: null }));
    byUrl.set(req.url, promise);
  }
  return byUrl.get(req.url);
}

async function limited(task) {
  if (running >= MAX_PARALLEL) await new Promise(resolve => waiting.push(resolve));
  running++;
  try {
    return await task();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

async function buildPreview(req) {
  const ctx = {
    tabId: req.tabId ?? null,
    frameId: req.frameId ?? null,
    authHeaders: req.authHeaders || {},
    authOrigin: req.authOrigin || null,
  };
  const plan = req.streamType === 'dash' ? await planDash(req.url, ctx) : await planHls(req.url, ctx);
  if (!plan) return { key: null, duration: null, frame: null };

  if (!framesByKey.has(plan.key)) {
    if (framesByKey.size >= MAX_CACHED) framesByKey.delete(framesByKey.keys().next().value);
    framesByKey.set(plan.key, plan.fetchFrame ? plan.fetchFrame().catch(() => null) : Promise.resolve(null));
  }
  return { key: plan.key, duration: plan.duration, frame: await framesByKey.get(plan.key) };
}

// ── HLS ─────────────────────────────────────────────────────────────

async function planHls(url, ctx) {
  let mediaUrl = url;
  let body = await fetchTextWithStrategy(url, 'manifest', ctx);
  if (isMasterPlaylist(body)) {
    // The smallest variant: same frames, smallest segment to fetch.
    const variants = parseMasterPlaylist(body, url);
    if (!variants.length) return null;
    const smallest = variants.reduce((a, b) => ((b.bandwidth || Infinity) < (a.bandwidth || Infinity) ? b : a));
    mediaUrl = smallest.url;
    body = await fetchTextWithStrategy(mediaUrl, 'manifest', ctx);
  }

  const playlist = parseMediaPlaylistDetailed(body, mediaUrl);
  const { segments } = playlist;
  if (!segments.length || playlist.isLive) return null;

  const durations = segments.map(s => s.duration);
  const key = streamKey('hls', segments.map(s => s.url), durations);
  const segment = segments[frameSegmentIndex(durations)];
  const usable = !playlist.hasDrm && (!segment.key || segment.key.method === 'AES-128');

  return {
    key,
    duration: playlist.totalDuration || null,
    fetchFrame: usable ? async () => {
      const data = await fetchSegment(segment, ctx);
      if (segment.map) {
        const init = await fetchSegment({ ...segment.map, sequence: segment.sequence }, ctx);
        return { type: 'mp4', data: toBase64(join(init, data)) };
      }
      const keyframe = extractTsKeyframe(data);
      return keyframe ? { type: 'h264', codec: keyframe.codec, data: toBase64(keyframe.data) } : null;
    } : null,
  };
}

async function fetchSegment(spec, ctx) {
  const fetchOne = (u) => fetchWithStrategy(u, 'segment', spec.range ? { ...ctx, range: spec.range } : ctx);
  let data;
  try {
    data = await fetchOne(spec.url);
  } catch (err) {
    if (!spec.fallbackUrl) throw err;
    data = await fetchOne(spec.fallbackUrl);
  }
  data = new Uint8Array(data);
  if (spec.range) data = clampToRange(data, spec.range);
  if (spec.key?.method === 'AES-128' && spec.key.uri) {
    let raw;
    try {
      raw = await fetchWithStrategy(spec.key.uri, 'key', ctx);
    } catch (err) {
      if (!spec.key.fallbackUri) throw err;
      raw = await fetchWithStrategy(spec.key.fallbackUri, 'key', ctx);
    }
    const iv = spec.key.iv ? ivFromHex(spec.key.iv) : ivFromSequenceNumber(spec.sequence);
    data = new Uint8Array(await decryptSegment(data, await importAesKey(raw), iv));
  }
  return data;
}

/** A server that ignores Range sends the whole file: keep the asked part. */
function clampToRange(data, range) {
  const m = /bytes=(\d+)-(\d+)/.exec(range);
  if (!m) return data;
  const length = Number(m[2]) - Number(m[1]) + 1;
  if (data.byteLength <= length) return data;
  return data.subarray(Number(m[1]), Number(m[2]) + 1);
}

// ── DASH ────────────────────────────────────────────────────────────

async function planDash(url, ctx) {
  const mpd = parseMpd(await fetchTextWithStrategy(url, 'manifest', ctx), url);
  const reps = mpd.video.filter(r => !r.hasDrm);
  if (!reps.length) return null;
  const rep = reps[reps.length - 1]; // lowest bitrate
  const duration = mpd.periods.reduce((sum, p) => sum + (p.duration || 0), 0) || null;
  // Only real segment lists: a single-file representation is the whole video.
  const segmentUrls = rep.segmentUrls || [];
  const key = streamKey('dash', segmentUrls, [duration || 0]);
  if (segmentUrls.length < 2 || !rep.initUrl) return { key, duration, fetchFrame: null };

  const at = duration ? Math.min(Math.floor(segmentUrls.length * Math.min(0.1, FRAME_AT_MAX / duration)), segmentUrls.length - 1) : 0;
  return {
    key,
    duration,
    fetchFrame: async () => {
      const init = await fetchSegment({ ...withQueryFallback(rep.initUrl, url) }, ctx);
      const data = await fetchSegment({ ...withQueryFallback(segmentUrls[at], url) }, ctx);
      return { type: 'mp4', data: toBase64(join(init, data)) };
    },
  };
}

// ── Helpers ─────────────────────────────────────────────────────────

/**
 * Identity of a video independent of its (often signed, short-lived)
 * manifest URL: host, segment count and exact running time. When every
 * duration is a whole number (old encoders round EXTINF), two different
 * clips could match, so the first segment's path is added.
 */
function streamKey(kind, urls, durations) {
  const total = durations.reduce((a, b) => a + b, 0);
  let host = '';
  try { host = new URL(urls[0]).host; } catch { /* keep empty */ }
  let key = `${kind}|${host}|${urls.length}|${total.toFixed(3)}`;
  if (durations.every(d => Number.isInteger(d))) {
    try { key += `|${new URL(urls[0]).pathname}`; } catch { /* keep */ }
  }
  return key;
}

function frameSegmentIndex(durations) {
  const total = durations.reduce((a, b) => a + b, 0);
  const target = Math.min(total * 0.1, FRAME_AT_MAX);
  let t = 0;
  for (let i = 0; i < durations.length; i++) {
    if (t + durations[i] > target) return i;
    t += durations[i];
  }
  return 0;
}

function join(a, b) {
  const out = new Uint8Array(a.byteLength + b.byteLength);
  out.set(a, 0);
  out.set(b, a.byteLength);
  return out;
}

function toBase64(u8) {
  if (typeof u8.toBase64 === 'function') return u8.toBase64();
  let bin = '';
  for (let i = 0; i < u8.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}
