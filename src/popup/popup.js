/**
 * Popup UI — queries content script + background for discovered videos
 * and iframes, renders the list, and manages downloads including
 * stream assembly with pause/resume.
 *
 * Inventing Fire with AI — by Rich Crane
 */

import { formatBytes, qualityLabel, extFromUrl, extFromMime, filenameFromUrl, formatDuration, cleanSubfolder } from '../utils/formats.js';
import { collectPageContext, pickPageTitle, mergeSlides, mergeManifests, safeFilename, isGenericName } from '../utils/page-context.js';
import { isYouTubeUrl, youTubeVideoId, youTubeWatchUrl } from '../utils/youtube.js';

// ── DOM refs ────────────────────────────────────────────────────────

const listEl = document.getElementById('video-list');
const iframeSection = document.getElementById('iframe-section');
const iframeListEl = document.getElementById('iframe-list');
const emptyEl = document.getElementById('empty-state');
const statusEl = document.getElementById('status');
const btnSettings = document.getElementById('btn-settings');
const btnRescan = document.getElementById('btn-rescan');
const slidesSection = document.getElementById('slides-section');
const slidesListEl = document.getElementById('slides-list');
const batchBar = document.getElementById('batch-bar');
const selectAllEl = document.getElementById('select-all');
const btnBatch = document.getElementById('btn-download-selected');
const folderPathEl = document.getElementById('folder-path');
const btnFolder = document.getElementById('btn-folder');
const folderForm = document.getElementById('folder-form');
const folderInput = document.getElementById('folder-input');

/**
 * Cards that can go into "Download all / selected", by itemId.
 * kind: 'direct' | 'stream' | 'iframe' (an embed that is resolved first).
 * @type {Map<string, { kind: string, video?: object, iframe?: object, streamType?: string, li: HTMLElement, tabId: number }>}
 */
const selectable = new Map();

/** Direct files without a poster get a frame preview; capped per popup. */
let previewBudget = 8;

/** "1,2\u00a0MB": pt-BR decimals, value and unit kept on one line. */
function bytesLabel(n) {
  return formatBytes(n).replace('.', ',').replace(' ', '\u00a0');
}

/** Bumped on every scan, so late stream previews don't touch new cards. */
let scanGeneration = 0;
/** The scan's video cards in display order (see assignNames). */
let listedVideos = [];
/** Counts behind the status line ("3 videos, 1 slide deck found"). */
let found = { videos: 0, iframes: 0, slides: 0, duplicates: 0 };

/** Title and slide decks for the active tab (see page-context.js). */
let pageContext = { title: '', slides: [], manifests: [] };

/** Slide URLs already downloaded while this popup is open. */
const downloadedSlides = new Set();

/** @type {Map<number, HTMLElement>} downloadId → progress DOM elements */
const progressElements = new Map();

/** @type {Map<string, HTMLElement>} jobId → stream progress DOM elements */
const streamProgressElements = new Map();

/** @type {Map<string, string>} source URL → card itemId, for reattaching running jobs */
const cardUrls = new Map();

/** Preferred stream height from Settings (0 = highest available). */
async function preferredHeight() {
  try {
    const { defaultQuality } = await chrome.storage.sync.get({ defaultQuality: '' });
    return parseInt(defaultQuality, 10) || 0;
  } catch {
    return 0;
  }
}

// ── Init ────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  // Check if terms have been accepted; redirect to terms page if not
  // Show version from manifest
  const ver = document.getElementById('version');
  if (ver) ver.textContent = 'v' + chrome.runtime.getManifest().version;

  showUpdateBanner();

  // Check if terms have been accepted; redirect to terms page if not
  chrome.storage.local.get({ termsAccepted: false }, (result) => {
    if (!result.termsAccepted) {
      window.location.href = 'terms.html';
      return;
    }
    loadVideos();
  });
  btnSettings.addEventListener('click', () => chrome.runtime.openOptionsPage());
  btnRescan.addEventListener('click', loadVideos);
  initFolder();
  selectAllEl?.addEventListener('change', () => {
    for (const { li } of selectable.values()) {
      const box = li.querySelector('.select-item');
      if (box && !box.disabled) box.checked = selectAllEl.checked;
    }
    updateBatchBar();
  });
  btnBatch?.addEventListener('click', onDownloadSelected);
});

// Listen for progress updates from the service worker.
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === 'downloadProgress') updateProgress(msg);
  if (msg.action === 'streamProgress') updateStreamProgress(msg);
});

// ── Update indicator ────────────────────────────────────────────────

/** Show "Update available" when GitHub has a newer release (see update-check.js). */
async function showUpdateBanner() {
  const banner = document.getElementById('update-banner');
  if (!banner) return;
  try {
    const status = await chrome.runtime.sendMessage({ action: 'getUpdateStatus' });
    if (!status?.available) return;
    banner.textContent = `Nova versão: v${status.latest} (você tem v${status.current}) \u2014 baixar`;
    banner.href = status.url;
    banner.title = 'Abre a página da versão no GitHub';
    banner.classList.remove('hidden');
  } catch { /* worker unavailable: no banner */ }
}

// ── Load & merge videos ─────────────────────────────────────────────

async function loadVideos() {
  const generation = ++scanGeneration;
  statusEl.textContent = 'Procurando vídeos\u2026';
  listEl.innerHTML = '';
  iframeListEl.innerHTML = '';
  iframeSection.classList.add('hidden');
  cardUrls.clear();
  selectable.clear();
  batchBar?.classList.add('hidden');
  slidesListEl.innerHTML = '';
  slidesSection.classList.add('hidden');
  emptyEl.classList.add('hidden');

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    showEmpty('Não dá para ler esta página.');
    return;
  }

  // Gather from content script, network interception, and iframes.
  const [contentResult, networkResult] = await Promise.allSettled([
    getVideosFromAllFrames(tab.id),
    chrome.runtime.sendMessage({ action: 'getNetworkVideos', tabId: tab.id }),
  ]);
  pageContext = await loadPageContext(tab.id);

  const contentVideos = contentResult.status === 'fulfilled' ? contentResult.value?.videos || [] : [];
  const contentIframes = contentResult.status === 'fulfilled' ? contentResult.value?.iframes || [] : [];
  const players = contentResult.status === 'fulfilled' ? contentResult.value?.players || [] : [];
  let networkVideos = networkResult.status === 'fulfilled' ? networkResult.value?.videos || [] : [];

  // Re-register manifests the page already loaded but the worker no longer
  // remembers (it is suspended when idle and reset on extension reload).
  const known = new Set(networkVideos.map(v => v.url));
  const missing = pageContext.manifests.filter(m => !known.has(m.url));
  if (missing.length) {
    try {
      const res = await chrome.runtime.sendMessage({ action: 'registerManifests', tabId: tab.id, manifests: missing });
      networkVideos = res?.videos || networkVideos;
    } catch { /* keep what we have */ }
  }

  // Filter out sub-resources (variant playlists, init segments) that
  // are children of a master manifest — they clutter the UI.
  const SUB_RE = /\/(index|chunklist|media|segment|init|initSection)\d*\.(m3u8|m4i|m4s)(\?|#|$)/i;

  // Deduplicate direct videos by URL.
  const seen = new Set();
  const directVideos = [];
  const capturedTitles = new Map(networkVideos.filter(v => v.titleCaptured).map(v => [v.url, v.title]));
  for (const v of [...contentVideos, ...networkVideos]) {
    if (seen.has(v.url)) continue;
    if (SUB_RE.test(v.url)) continue; // skip sub-resources
    seen.add(v.url);
    directVideos.push(capturedTitles.has(v.url)
      ? { ...v, title: capturedTitles.get(v.url), titleCaptured: true } : v);
  }

  // Deduplicate iframes
  const iframeSeen = new Set();
  const iframes = [];
  for (const iframe of contentIframes) {
    if (iframeSeen.has(iframe.url)) continue;
    iframeSeen.add(iframe.url);
    // Don't show iframes whose URL we already have as a direct video
    if (!seen.has(iframe.url)) iframes.push(iframe);
  }

  // Main streams first, so the session title goes to the real video.
  directVideos.sort((a, b) => Number(isStreamVideo(b)) - Number(isStreamVideo(a)));
  assignNames(directVideos);
  listedVideos = directVideos;
  attachPlayerInfo(directVideos, players);

  const totalCount = directVideos.length + iframes.length;
  const slideCount = pageContext.slides.length;

  if (totalCount === 0 && slideCount === 0) {
    showEmpty();
    return;
  }

  found = { videos: directVideos.length, iframes: iframes.length, slides: slideCount, duplicates: 0 };
  renderStatus();

  if (slideCount > 0) {
    slidesSection.classList.remove('hidden');
    pageContext.slides.forEach((slide, idx) => renderSlideItem(slide, idx, tab.id));
  }

  // Render direct videos
  directVideos.forEach((video, idx) => renderVideoItem(video, idx, tab.id));

  // Render iframe embeds
  if (iframes.length > 0) {
    iframeSection.classList.remove('hidden');
    iframes.forEach((iframe, idx) => renderIframeItem(iframe, idx, tab.id));
  }

  updateBatchBar();
  await attachActiveJobs();
  previewStreams(directVideos, tab.id, generation);
}

function renderStatus() {
  const parts = [];
  const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
  if (found.videos > 0) parts.push(plural(found.videos, 'vídeo', 'vídeos'));
  if (found.iframes > 0) parts.push(plural(found.iframes, 'player incorporado', 'players incorporados'));
  if (found.slides > 0) parts.push(plural(found.slides, 'arquivo de slides', 'arquivos de slides'));
  const total = found.videos + found.iframes + found.slides;
  let text = parts.join(', ') + (total > 1 ? ' encontrados' : ' encontrado');
  if (found.duplicates) text += ` \u00b7 ${plural(found.duplicates, 'duplicado oculto', 'duplicados ocultos')}`;
  statusEl.textContent = text;
}

/**
 * Thumbnail and running time for each card. A file's own <video> gives them
 * directly. An HLS/DASH stream plays from a blob: URL, so there is no URL to
 * match on: it borrows the player's only when its frame has a single
 * player — with several (a chat, a feed) that guess would give every card
 * the same picture. previewStreams() then shows the stream's own frame.
 */
function attachPlayerInfo(videos, players) {
  for (const video of videos) {
    let player = players.find(p => p.src && p.src === video.url);
    if (!player && isStreamVideo(video)) {
      const frameId = video.frameId ?? 0;
      const candidates = players.filter(p => (p.frameId ?? 0) === frameId && (!p.src || p.src.startsWith('blob:')));
      if (candidates.length === 1) player = candidates[0];
    }
    video._thumb = video.poster || player?.poster || player?.frame || null;
    video._duration = video.duration || player?.duration || null;
  }
}

/**
 * Downloads keep running in the service worker after the popup closes.
 * On reopen, reconnect their cards to live progress instead of offering a
 * second download of the same stream.
 */
async function attachActiveJobs() {
  let jobs = [];
  try {
    jobs = (await chrome.runtime.sendMessage({ action: 'getStreamJobs' }))?.jobs || [];
  } catch { return; }
  for (const job of jobs) {
    if (job.state !== 'running' && job.state !== 'paused' && job.state !== 'queued') continue;
    const itemId = cardUrls.get(job.sourceUrl);
    if (!itemId || streamProgressElements.has(job.id)) continue;
    const btn = document.querySelector(`[data-item-id="${itemId}"]`);
    if (!btn) continue;
    lockSelection(itemId);
    if (job.state === 'queued') {
      btn.disabled = true;
      btn.textContent = 'Na fila';
      trackStream(job.id, itemId, btn, { pausable: false, queued: true });
      setProgressText(itemId, 'Aguardando na fila\u2026');
      continue;
    }
    const companion = job.kind === 'companion';
    btn.disabled = true;
    btn.textContent = job.state === 'paused' ? 'Pausado' : companion ? 'Baixando\u2026' : 'Montando\u2026';
    trackStream(job.id, itemId, btn, { pausable: !companion, paused: job.state === 'paused' });
    const elapsed = Math.max(0.001, (Date.now() - job.startTime) / 1000);
    updateStreamProgress({ ...job, jobId: job.id, speed: job.totalBytes ? job.totalBytes / elapsed : 0 });
  }
}

function isStreamVideo(video) {
  if (video.streamType === 'hls' || video.streamType === 'dash') return true;
  const ext = extFromUrl(video.url);
  return !video.streamType && (ext === 'm3u8' || ext === 'mpd');
}

/**
 * Keep captured titles tied to their URL. Unnamed historical requests use
 * their URL filename rather than the currently open session's title.
 */
function assignNames(videos) {
  const seen = new Map();
  for (const video of videos) {
    const ext = extFromUrl(video.url) || extFromMime(video.mime) || 'mp4';
    const urlName = filenameFromUrl(video.url, ext);
    let base = video.title;
    if (!base && !video.titleCaptured && isStreamVideo(video)) base = pageContext.title;
    if (!base && !isGenericName(urlName)) base = urlName.replace(/\.\w{2,5}$/, '');
    if (!base) base = video.titleCaptured ? urlName.replace(/\.\w{2,5}$/, '') || 'video' : pageContext.title || 'video';
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    video._base = base;
    video._name = count > 1 ? `${base} (${count})` : base;
  }
}

/** Collect the video title and slide links from every frame of the tab. */
/**
 * Ask the content script in every frame for its videos. A plain
 * tabs.sendMessage broadcasts to all frames but only the first response
 * arrives, so iframe-only sources would be lost.
 */
async function getVideosFromAllFrames(tabId) {
  let frames;
  try {
    frames = await chrome.webNavigation.getAllFrames({ tabId });
  } catch { /* fall through */ }
  if (!frames?.length) return chrome.tabs.sendMessage(tabId, { action: 'getVideos' });

  const results = await Promise.all(frames.map(f =>
    chrome.tabs.sendMessage(tabId, { action: 'getVideos' }, { frameId: f.frameId }).catch(() => null)));
  return {
    videos: results.flatMap(r => r?.videos || []),
    iframes: results.flatMap(r => r?.iframes || []),
    players: results.flatMap((r, i) => (r?.players || []).map(p => ({ ...p, frameId: frames[i].frameId }))),
  };
}

async function loadPageContext(tabId) {
  let frames = [];
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: collectPageContext,
    });
    frames = results.filter(r => r.result).map(r => ({ ...r.result, frameId: r.frameId }));
  } catch { /* restricted page — no context */ }
  return { title: pickPageTitle(frames), slides: mergeSlides(frames), manifests: mergeManifests(frames) };
}

function showEmpty(msg) {
  statusEl.textContent = msg || 'Nenhum vídeo encontrado';
  emptyEl.classList.remove('hidden');
}

// ── Render a direct video card ──────────────────────────────────────

function renderVideoItem(video, idx, tabId) {
  const li = document.createElement('li');
  li.className = 'video-item';

  const isPending = video.type === 'pending';
  const ext = isPending ? '' : (extFromUrl(video.url) || extFromMime(video.mime) || 'mp4');
  const quality = qualityLabel(video.width, video.height);
  const size = video.size ? bytesLabel(video.size) : '';
  const isHls = video.streamType === 'hls' || (!video.streamType && ext === 'm3u8');
  const isDash = video.streamType === 'dash' || (!video.streamType && ext === 'mpd');
  const isStream = isHls || isDash;
  const title = isPending ? (video.title || 'Vídeo (ainda não tocou)') : video._name;
  const itemId = `vid-${idx}`;

  if (isStream) li.classList.add('stream-item');

  // Thumbnail: poster or a captured frame, else an icon for the file type
  // that will be saved. The running time sits on its corner.
  const thumb = video._thumb || video.poster;
  let fallback;
  if (!isPending) {
    fallback = fileIcon(isDash ? 'MP4' : isHls ? 'TS' : ext.toUpperCase());
  } else {
    fallback = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>`;
  }
  const thumbHtml = thumbWrapHtml(thumb, fallback, video._duration || video.duration);

  // Meta badges
  let metaHtml = '';
  if (isPending) {
    metaHtml = '<span class="badge badge-stream">Aguardando play</span>';
  } else {
    metaHtml = `<span class="badge">${escapeHtml(ext.toUpperCase())}</span>`;
    if (isStream) metaHtml += '<span class="badge badge-stream">STREAM</span>';
  }
  if (quality) metaHtml += `<span>${escapeHtml(quality)}</span>`;
  if (size) metaHtml += `<span>${escapeHtml(size)}</span>`;

  li.id = `card-${itemId}`;
  li.innerHTML = `
    <div class="video-info">
      ${isPending ? '' : selectBoxHtml(title)}
      ${thumbHtml}
      <div class="video-details">
        <div class="video-title" title="${escapeAttr(title)}">${escapeHtml(truncate(title, 50))}</div>
        <div class="video-meta">${metaHtml}</div>
      </div>
    </div>
    <div class="video-actions" id="actions-${itemId}">
      ${isPending ? `
        <span class="progress-text">Dê play no vídeo e procure de novo</span>
      ` : `
        ${isStream ? `<select class="quality-select" id="quality-${itemId}"><option value="">Carregando&hellip;</option></select>` : ''}
        <button type="button" class="btn btn-download" data-item-id="${itemId}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="square" aria-hidden="true">
            <path d="M3 15v6h18v-6"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          Baixar
        </button>
        <button type="button" class="btn btn-sm btn-secondary btn-copy"
                title="Copia o link direto do vídeo (cole no VLC ou em outro player)">Copiar link</button>
      `}
    </div>
    <div class="progress-wrap" id="progress-${itemId}">
      <div class="progress-bar"><div class="progress-bar-fill" id="fill-${itemId}"></div></div>
      <div class="progress-row">
        <div class="progress-text" id="ptext-${itemId}"></div>
        <div class="progress-controls" id="pctrl-${itemId}"></div>
      </div>
    </div>
  `;

  listEl.appendChild(li);

  // Pending videos have no download action
  if (isPending) return;
  cardUrls.set(video.url, itemId);
  registerSelectable(itemId, li, {
    kind: isStream ? 'stream' : 'direct', video, tabId, streamType: isDash ? 'dash' : 'hls',
  });
  if (!isStream && (!thumb || !video._duration)) previewDirectFile(video, itemId, !thumb);

  const copyBtn = li.querySelector('.btn-copy');
  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(video.url);
      copyBtn.textContent = 'Copiado';
    } catch {
      copyBtn.textContent = 'Não copiou';
    }
    setTimeout(() => { copyBtn.textContent = 'Copiar link'; }, 1500);
  });

  // Expand stream qualities
  if (isHls) expandHlsQualities(video, itemId, tabId);
  if (isDash) expandDashQualities(video, itemId, tabId);

  // Download button
  const btn = li.querySelector('.btn-download');
  if (!btn) return;
  btn.addEventListener('click', () => {
    if (isStream) {
      onStreamDownload(video, itemId, tabId, isDash ? 'dash' : 'hls');
    } else {
      onDirectDownload(video, itemId, tabId);
    }
  });
}

// ── Render an iframe embed card ─────────────────────────────────────

function renderIframeItem(iframe, idx, tabId) {
  if (isYouTubeUrl(iframe.url)) return renderYouTubeItem(iframe, idx);
  const li = document.createElement('li');
  li.className = 'video-item stream-item';
  const itemId = `iframe-${idx}`;

  const title = iframe.title || iframe.platform || 'Vídeo incorporado';

  li.id = `card-${itemId}`;
  li.innerHTML = `
    <div class="video-info">
      ${selectBoxHtml(title)}
      ${thumbWrapHtml(null, `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
          <line x1="8" y1="21" x2="16" y2="21"/>
          <line x1="12" y1="17" x2="12" y2="21"/>
        </svg>`, null)}
      <div class="video-details">
        <div class="video-title" title="${escapeAttr(title)}">${escapeHtml(truncate(title, 50))}</div>
        <div class="video-meta">
          <span class="badge badge-iframe">IFRAME</span>
          <span class="badge badge-stream">STREAM</span>
          <span>${escapeHtml(iframe.platform || '')}</span>
          ${iframe.confidence === 'high' ? '' : '<span>(provável)</span>'}
        </div>
      </div>
    </div>
    <div class="video-actions" id="actions-${itemId}">
      <button type="button" class="btn btn-resolve" data-item-id="${itemId}">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="8"/>
          <line x1="21" y1="21" x2="16.65" y2="16.65"/>
        </svg>
        Encontrar stream
      </button>
    </div>
    <div class="progress-wrap" id="progress-${itemId}">
      <div class="progress-bar"><div class="progress-bar-fill" id="fill-${itemId}"></div></div>
      <div class="progress-row">
        <div class="progress-text" id="ptext-${itemId}"></div>
        <div class="progress-controls" id="pctrl-${itemId}"></div>
      </div>
    </div>
  `;

  iframeListEl.appendChild(li);

  // Resolve button
  const btn = li.querySelector('.btn-resolve');
  btn.addEventListener('click', () => onResolveIframe(iframe, itemId, tabId, li));
  registerSelectable(itemId, li, { kind: 'iframe', iframe, tabId });
}

// ── Iframe resolution ───────────────────────────────────────────────

async function onResolveIframe(iframe, itemId, tabId, li) {
  const actionsEl = document.getElementById(`actions-${itemId}`);
  const btn = actionsEl.querySelector('.btn-resolve');
  btn.disabled = true;
  btn.textContent = 'Procurando\u2026';

  try {
    const result = await chrome.runtime.sendMessage({
      action: 'resolveIframe',
      url: iframe.url,
      tabId,
    });

    if (result.error) throw new Error(result.error);

    if (result.manifests.length === 0) {
      btn.textContent = 'Nenhum stream';
      btn.disabled = true;
      lockSelection(itemId);
      return null;
    }

    // Success — replace resolve button with quality selector + download
    const manifestUrl = result.manifests[0];
    const isDash = result.streamType
      ? result.streamType === 'dash'
      : /\.mpd/i.test(manifestUrl);
    const isHls = !isDash;

    actionsEl.innerHTML = `
      <select class="quality-select" id="quality-${itemId}"><option value="">Carregando&hellip;</option></select>
      <button type="button" class="btn btn-download" data-item-id="${itemId}">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="square" aria-hidden="true">
          <path d="M3 15v6h18v-6"/>
          <polyline points="7 10 12 15 17 10"/>
          <line x1="12" y1="15" x2="12" y2="3"/>
        </svg>
        Baixar
      </button>
    `;

    // Store manifest and auth info on the iframe object for download
    iframe._resolvedManifest = manifestUrl;
    iframe._authHeaders = result.authHeaders || {};
    iframe._authOrigin = result.authOrigin || null;
    iframe._streamType = isDash ? 'dash' : 'hls';
    cardUrls.set(manifestUrl, itemId);

    // Expand qualities
    const videoProxy = { url: manifestUrl, _authHeaders: result.authHeaders, _authOrigin: iframe._authOrigin };
    if (isHls) await expandHlsQualities(videoProxy, itemId, tabId);
    if (isDash) await expandDashQualities(videoProxy, itemId, tabId);

    // Bind download button. The proxy carries the auth headers the
    // quality expansion refreshed.
    const stream = { ...videoProxy, title: iframe.title, _name: iframe.title };
    const dlBtn = actionsEl.querySelector('.btn-download');
    dlBtn.addEventListener('click', () => {
      onStreamDownload(stream, itemId, tabId, iframe._streamType);
    });
    if (selectable.has(itemId)) {
      Object.assign(selectable.get(itemId), { kind: 'stream', video: stream, streamType: iframe._streamType });
    }
    return stream;

  } catch (err) {
    btn.textContent = 'Falhou';
    btn.disabled = true;
    lockSelection(itemId);
    const text = document.getElementById(`ptext-${itemId}`);
    if (text) text.textContent = err.message;
    return null;
  }
}

// ── HLS quality dropdown ────────────────────────────────────────────

async function expandHlsQualities(video, itemId, tabId) {
  const select = document.getElementById(`quality-${itemId}`);
  if (!select) return;

  try {
    const result = await chrome.runtime.sendMessage({
      action: 'expandHls',
      url: video.url,
      authHeaders: video._authHeaders || {},
      authOrigin: video._authOrigin || null,
      tabId,
    });

    const variants = result?.variants || [];
    if (result?.duration) setDuration(itemId, result.duration);

    // Store auth headers returned by the service worker (built from cookies)
    // so the download handler can forward them to downloadStream
    if (result?.authHeaders) {
      video._authHeaders = result.authHeaders;
    }

    // Encrypted / live badges
    const metaEl = select.closest('.video-item')?.querySelector('.video-meta');
    if (result?.encrypted && metaEl && !metaEl.querySelector('.badge-encrypted')) {
      metaEl.insertAdjacentHTML('beforeend', '<span class="badge badge-encrypted">AES-128</span>');
    }
    if (result?.live && metaEl && !metaEl.querySelector('.badge-live')) {
      metaEl.insertAdjacentHTML('beforeend',
        '<span class="badge badge-live" title="Ao vivo: só os segmentos listados agora são salvos">Ao vivo</span>');
    }

    if (variants.length <= 1) {
      select.remove();
      return;
    }

    select.innerHTML = '';
    for (const v of variants) {
      const opt = document.createElement('option');
      opt.value = v.url;
      opt.textContent = v.label + (v.height ? ` (${v.width}x${v.height})` : '') +
        (v.bandwidth ? ` - ${(v.bandwidth / 1000000).toFixed(1).replace('.', ',')} Mbps` : '');
      select.appendChild(opt);
    }
    selectPreferred(select, variants, v => v.url, await preferredHeight());
  } catch {
    select.innerHTML = '<option value="">Qualidade indisponível</option>';
  }
}

// ── DASH quality dropdown ───────────────────────────────────────────

async function expandDashQualities(video, itemId, tabId) {
  const select = document.getElementById(`quality-${itemId}`);
  if (!select) return;

  try {
    const result = await chrome.runtime.sendMessage({
      action: 'expandDash',
      url: video.url,
      authHeaders: video._authHeaders || {},
      authOrigin: video._authOrigin || null,
      tabId,
    });

    // Store auth headers returned by the service worker
    if (result?.authHeaders) {
      video._authHeaders = result.authHeaders;
    }

    const reps = result?.video || [];
    if (result?.duration) setDuration(itemId, result.duration);
    // Separate audio track → offer an audio-only download (.m4a, no re-encoding)
    const audioList = result?.audio || [];
    const audio = reps.length > 0
      ? audioList.find(a => a.id === result?.preferredAudioId) || audioList[0] || null
      : null;
    if (reps.length + (audio ? 1 : 0) <= 1) {
      select.remove();
      return;
    }

    select.innerHTML = '';
    for (const r of reps) {
      const opt = document.createElement('option');
      opt.value = r.id;
      opt.dataset.url = video.url; // MPD URL
      opt.textContent = r.label;
      select.appendChild(opt);
    }
    if (audio) {
      const opt = document.createElement('option');
      opt.value = audio.id;
      opt.dataset.url = video.url;
      opt.dataset.audioOnly = '1';
      opt.textContent = 'Só áudio (.m4a)' + (audio.lang ? ` \u2014 ${audio.lang}` : '');
      select.appendChild(opt);
    }
    selectPreferred(select, reps, r => r.id, await preferredHeight());
  } catch {
    select.innerHTML = '<option value="">Qualidade indisponível</option>';
  }
}

/**
 * Preselect the highest quality at or below the preferred height.
 * `items` are sorted best-first, matching the option order.
 */
function selectPreferred(select, items, valueOf, height) {
  if (!height) return;
  const match = items.find(i => i.height && i.height <= height);
  if (match) select.value = valueOf(match);
}

// ── Direct download handler ─────────────────────────────────────────

async function onDirectDownload(video, itemId, tabId) {
  const btn = document.querySelector(`[data-item-id="${itemId}"]`);
  if (!btn || btn.disabled) return;

  btn.disabled = true;
  btn.textContent = 'Iniciando\u2026';
  lockSelection(itemId);

  const progressWrap = document.getElementById(`progress-${itemId}`);
  progressWrap.classList.add('active');

  downloadSlides(tabId);

  try {
    const ext = extFromUrl(video.url) || extFromMime(video.mime) || 'mp4';
    const filename = `${safeFilename(video._name) || `video_${Date.now()}`}.${ext}`;

    const result = await chrome.runtime.sendMessage({
      action: 'download',
      url: video.url,
      filename,
      mime: video.mime,
      tabId,
    });

    if (result.error) throw new Error(result.error);

    btn.textContent = 'Downloading\u2026';
    progressElements.set(result.downloadId, {
      fill: document.getElementById(`fill-${itemId}`),
      text: document.getElementById(`ptext-${itemId}`),
      btn,
      wrap: progressWrap,
    });
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Tentar de novo';
    showProgressError(itemId, err.message);
  }
}

// ── Stream download handler (HLS/DASH with segments) ────────────────

/** The downloadStream request for a card, using its quality selection. */
function buildStreamRequest(video, itemId, tabId, streamType) {
  const select = document.getElementById(`quality-${itemId}`);
  let downloadUrl = video.url;
  let representationId = null;

  if (select?.value) {
    if (streamType === 'dash') {
      representationId = select.value;
    } else {
      downloadUrl = select.value;
    }
  }

  const jobId = `stream_${Date.now()}_${itemId}`;
  const audioOnly = select?.selectedOptions?.[0]?.dataset.audioOnly === '1';
  const ext = audioOnly ? 'm4a' : streamType === 'dash' ? 'mp4' : 'ts';
  // Prefer the session/page title ("GH-300 Tech Prep.mp4"); chrome.downloads
  // uniquifies duplicates, so the timestamp is only needed for the fallback.
  const titled = safeFilename(video._name);
  const filename = titled ? `${titled}.${ext}` : `video_${Date.now()}.${ext}`;

  return {
    action: 'downloadStream',
    url: streamType === 'dash' ? video.url : downloadUrl,
    masterUrl: streamType === 'hls' ? video.url : null,
    sourceUrl: video.url,
    streamType,
    representationId,
    authHeaders: video._authHeaders || {},
    authOrigin: video._authOrigin || null,
    filename,
    tabId,
    jobId,
  };
}

async function onStreamDownload(video, itemId, tabId, streamType) {
  const btn = document.querySelector(`[data-item-id="${itemId}"]`);
  if (!btn || btn.disabled) return;

  const request = buildStreamRequest(video, itemId, tabId, streamType);
  btn.disabled = true;
  btn.textContent = 'Assembling\u2026';
  lockSelection(itemId);

  downloadSlides(tabId);
  trackStream(request.jobId, itemId, btn, { pausable: true });

  try {
    const result = await chrome.runtime.sendMessage(request);

    if (result.error) {
      throw new Error(result.error);
    }
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Tentar de novo';
    showProgressError(itemId, err.message);
  }
}

/** Put a stream card in the batch queue; returns its request, or null. */
function queueStreamDownload(video, itemId, tabId, streamType) {
  const btn = document.querySelector(`[data-item-id="${itemId}"]`);
  if (!btn || btn.disabled) return null;
  const request = buildStreamRequest(video, itemId, tabId, streamType);
  btn.disabled = true;
  btn.textContent = 'Na fila';
  lockSelection(itemId);
  trackStream(request.jobId, itemId, btn, { pausable: false, queued: true });
  setProgressText(itemId, 'Aguardando na fila\u2026');
  return request;
}

/** Register a job's progress elements and add its Pause/Cancel controls. */
function trackStream(jobId, itemId, btn, { pausable = true, paused = false, queued = false } = {}) {
  const progressWrap = document.getElementById(`progress-${itemId}`);
  progressWrap?.classList.add('active');
  const ctrlEl = document.getElementById(`pctrl-${itemId}`);
  streamProgressElements.set(jobId, {
    fill: document.getElementById(`fill-${itemId}`),
    text: document.getElementById(`ptext-${itemId}`),
    ctrl: ctrlEl,
    btn,
    wrap: progressWrap,
    itemId,
    jobId,
    queued,
  });

  ctrlEl.innerHTML = `
    ${pausable ? `<button type="button" class="btn btn-sm btn-secondary btn-pause" data-job-id="${jobId}">${paused ? 'Retomar' : 'Pausar'}</button>` : ''}
    <button type="button" class="btn btn-sm btn-secondary btn-cancel" data-job-id="${jobId}">Cancelar</button>
  `;
  ctrlEl.querySelector('.btn-pause')?.addEventListener('click', () => onPauseStream(jobId));
  ctrlEl.querySelector('.btn-cancel').addEventListener('click', () => onCancelStream(jobId));
}

// ── YouTube (optional companion app) ────────────────────────────────

let companionStatusPromise = null;

function getCompanionStatus() {
  companionStatusPromise ||= chrome.runtime.sendMessage({ action: 'companionStatus' })
    .catch(err => ({ available: false, error: err.message }));
  return companionStatusPromise;
}

const YOUTUBE_QUALITIES = [
  ['best', 'Melhor disponível'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['audio', 'Só áudio (.m4a)'],
];

/**
 * YouTube's own cover image for the video (i.ytimg.com, sent without a
 * referrer), with the running time when the watch page reported it.
 */
function youTubeThumbHtml(id, seconds) {
  const play = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>`;
  const time = formatDuration(seconds);
  const inner = id
    ? `<img class="video-thumb" src="https://i.ytimg.com/vi/${id}/mqdefault.jpg" alt="" referrerpolicy="no-referrer">`
    : `<div class="video-thumb-placeholder">${play}</div>`;
  return `<div class="thumb-wrap">${inner}<span class="thumb-duration${time ? '' : ' hidden'}">${escapeHtml(time)}</span></div>`;
}

function renderYouTubeItem(iframe, idx) {
  const url = youTubeWatchUrl(iframe.url) || iframe.url;
  const itemId = `yt-${idx}`;
  const title = iframe.title || 'Vídeo';
  const li = document.createElement('li');
  li.className = 'video-item stream-item';
  li.innerHTML = `
    <div class="video-info">
      ${youTubeThumbHtml(youTubeVideoId(url), iframe.duration)}
      <div class="video-details">
        <div class="video-title" title="${escapeAttr(title)}">${escapeHtml(truncate(title, 50))}</div>
        <div class="video-meta"><span class="badge badge-youtube">ENHANCED</span><span>pelo Enhanced Downloader</span></div>
      </div>
    </div>
    <div class="video-actions" id="actions-${itemId}">
      <span class="progress-text">Verificando o Enhanced Downloader\u2026</span>
    </div>
    <div class="progress-wrap" id="progress-${itemId}">
      <div class="progress-bar"><div class="progress-bar-fill" id="fill-${itemId}"></div></div>
      <div class="progress-row">
        <div class="progress-text" id="ptext-${itemId}"></div>
        <div class="progress-controls" id="pctrl-${itemId}"></div>
      </div>
    </div>
  `;
  iframeListEl.appendChild(li);
  cardUrls.set(url, itemId);

  getCompanionStatus().then(async (status) => {
    const actionsEl = document.getElementById(`actions-${itemId}`);
    if (!actionsEl) return;
    if (!status?.available) {
      const why = !status?.supported
        ? 'Indisponível nesta versão'
        : !status.enabled || !status.permitted
          ? 'Precisa do Enhanced Downloader'
          : `Enhanced Downloader: ${status.error || 'indisponível'}`;
      actionsEl.innerHTML = `<span class="progress-text">${escapeHtml(why)}</span>` +
        (status?.supported ? '<button type="button" class="btn btn-sm btn-secondary btn-setup">Configurar</button>' : '');
      actionsEl.querySelector('.btn-setup')?.addEventListener('click', () => chrome.runtime.openOptionsPage());
      return;
    }
    const preferred = String(await preferredHeight() || '');
    actionsEl.innerHTML = `
      <select class="quality-select" id="quality-${itemId}">
        ${YOUTUBE_QUALITIES.map(([value, label]) =>
          `<option value="${value}"${value === preferred ? ' selected' : ''}>${label}</option>`).join('')}
      </select>
      <button type="button" class="btn btn-download" data-item-id="${itemId}">Baixar</button>
    `;
    actionsEl.querySelector('.btn-download').addEventListener('click', () => onCompanionDownload(url, itemId));
    await attachActiveJobs();
  });
}

async function onCompanionDownload(url, itemId) {
  const btn = document.querySelector(`[data-item-id="${itemId}"]`);
  if (!btn || btn.disabled) return;
  const quality = document.getElementById(`quality-${itemId}`)?.value || 'best';
  const jobId = `yt_${Date.now()}_${itemId}`;
  btn.disabled = true;
  btn.textContent = 'Downloading\u2026';
  trackStream(jobId, itemId, btn, { pausable: false });
  try {
    const result = await chrome.runtime.sendMessage({ action: 'companionDownload', url, quality, jobId });
    if (result?.error) throw new Error(result.error);
  } catch (err) {
    const els = streamProgressElements.get(jobId);
    if (els) {
      els.ctrl.innerHTML = '';
      streamProgressElements.delete(jobId);
    }
    btn.disabled = false;
    btn.textContent = 'Tentar de novo';
    showProgressError(itemId, err.message);
  }
}

// ── Slides ──────────────────────────────────────────────────────────

function slideFilename(slide) {
  const titled = safeFilename(pageContext.title);
  if (!titled) return slide.file;
  const suffix = pageContext.slides.length > 1 ? safeFilename(slide.label) || 'Slides' : 'Slides';
  return `${titled} - ${suffix}.${slide.ext}`;
}

async function downloadSlide(slide, tabId) {
  if (downloadedSlides.has(slide.url)) return;
  downloadedSlides.add(slide.url);
  try {
    const result = await chrome.runtime.sendMessage({
      action: 'download',
      url: slide.url,
      filename: slideFilename(slide),
      tabId,
    });
    if (result?.error) throw new Error(result.error);
    markSlideDownloaded(slide.url, 'Baixado');
  } catch (err) {
    downloadedSlides.delete(slide.url);
    markSlideDownloaded(slide.url, 'Tentar de novo', err.message);
  }
}

/** Download every detected slide deck alongside a video download. */
function downloadSlides(tabId) {
  for (const slide of pageContext.slides) downloadSlide(slide, tabId);
}

function markSlideDownloaded(url, label, error) {
  const btn = slidesListEl.querySelector(`[data-slide-url="${CSS.escape(url)}"]`);
  if (!btn) return;
  btn.textContent = label;
  btn.disabled = label === 'Baixado';
  btn.title = error || '';
}

function renderSlideItem(slide, idx, tabId) {
  const li = document.createElement('li');
  li.className = 'video-item';
  const name = slideFilename(slide);
  li.innerHTML = `
    <div class="video-info">
      <div class="video-thumb-placeholder">${fileIcon(slide.ext.toUpperCase())}</div>
      <div class="video-details">
        <div class="video-title" title="${escapeAttr(name)}">${escapeHtml(truncate(name, 50))}</div>
        <div class="video-meta"><span class="badge">${escapeHtml(slide.ext.toUpperCase())}</span><span>${escapeHtml(truncate(slide.label, 30))}</span></div>
      </div>
    </div>
    <div class="video-actions">
      <button type="button" class="btn btn-download" data-slide-url="${escapeAttr(slide.url)}">Baixar</button>
    </div>
  `;
  slidesListEl.appendChild(li);
  li.querySelector('.btn-download').addEventListener('click', () => downloadSlide(slide, tabId));
}

// ── Stream pause / resume / cancel ──────────────────────────────────

async function onPauseStream(jobId) {
  const els = streamProgressElements.get(jobId);
  if (!els) return;

  const pauseBtn = els.ctrl.querySelector('.btn-pause');

  if (pauseBtn.textContent === 'Pausar') {
    await chrome.runtime.sendMessage({ action: 'pauseStream', jobId });
    pauseBtn.textContent = 'Retomar';
    els.btn.textContent = 'Pausado';
  } else {
    await chrome.runtime.sendMessage({ action: 'resumeStream', jobId });
    pauseBtn.textContent = 'Pausar';
    els.btn.textContent = 'Assembling\u2026';
  }
}

async function onCancelStream(jobId) {
  await chrome.runtime.sendMessage({ action: 'cancelStream', jobId });
  const els = streamProgressElements.get(jobId);
  if (!els) return;
  els.fill.style.width = '0%';
  els.text.textContent = 'Cancelado';
  els.btn.disabled = false;
  els.btn.textContent = 'Tentar de novo';
  els.ctrl.innerHTML = '';
  streamProgressElements.delete(jobId);
}

// ── Progress updates (simple downloads) ─────────────────────────────

function updateProgress(msg) {
  const els = progressElements.get(msg.downloadId);
  if (!els) return;

  if (msg.bytesReceived != null && msg.totalBytes > 0) {
    const pct = Math.round((msg.bytesReceived / msg.totalBytes) * 100);
    els.fill.style.width = `${pct}%`;
    els.text.textContent = `${bytesLabel(msg.bytesReceived)} / ${bytesLabel(msg.totalBytes)} (${pct}%)`;
  } else if (msg.bytesReceived != null) {
    els.text.textContent = `${bytesLabel(msg.bytesReceived)} baixados`;
    els.fill.style.width = '50%';
  }

  if (msg.state === 'complete') {
    els.fill.style.width = '100%';
    els.fill.classList.add('complete');
    els.text.textContent = 'Download concluído';
    els.btn.textContent = 'Concluído';
    els.btn.disabled = true;
    progressElements.delete(msg.downloadId);
  }

  if (msg.state === 'interrupted' || msg.error) {
    els.fill.classList.add('error');
    els.fill.style.width = '100%';
    els.text.textContent = `Falhou: ${msg.error || 'interrompido'}`;
    els.btn.textContent = 'Tentar de novo';
    els.btn.disabled = false;
    progressElements.delete(msg.downloadId);
  }
}

// ── Progress updates (stream segment downloads) ─────────────────────

function updateStreamProgress(msg) {
  let els = streamProgressElements.get(msg.jobId);
  if (!els) return;
  if (msg.state === 'saved') {
    els.btn.textContent = 'Concluído';
    streamProgressElements.delete(msg.jobId);
    return;
  }
  if (els.assembled && msg.state !== 'error') return; // only "saved" or a save error from here on
  if (els.queued && msg.state !== 'error') {
    // Its turn in the batch queue came: it can be paused from now on.
    trackStream(msg.jobId, els.itemId, els.btn, { pausable: true });
    els = streamProgressElements.get(msg.jobId);
    els.btn.textContent = 'Assembling\u2026';
  }
  if (msg.kind === 'companion') {
    updateCompanionProgress(els, msg);
    return;
  }

  const pct = msg.totalSegments > 0
    ? Math.round((msg.completedSegments / msg.totalSegments) * 100)
    : 0;

  els.fill.style.width = `${pct}%`;

  const speed = msg.speed > 0 ? bytesLabel(msg.speed) + '/s' : '';
  const remaining = msg.speed > 0 && msg.totalSegments > msg.completedSegments
    ? estimateRemaining(msg)
    : '';

  els.text.textContent = `Segmento ${msg.completedSegments}/${msg.totalSegments} \u00b7 ${pct}%` +
    (speed ? ` \u00b7 ${speed}` : '') +
    (remaining ? ` \u00b7 faltam ${remaining}` : '');

  if (msg.state === 'complete') {
    els.fill.style.width = '100%';
    els.fill.classList.add('complete');
    els.text.textContent = `Completo \u00b7 ${bytesLabel(msg.totalBytes)}` +
      (msg.skippedSegments ? ` (${msg.skippedSegments} ${msg.skippedSegments === 1 ? 'segmento indisponível pulado' : 'segmentos indisponíveis pulados'})` : '');
    els.btn.textContent = 'Salvando\u2026';
    els.ctrl.innerHTML = '';
    // Kept until the worker reports "saved" (or a save error).
    els.assembled = true;
  }

  if (msg.state === 'error') {
    els.fill.classList.add('error');
    els.fill.style.width = '100%';
    els.text.textContent = `Erro: ${msg.error || 'desconhecido'}`;
    els.btn.textContent = 'Tentar de novo';
    els.btn.disabled = false;
    els.ctrl.innerHTML = '';
    streamProgressElements.delete(msg.jobId);
  }
}

/** Progress from the companion app (yt-dlp percent / speed / ETA). */
function updateCompanionProgress(els, msg) {
  const pct = Math.max(0, Math.min(100, Math.round(msg.percent || 0)));
  els.fill.style.width = `${pct}%`;
  els.text.textContent = `${pct}%` +
    (msg.speedText ? ` \u00b7 ${msg.speedText}` : '') +
    (msg.etaText ? ` \u00b7 faltam ${msg.etaText}` : '');

  if (msg.state === 'complete') {
    els.fill.classList.add('complete');
    els.text.textContent = (msg.file ? `Salvo em ${msg.file}` : 'Download concluído') +
      (msg.note ? ` (${msg.note})` : '');
    els.text.title = msg.file || '';
    els.btn.textContent = 'Concluído';
    els.ctrl.innerHTML = '';
    streamProgressElements.delete(msg.jobId);
  } else if (msg.state === 'error' || msg.state === 'cancelled') {
    if (msg.state === 'error') els.fill.classList.add('error');
    els.fill.style.width = msg.state === 'error' ? '100%' : '0%';
    els.text.textContent = msg.state === 'error' ? `Erro: ${msg.error || 'desconhecido'}` : 'Cancelado';
    els.btn.textContent = 'Tentar de novo';
    els.btn.disabled = false;
    els.ctrl.innerHTML = '';
    streamProgressElements.delete(msg.jobId);
  }
}

function estimateRemaining(msg) {
  if (!msg.completedSegments || !msg.totalSegments) return '';
  const elapsed = (Date.now() - msg.startTime) / 1000;
  const perSeg = elapsed / msg.completedSegments;
  const remaining = perSeg * (msg.totalSegments - msg.completedSegments);
  if (remaining < 60) return `${Math.round(remaining)}s`;
  return `${Math.round(remaining / 60)}m`;
}

// ── Shared helpers ──────────────────────────────────────────────────

function showProgressError(itemId, message) {
  const text = document.getElementById(`ptext-${itemId}`);
  const fill = document.getElementById(`fill-${itemId}`);
  const progressWrap = document.getElementById(`progress-${itemId}`);
  if (text) text.textContent = `Erro: ${message}`;
  if (fill) { fill.classList.add('error'); fill.style.width = '100%'; }
  if (progressWrap) progressWrap.classList.add('active');
}

/** Document outline with its type label ("PDF", "MP4", …), in the identity's neutrals. */
function fileIcon(label) {
  const text = escapeHtml(label.slice(0, 4));
  return `<svg class="file-icon" width="30" height="36" viewBox="0 0 30 36" role="img" aria-label="arquivo ${text}">
    <path d="M3.5 1.5h15l8 8v25h-23z" fill="none" stroke="#777777"/>
    <path d="M18.5 1.5v8h8" fill="none" stroke="#777777"/>
    <rect x="0" y="19" width="22" height="10" fill="#f2f0e8"/>
    <text x="11" y="26.6" text-anchor="middle" font-size="7" font-weight="500" letter-spacing=".3"
          font-family="'IBM Plex Mono', ui-monospace, monospace" fill="#000">${text}</text>
  </svg>`;
}

// ── Thumbnails & running time ───────────────────────────────────────

function thumbWrapHtml(src, fallbackHtml, seconds) {
  const inner = src
    ? `<img class="video-thumb" src="${escapeAttr(src)}" alt="">`
    : `<div class="video-thumb-placeholder">${fallbackHtml}</div>`;
  const time = formatDuration(seconds);
  return `<div class="thumb-wrap">${inner}<span class="thumb-duration${time ? '' : ' hidden'}">${escapeHtml(time)}</span></div>`;
}

function setDuration(itemId, seconds) {
  const label = document.getElementById(`card-${itemId}`)?.querySelector('.thumb-duration');
  const time = formatDuration(seconds);
  if (!label || !time) return;
  label.textContent = time;
  label.classList.remove('hidden');
}

/**
 * Direct files found only on the network have no poster or length. Load
 * their metadata in a muted <video> and, when there's no thumbnail, show the
 * frame at ~10% (capped at 20s) in place of the file icon.
 */
function previewDirectFile(video, itemId, wantFrame) {
  if (previewBudget <= 0 || !/^(mp4|webm|ogv|mov|m4v)$/.test(extFromUrl(video.url) || extFromMime(video.mime) || '')) return;
  previewBudget--;
  const el = document.createElement('video');
  el.muted = true;
  el.preload = 'metadata';
  el.className = 'video-thumb';
  const stop = () => { el.removeAttribute('src'); el.load(); };
  el.addEventListener('loadedmetadata', () => {
    if (Number.isFinite(el.duration)) setDuration(itemId, el.duration);
    if (!wantFrame) { stop(); return; }
    el.currentTime = Math.min((el.duration || 10) * 0.1, 20);
  }, { once: true });
  el.addEventListener('seeked', () => {
    document.getElementById(`card-${itemId}`)?.querySelector('.video-thumb-placeholder')?.replaceWith(el);
  }, { once: true });
  el.addEventListener('error', stop, { once: true });
  el.src = video.url;
}

// ── Stream previews (own frame, running time, duplicates) ──────────

/**
 * Ask the worker for each stream's identity, length and one frame. Cards
 * of the same video (a site can request it under many signed URLs) collapse
 * into the first one, so it can't be downloaded twice by mistake.
 */
function previewStreams(videos, tabId, generation) {
  const owners = new Map(); // stream identity → { itemId, idx }
  videos.forEach((video, idx) => {
    if (!isStreamVideo(video) || video.type === 'pending') return;
    const itemId = `vid-${idx}`;
    chrome.runtime.sendMessage({
      action: 'previewStream',
      url: video.url,
      streamType: video.streamType || (extFromUrl(video.url) === 'mpd' ? 'dash' : 'hls'),
      tabId,
      authHeaders: video._authHeaders || {},
      authOrigin: video._authOrigin || null,
    }).then(async (preview) => {
      if (generation !== scanGeneration || !preview) return;
      if (preview.key) {
        const owner = owners.get(preview.key);
        if (owner) {
          // Keep the earlier card, unless only this one is busy downloading.
          let [keep, drop] = owner.idx < idx ? [owner, { itemId, idx }] : [{ itemId, idx }, owner];
          if (isBusy(drop.itemId) && !isBusy(keep.itemId)) [keep, drop] = [drop, keep];
          if (!isBusy(drop.itemId)) {
            owners.set(preview.key, keep);
            removeDuplicateCard(drop.itemId);
            if (drop.itemId === itemId) return;
          }
        } else {
          owners.set(preview.key, { itemId, idx });
        }
      }
      if (preview.duration) setDuration(itemId, preview.duration);
      if (preview.frame && !video.poster) {
        const src = await frameToDataUrl(preview.frame);
        if (src && generation === scanGeneration) setThumbnail(itemId, src);
      }
    }).catch(() => { /* no preview: keep the file icon */ });
  });
}

/** Downloading, queued or finished: its card must stay. */
function isBusy(itemId) {
  return !!document.querySelector(`[data-item-id="${itemId}"]`)?.disabled;
}

function removeDuplicateCard(itemId) {
  const li = document.getElementById(`card-${itemId}`);
  if (!li) return;
  li.remove();
  selectable.delete(itemId);
  for (const [url, id] of cardUrls) if (id === itemId) cardUrls.delete(url);
  found.videos--;
  found.duplicates++;
  renderStatus();
  updateBatchBar();
  renumberNames();
}

/**
 * Number same-named cards again once duplicates are gone, so the files
 * come out as "Chat", "Chat (2)" instead of "Chat", "Chat (4)". A card
 * already downloading keeps its name, and the others don't reuse it.
 */
function renumberNames() {
  const shown = listedVideos
    .map((video, idx) => ({ video, li: document.getElementById(`card-vid-${idx}`), itemId: `vid-${idx}` }))
    .filter(({ li }) => li);
  const taken = new Set(shown.filter(({ itemId }) => isBusy(itemId)).map(({ video }) => video._name));
  const counts = new Map();
  for (const { video, li, itemId } of shown) {
    if (isBusy(itemId) || video.type === 'pending') continue;
    let name;
    do {
      const count = (counts.get(video._base) || 0) + 1;
      counts.set(video._base, count);
      name = count > 1 ? `${video._base} (${count})` : video._base;
    } while (taken.has(name));
    if (name === video._name) continue;
    video._name = name;
    const titleEl = li.querySelector('.video-title');
    if (titleEl) {
      titleEl.textContent = truncate(name, 50);
      titleEl.title = name;
    }
  }
}

function setThumbnail(itemId, src) {
  const wrap = document.getElementById(`card-${itemId}`)?.querySelector('.thumb-wrap');
  if (!wrap) return;
  const img = document.createElement('img');
  img.className = 'video-thumb';
  img.alt = '';
  img.src = src;
  wrap.querySelector('.video-thumb, .video-thumb-placeholder')?.replaceWith(img);
}

/** JPEG data URL of a frame the worker sent; null when it can't decode. */
async function frameToDataUrl(frame) {
  const bytes = base64ToBytes(frame.data);
  if (frame.type === 'h264') return decodeKeyframe(frame.codec, bytes);
  if (frame.type === 'mp4') return firstFrameOfMp4(bytes);
  return null;
}

/** One H.264 keyframe (Annex B) → image, with WebCodecs. */
async function decodeKeyframe(codec, bytes) {
  if (typeof VideoDecoder === 'undefined') return null;
  try {
    if (!(await VideoDecoder.isConfigSupported({ codec })).supported) return null;
  } catch { return null; }
  let image = null;
  const decoder = new VideoDecoder({
    output: (videoFrame) => {
      if (!image) image = drawThumb(videoFrame, videoFrame.displayWidth, videoFrame.displayHeight);
      videoFrame.close();
    },
    error: () => {},
  });
  try {
    // No description: the decoder reads SPS/PPS from the Annex B stream.
    decoder.configure({ codec, optimizeForLatency: true });
    decoder.decode(new EncodedVideoChunk({ type: 'key', timestamp: 0, data: bytes }));
    await decoder.flush();
  } catch { /* undecodable: keep the icon */ }
  if (decoder.state !== 'closed') decoder.close();
  return image;
}

/** Init + one fMP4 segment → image of its first frame. */
function firstFrameOfMp4(bytes) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
    const el = document.createElement('video');
    el.muted = true;
    el.preload = 'auto';
    const done = (result) => {
      clearTimeout(timer);
      el.removeAttribute('src');
      el.load();
      URL.revokeObjectURL(url);
      resolve(result);
    };
    const timer = setTimeout(() => done(null), 8000);
    el.addEventListener('loadeddata', () => done(drawThumb(el, el.videoWidth, el.videoHeight)), { once: true });
    el.addEventListener('error', () => done(null), { once: true });
    el.src = url;
  });
}

function drawThumb(source, width, height) {
  if (!width || !height) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = Math.max(1, Math.round(192 * height / width));
    canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.75);
  } catch {
    return null;
  }
}

function base64ToBytes(b64) {
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(b64);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// ── Selection & batch download ──────────────────────────────────────

function selectBoxHtml(title) {
  return `<input type="checkbox" class="select-item" aria-label="Selecionar ${escapeAttr(title)}">`;
}

function registerSelectable(itemId, li, entry) {
  selectable.set(itemId, { ...entry, li });
  li.querySelector('.select-item')?.addEventListener('change', updateBatchBar);
}

/** A card that is downloading or done leaves the selection. */
function lockSelection(itemId) {
  const box = selectable.get(itemId)?.li.querySelector('.select-item');
  if (!box) return;
  box.checked = false;
  box.disabled = true;
  updateBatchBar();
}

function selectionState() {
  const open = [];
  const checked = [];
  for (const [itemId, entry] of selectable) {
    const box = entry.li.querySelector('.select-item');
    if (!box || box.disabled) continue;
    open.push(itemId);
    if (box.checked) checked.push(itemId);
  }
  return { open, checked };
}

function updateBatchBar() {
  if (!batchBar) return;
  const { open, checked } = selectionState();
  if (selectable.size < 2) {
    batchBar.classList.add('hidden');
    document.body?.classList.remove('can-batch');
    return;
  }
  batchBar.classList.remove('hidden');
  document.body?.classList.add('can-batch');
  selectAllEl.checked = open.length > 0 && checked.length === open.length;
  selectAllEl.indeterminate = checked.length > 0 && checked.length < open.length;
  selectAllEl.disabled = open.length === 0;
  btnBatch.disabled = open.length === 0;
  btnBatch.textContent = checked.length ? `Baixar selecionados (${checked.length})` : `Baixar todos (${open.length})`;
}

/**
 * Download the checked cards — or every card when none is checked. Files
 * start at once; embeds are resolved first; streams go to the worker's
 * queue, which assembles one at a time and survives closing the popup.
 */
async function onDownloadSelected() {
  const { open, checked } = selectionState();
  const ids = checked.length ? checked : open;
  if (!ids.length) return;
  btnBatch.disabled = true;
  btnBatch.textContent = 'Iniciando\u2026';

  const entries = ids.map(id => [id, selectable.get(id)]);

  // Embeds first need their manifest; resolve them side by side.
  await Promise.all(entries
    .filter(([, e]) => e.kind === 'iframe')
    .map(([id, e]) => onResolveIframe(e.iframe, id, e.tabId, e.li)));

  const queue = [];
  for (const [id, e] of entries) {
    if (e.kind === 'direct') {
      onDirectDownload(e.video, id, e.tabId);
    } else if (e.kind === 'stream') {
      const request = queueStreamDownload(e.video, id, e.tabId, e.streamType);
      if (request) queue.push(request);
    }
  }
  if (queue.length) {
    downloadSlides(queue[0].tabId);
    try {
      await chrome.runtime.sendMessage({ action: 'downloadStreamQueue', items: queue });
    } catch (err) {
      for (const r of queue) updateStreamProgress({ jobId: r.jobId, state: 'error', error: err.message });
    }
  }
  updateBatchBar();
}

function setProgressText(itemId, text) {
  document.getElementById(`progress-${itemId}`)?.classList.add('active');
  const el = document.getElementById(`ptext-${itemId}`);
  if (el) el.textContent = text;
}

// ── Download folder ─────────────────────────────────────────────────
// chrome.downloads can only save inside Chrome's download folder, so the
// choice is a subfolder of it (shared with Settings → Download subfolder).

async function initFolder() {
  if (!folderPathEl) return;
  let current = '';
  try {
    current = cleanSubfolder((await chrome.storage.sync.get({ downloadPath: '' })).downloadPath);
  } catch { /* storage unavailable */ }
  showFolder(current);

  btnFolder.addEventListener('click', () => {
    folderForm.classList.remove('hidden');
    folderInput.value = current;
    folderInput.focus();
    folderInput.select();
  });
  folderForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    current = cleanSubfolder(folderInput.value);
    await chrome.storage.sync.set({ downloadPath: current });
    showFolder(current);
    folderForm.classList.add('hidden');
  });
  folderInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      folderForm.classList.add('hidden');
    }
  });
}

function showFolder(subfolder) {
  folderPathEl.textContent = subfolder ? `Downloads/${subfolder}` : 'Downloads';
  folderPathEl.title = 'Dentro da pasta de downloads definida em chrome://settings/downloads';
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str) {
  return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function truncate(str, max) {
  return str.length > max ? str.slice(0, max - 1) + '\u2026' : str;
}
