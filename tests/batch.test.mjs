import test from 'node:test';
import assert from 'node:assert/strict';
import { harness } from './harness.mjs';

const origin = 'https://player.example';
const ts = n => Uint8Array.from({ length: 188 }, (_, i) => i === 0 ? 0x47 : n);

/** A one-variant HLS stream; `gate` holds its first segment until released. */
function stream(h, name, gate = null) {
  const playlist = `${origin}/${name}.m3u8`;
  h.routes.set(playlist, `#EXTM3U\n#EXT-X-TARGETDURATION:4\n#EXTINF:4,\n${name}-a.ts\n#EXTINF:3.5,\n${name}-b.ts\n#EXT-X-ENDLIST\n`);
  h.routes.set(`${origin}/${name}-a.ts`, gate ? async () => { await gate; return ts(1); } : ts(1));
  h.routes.set(`${origin}/${name}-b.ts`, ts(2));
  h.record(playlist, 0);
  return playlist;
}

const request = (url, jobId) => ({
  url, sourceUrl: url, masterUrl: url, streamType: 'hls', filename: `${jobId}.ts`, tabId: 7, jobId,
});

const settle = () => new Promise(resolve => setTimeout(resolve, 20));

test('batch queue assembles streams one at a time and keeps going without the popup', async () => {
  const h = await harness();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const first = stream(h, 'first', gate);
  const second = stream(h, 'second');

  const res = await h.dispatch({ action: 'downloadStreamQueue', items: [request(first, 'job1'), request(second, 'job2')] });
  assert.equal(res.queued, 2);
  await settle();

  try {
    // The second stream waits while the first is still assembling.
    assert.ok(!h.requests.some(r => r.url?.startsWith(`${origin}/second`)));
    const { jobs } = await h.dispatch({ action: 'getStreamJobs' });
    assert.deepEqual(Array.from(jobs.filter(j => j.state === 'queued'), j => j.id), ['job2']);
  } finally {
    release();
  }
  await settle();
  await settle();
  assert.deepEqual(h.downloads.map(d => d.filename), ['job1.ts', 'job2.ts']);
});

test('cancelling a queued stream removes it before it starts', async () => {
  const h = await harness();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const first = stream(h, 'first', gate);
  const second = stream(h, 'second');
  await h.dispatch({ action: 'downloadStreamQueue', items: [request(first, 'job1'), request(second, 'job2')] });
  await settle();

  try {
    await h.dispatch({ action: 'cancelStream', jobId: 'job2' });
  } finally {
    release();
  }
  await settle();
  await settle();
  assert.deepEqual(h.downloads.map(d => d.filename), ['job1.ts']);
  assert.ok(!h.requests.some(r => r.url?.startsWith(`${origin}/second`)));
});

test('a failing queued stream reports its error and the queue moves on', async () => {
  const h = await harness();
  const missing = `${origin}/missing.m3u8`; // no route: the fetch fails
  const ok = stream(h, 'ok');
  await h.dispatch({ action: 'downloadStreamQueue', items: [request(missing, 'bad'), request(ok, 'good')] });
  await settle();
  await settle();
  assert.deepEqual(h.downloads.map(d => d.filename), ['good.ts']);
});

test('HLS expansion reports the running time of the playlist', async () => {
  const h = await harness();
  const url = stream(h, 'timed');
  const result = await h.dispatch({ action: 'expandHls', url, tabId: 7 });
  assert.equal(result.duration, 7.5);
});

test('download subfolder is cleaned before it reaches chrome.downloads', async () => {
  const h = await harness();
  h.syncValues.downloadPath = ' /Cursos/../Aula: 1?/ ';
  await h.dispatch({ action: 'download', url: `${origin}/file.mp4`, filename: 'Aula.mp4', tabId: 7 });
  assert.equal(h.downloads[0].filename, 'Cursos/Aula 1/Aula.mp4');
});
