/**
 * MPEG-TS keyframe extraction — pulls the first H.264 keyframe (IDR access
 * unit, with its SPS/PPS) out of one HLS .ts segment, so the popup can
 * decode a single frame with WebCodecs for the card thumbnail. Chrome can't
 * play MPEG-TS in a <video>, and this avoids transmuxing the whole segment.
 *
 * Inventing Fire with AI — by Rich Crane
 */

const PACKET = 188;
const SYNC = 0x47;
const STREAM_TYPE_H264 = 0x1b;

/**
 * @param {ArrayBuffer|Uint8Array} input — one (decrypted) MPEG-TS segment
 * @returns {{ codec: string, data: Uint8Array } | null} the keyframe in
 *   Annex B form and its WebCodecs codec string; null when the segment has
 *   no H.264 video (e.g. HEVC or audio-only) or no keyframe.
 */
export function extractTsKeyframe(input) {
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
  const start = findSync(u8);
  if (start < 0) return null;

  let pmtPid = -1;
  let videoPid = -1;
  let pes = null; // chunks of the PES being collected
  let sps = null;
  let pps = null;

  for (let pos = start; pos + PACKET <= u8.length; pos += PACKET) {
    if (u8[pos] !== SYNC) break;
    const pusi = (u8[pos + 1] & 0x40) !== 0;
    const pid = ((u8[pos + 1] & 0x1f) << 8) | u8[pos + 2];
    const afc = (u8[pos + 3] >> 4) & 3;
    let off = pos + 4;
    if (afc & 2) off += 1 + u8[pos + 4];
    if (!(afc & 1) || off >= pos + PACKET) continue;
    const payload = u8.subarray(off, pos + PACKET);

    if (pid === 0 && pusi && pmtPid < 0) {
      pmtPid = parsePat(payload);
    } else if (pid === pmtPid && pusi && videoPid < 0) {
      videoPid = parsePmt(payload);
      if (videoPid === null) return null; // no H.264 track
    } else if (pid === videoPid) {
      if (pusi && pes) {
        const found = keyframeIn(concat(pes), sps, pps);
        if (found.result) return found.result;
        ({ sps, pps } = found);
      }
      if (pusi) pes = [];
      if (pes) pes.push(payload);
    }
  }
  if (pes) return keyframeIn(concat(pes), sps, pps).result;
  return null;
}

/** "avc1.PPCCLL" for an SPS NAL unit (header byte included). */
export function avcCodecString(spsNal) {
  const hex = (b) => b.toString(16).padStart(2, '0');
  return `avc1.${hex(spsNal[1])}${hex(spsNal[2])}${hex(spsNal[3])}`;
}

// ── Internals ───────────────────────────────────────────────────────

function findSync(u8) {
  for (let i = 0; i < Math.min(PACKET, u8.length); i++) {
    if (u8[i] === SYNC && (i + PACKET >= u8.length || u8[i + PACKET] === SYNC)) return i;
  }
  return -1;
}

/** PMT PID of the first program in a PAT section, or -1. */
function parsePat(payload) {
  const s = payload.subarray(1 + payload[0]);
  if (s[0] !== 0x00 || s.length < 12) return -1;
  const end = Math.min(3 + (((s[1] & 0x0f) << 8) | s[2]) - 4, s.length);
  for (let i = 8; i + 4 <= end; i += 4) {
    const program = (s[i] << 8) | s[i + 1];
    if (program !== 0) return ((s[i + 2] & 0x1f) << 8) | s[i + 3];
  }
  return -1;
}

/** PID of the H.264 stream in a PMT section; null when there is none. */
function parsePmt(payload) {
  const s = payload.subarray(1 + payload[0]);
  if (s[0] !== 0x02 || s.length < 12) return -1;
  const end = Math.min(3 + (((s[1] & 0x0f) << 8) | s[2]) - 4, s.length);
  let i = 12 + (((s[10] & 0x0f) << 8) | s[11]);
  while (i + 5 <= end) {
    const type = s[i];
    const pid = ((s[i + 1] & 0x1f) << 8) | s[i + 2];
    if (type === STREAM_TYPE_H264) return pid;
    i += 5 + (((s[i + 3] & 0x0f) << 8) | s[i + 4]);
  }
  return null;
}

/**
 * Look for an IDR slice in one video PES packet. SPS/PPS seen here (or in
 * an earlier PES) are carried along, since the decoder needs them first.
 */
function keyframeIn(pesBytes, sps, pps) {
  if (pesBytes.length < 9 || pesBytes[0] !== 0 || pesBytes[1] !== 0 || pesBytes[2] !== 1) {
    return { result: null, sps, pps };
  }
  const es = pesBytes.subarray(9 + pesBytes[8]);
  const nals = splitAnnexB(es);
  let idr = false;
  for (const nal of nals) {
    const type = nal[0] & 0x1f;
    if (type === 7) sps = nal;
    else if (type === 8) pps = nal;
    else if (type === 5) idr = true;
  }
  if (!idr || !sps || !pps) return { result: null, sps, pps };

  // The access unit as sent, with parameter sets put in front when the
  // encoder only sent them in an earlier PES.
  const parts = [];
  if (!nals.includes(sps)) parts.push(sps);
  if (!nals.includes(pps)) parts.push(pps);
  parts.push(...nals.filter(n => (n[0] & 0x1f) !== 9)); // drop access-unit delimiters
  return { result: { codec: avcCodecString(sps), data: toAnnexB(parts) }, sps, pps };
}

/** NAL units (without start codes) of an Annex B byte stream. */
function splitAnnexB(u8) {
  const starts = [];
  for (let i = 0; i + 3 <= u8.length; i++) {
    if (u8[i] === 0 && u8[i + 1] === 0 && u8[i + 2] === 1) {
      starts.push(i + 3);
      i += 2;
    }
  }
  return starts.map((s, k) => {
    let end = k + 1 < starts.length ? starts[k + 1] - 3 : u8.length;
    while (end > s && u8[end - 1] === 0) end--; // trailing zero of a 4-byte start code
    return u8.subarray(s, end);
  }).filter(n => n.length);
}

function toAnnexB(nals) {
  const out = new Uint8Array(nals.reduce((n, nal) => n + 4 + nal.length, 0));
  let pos = 0;
  for (const nal of nals) {
    out.set([0, 0, 0, 1], pos);
    out.set(nal, pos + 4);
    pos += 4 + nal.length;
  }
  return out;
}

function concat(chunks) {
  if (chunks.length === 1) return chunks[0];
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let pos = 0;
  for (const c of chunks) { out.set(c, pos); pos += c.length; }
  return out;
}
