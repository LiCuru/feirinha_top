// Shared YouTube URL helpers.
//
// Accepts the common YouTube URL forms (watch, youtu.be, embed, shorts, /v/)
// with or without protocol/host prefixes and trailing query/hash, and pulls out
// the 11-char video id. Used to validate user-supplied links and to derive a
// canonical watch URL + thumbnail for storing a video as an `imagem` row.

const YOUTUBE_URL_RE =
  /^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#].*)?$/;

/** Extract the 11-char YouTube video id, or null if the URL isn't a YouTube link. */
export function youtubeVideoId(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const m = url.trim().match(YOUTUBE_URL_RE);
  return m ? m[1] : null;
}

/** True when the string is a recognizable YouTube video URL. */
export function isYoutubeUrl(url: string | null | undefined): boolean {
  return youtubeVideoId(url) !== null;
}

/** Canonical https watch URL for a YouTube video id. */
export function youtubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

/** Thumbnail image URL for a YouTube video id (always available, ~480px). */
export function youtubeThumbnailUrl(videoId: string): string {
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}
