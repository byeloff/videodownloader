import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';

const origin = 'https://cdn.example';
const VIDEO_PID = 0x100;
const PMT_PID = 0x1000;

// ── Minimal MPEG-TS builder ─────────────────────────────────────────

/** One 188-byte packet; short payloads are padded with adaptation stuffing. */
function packet(pid, pusi, payload) {
  const out = new Uint8Array(188).fill(0xff);
  out[0] = 0x47;
  out[1] = (pusi ? 0x40 : 0) | (pid >> 8);
  out[2] = pid & 0xff;
  if (payload.length >= 184) {
    out[3] = 0x10;
    out.set(payload.subarray(0, 184), 4);
  } else {
    const afLength = 183 - payload.length;
    out[3] = 0x30;
    out[4] = afLength;
    if (afLength > 0) out[5] = 0x00;
    out.set(payload, 5 + afLength);
  }
  return out;
}

/** A PES split over as many packets as it needs. */
function pesPackets(pid, es) {
  const header = [0, 0, 1, 0xe0, 0, 0, 0x80, 0x80, 5, 0x21, 0, 1, 0, 1];
  const pes = Uint8Array.from([...header, ...es]);
  const packets = [];
  for (let pos = 0; pos < pes.length; pos += 184) {
    packets.push(packet(pid, pos === 0, pes.subarray(pos, pos + 184)));
  }
  return packets;
}

const startCode = [0, 0, 0, 1];
const AUD = [0x09, 0xf0];
const SPS = [0x67, 0x64, 0x00, 0x28, 0xac, 0xd9, 0x40];
const PPS = [0x68, 0xeb, 0xe3, 0xcb];
const IDR = [0x65, 0x88, 0x84, ...Array.from({ length: 300 }, (_, i) => (i % 250) + 1)];
const SLICE = [0x41, 0x9a, 0x02];

function tsSegment() {
  const pat = packet(0, true, Uint8Array.from([0, 0x00, 0xb0, 13, 0, 1, 0xc1, 0, 0, 0, 1, 0xe0 | (PMT_PID >> 8), PMT_PID & 0xff, 0, 0, 0, 0]));
  const pmt = packet(PMT_PID, true, Uint8Array.from([0, 0x02, 0xb0, 18, 0, 1, 0xc1, 0, 0, 0xe1, 0x00, 0xf0, 0x00,
    0x1b, 0xe0 | (VIDEO_PID >> 8), VIDEO_PID & 0xff, 0xf0, 0x00, 0, 0, 0, 0]));
  const keyframe = pesPackets(VIDEO_PID, [...startCode, ...AUD, ...startCode, ...SPS, ...startCode, ...PPS, 0, 0, 1, ...IDR]);
  const next = pesPackets(VIDEO_PID, [...startCode, ...AUD, ...startCode, ...SLICE]);
  const parts = [pat, pmt, ...keyframe, ...next];
  const out = new Uint8Array(parts.length * 188);
  parts.forEach((p, i) => out.set(p, i * 188));
  return out;
}

const annexB = (...nals) => Uint8Array.from(nals.flatMap(n => [...startCode, ...n]));

test('keyframe extraction returns the IDR access unit with its parameter sets', async () => {
  const h = await harness();
  const { extractTsKeyframe } = await h.utils('ts-keyframe');
  const result = extractTsKeyframe(tsSegment());
  assert.equal(result.codec, 'avc1.640028');
  assert.deepEqual([...result.data], [...annexB(SPS, PPS, IDR)]);
});

test('keyframe extraction gives null for a segment without H.264', async () => {
  const h = await harness();
  const { extractTsKeyframe } = await h.utils('ts-keyframe');
  assert.equal(extractTsKeyframe(new Uint8Array(188 * 3)), null);
  const audioOnly = tsSegment();
  const pmtPayload = 188 + 5 + (183 - 22); // second packet, after its stuffing
  audioOnly[pmtPayload + 13] = 0x0f; // PMT stream type → AAC
  assert.equal(extractTsKeyframe(audioOnly), null);
});

// ── Worker previews ─────────────────────────────────────────────────

function playlist(name, durations) {
  return '#EXTM3U\n#EXT-X-TARGETDURATION:6\n'
    + durations.map((d, i) => `#EXTINF:${d},\n${name}-${i}.ts\n`).join('')
    + '#EXT-X-ENDLIST\n';
}

test('the same video under different signed URLs gets one identity and one segment fetch', async () => {
  const h = await harness();
  const segment = tsSegment();
  const body = playlist('clip', [6.006, 6.006, 3.42]);
  const urls = [`${origin}/clip.m3u8?token=a`, `${origin}/clip.m3u8?token=b`];
  for (const url of urls) h.routes.set(url, body);
  for (let i = 0; i < 3; i++) h.routes.set(`${origin}/clip-${i}.ts`, segment);
  const other = `${origin}/other.m3u8`;
  h.routes.set(other, playlist('other', [6.006, 4.1]));
  h.routes.set(`${origin}/other-0.ts`, segment);
  h.routes.set(`${origin}/other-1.ts`, segment);

  const [a, b, c] = await Promise.all([...urls, other].map(url =>
    h.dispatch({ action: 'previewStream', url, streamType: 'hls', tabId: 7 })));

  assert.ok(a.key);
  assert.equal(a.key, b.key);
  assert.notEqual(a.key, c.key);
  assert.equal(a.duration, 15.432);
  assert.equal(a.frame.type, 'h264');
  assert.equal(a.frame.codec, 'avc1.640028');
  assert.deepEqual([...Buffer.from(a.frame.data, 'base64')], [...annexB(SPS, PPS, IDR)]);
  // Only one of the two duplicates fetched a segment.
  assert.equal(h.requests.filter(r => r.url?.startsWith(`${origin}/clip-`)).length, 1);
});

test('a master playlist is previewed from its smallest variant', async () => {
  const h = await harness();
  const master = `${origin}/master.m3u8`;
  h.routes.set(master, '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=4000000,RESOLUTION=1920x1080\nhigh.m3u8\n'
    + '#EXT-X-STREAM-INF:BANDWIDTH=400000,RESOLUTION=320x180\nlow.m3u8\n');
  h.routes.set(`${origin}/low.m3u8`, playlist('low', [5, 5.5]));
  h.routes.set(`${origin}/low-0.ts`, tsSegment());
  const preview = await h.dispatch({ action: 'previewStream', url: master, streamType: 'hls', tabId: 7 });
  assert.equal(preview.duration, 10.5);
  assert.equal(preview.frame.type, 'h264');
  assert.ok(!h.requests.some(r => r.url === `${origin}/high.m3u8`));
});

test('a stream that cannot be read gives an empty preview instead of an error', async () => {
  const h = await harness();
  const preview = await h.dispatch({ action: 'previewStream', url: `${origin}/gone.m3u8`, streamType: 'hls', tabId: 7 });
  assert.deepEqual({ ...preview }, { key: null, duration: null, frame: null });
});
