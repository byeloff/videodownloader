/**
 * Video format utilities — MIME type mapping, quality labels, and size estimation.
 */

export const MIME_TO_EXT = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/ogg': 'ogv',
  'video/x-matroska': 'mkv',
  'video/quicktime': 'mov',
  'video/x-msvideo': 'avi',
  'video/x-flv': 'flv',
  'application/vnd.apple.mpegurl': 'm3u8',
  'application/x-mpegURL': 'm3u8',
  'application/dash+xml': 'mpd',
};

export const VIDEO_EXTENSIONS = new Set([
  'mp4', 'webm', 'ogv', 'mkv', 'mov', 'avi', 'flv', 'm3u8', 'mpd', 'ts',
]);

/** Guess extension from a URL path. */
export function extFromUrl(url) {
  try {
    const pathname = new URL(url).pathname;
    const ext = pathname.split('.').pop()?.toLowerCase();
    if (ext && VIDEO_EXTENSIONS.has(ext)) return ext;
  } catch { /* ignore */ }
  return null;
}

/** Guess extension from a MIME type. */
export function extFromMime(mime) {
  if (!mime) return null;
  const base = mime.split(';')[0].trim().toLowerCase();
  return MIME_TO_EXT[base] ?? null;
}

/** Human-readable file size. */
export function formatBytes(bytes) {
  if (bytes == null || bytes <= 0) return 'Unknown size';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) { size /= 1024; i++; }
  return `${size.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

/** Build a quality label from width/height. */
export function qualityLabel(width, height) {
  if (!height) return '';
  if (height >= 2160) return '4K';
  if (height >= 1440) return '1440p';
  if (height >= 1080) return '1080p';
  if (height >= 720) return '720p';
  if (height >= 480) return '480p';
  if (height >= 360) return '360p';
  if (height >= 240) return '240p';
  return `${height}p`;
}

/** Derive a filename from a URL, with fallback. */
export function filenameFromUrl(url, fallbackExt = 'mp4') {
  try {
    const pathname = new URL(url).pathname;
    const segments = pathname.split('/').filter(Boolean);
    const last = segments.pop() || '';
    if (last && /\.\w{2,5}$/.test(last)) return decodeURIComponent(last);
  } catch { /* ignore */ }
  return `video_${Date.now()}.${fallbackExt}`;
}

/** "1:02:03" / "12:34" for a duration in seconds; '' when unknown or live. */
export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/**
 * Normalize the download subfolder ("Cursos/Python") so chrome.downloads
 * accepts it: relative, no "." / ".." parts, no characters Windows or macOS
 * reject. Returns '' for the default Downloads folder.
 */
export function cleanSubfolder(path) {
  return String(path || '')
    .split(/[\\/]+/)
    .map(part => part.replace(/[<>:"|?*\u0000-\u001f]/g, '').trim().replace(/^\.+|\.+$/g, ''))
    .filter(Boolean)
    .join('/');
}
