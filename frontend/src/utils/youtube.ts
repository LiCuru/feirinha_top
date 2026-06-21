// Shared YouTube URL helpers (frontend).
//
// Mirrors API/src/utils/youtube.ts. Used to validate user-pasted links and to
// render a video that's stored as an `imagem` row (imagem_url = thumbnail,
// video_url = the link) inside the photo carousels.

/** Extract the 11-char YouTube video id from common URL forms; null if not one. */
export function youtubeVideoId(url: string | null | undefined): string | null {
  if (!url) return null
  const m = url.match(
    /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/,
  )
  return m ? m[1] : null
}

/** True when the string is a recognizable YouTube video URL. */
export function isYoutubeUrl(url: string | null | undefined): boolean {
  return youtubeVideoId(url) !== null
}

/** Privacy-friendly embed URL for a YouTube link, or null when it isn't one. */
export function youtubeEmbedUrl(url: string | null | undefined): string | null {
  const id = youtubeVideoId(url)
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : null
}

/** Thumbnail image URL for a YouTube link, or null when it isn't one. */
export function youtubeThumbnailUrl(url: string | null | undefined): string | null {
  const id = youtubeVideoId(url)
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null
}
