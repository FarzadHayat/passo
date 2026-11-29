const AUDIO_EXTENSIONS = /\.(mp3|m4a|aac|mp4|wav|wave|flac|ogg|oga|opus|webm|aif|aiff)$/i

export function isAudioFile(file: { name: string; type: string }): boolean {
  return file.type.startsWith('audio/') || AUDIO_EXTENSIONS.test(file.name)
}

/** "03 - Kizomba Artist - Song (Zouk Remix).mp3" -> { artist, title }. */
export function parseTrackName(fileName: string): { artist: string; title: string } {
  const base = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/_/g, ' ')
    .replace(/^\s*\d{1,3}\s*[-.)_]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
  const split = base.indexOf(' - ')
  if (split > 0) {
    return { artist: base.slice(0, split).trim(), title: base.slice(split + 3).trim() || base }
  }
  return { artist: '', title: base || fileName }
}
