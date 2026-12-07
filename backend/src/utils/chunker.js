/** 600-char chunks with 100-char overlap. */
export function chunkText(raw, size = 600, overlap = 100) {
  const text = raw.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const chunks = [];
  const step = size - overlap;
  for (let i = 0; i < text.length; i += step) {
    const piece = text.slice(i, i + size).trim();
    if (piece.length > 20) chunks.push(piece);
    if (i + size >= text.length) break;
  }
  return chunks;
}
