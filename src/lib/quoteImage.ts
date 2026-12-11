// Bir alıntıyı ya da notu paylaşılabilir bir görsele (PNG) çizer. Yıl özetiyle aynı görünüm.
import { CONTENT, MARGIN, RECAP_HEIGHT, RECAP_WIDTH, SANS, SERIF, drawBrand, ellipsize, glow } from './recapImage';

export const QUOTE_WIDTH = RECAP_WIDTH;
export const QUOTE_HEIGHT = RECAP_HEIGHT;

export interface QuoteCard {
  text: string;
  /** Alıntıysa tırnak işaretiyle ve eğik yazıyla çizilir */
  isQuote: boolean;
  title?: string;
  author?: string;
  page?: number;
}

const TEXT_TOP = 330;
const TEXT_BOTTOM = 1060;
const MAX_SIZE = 64;
const MIN_SIZE = 32;

/** Metni satırlara böler; satıra sığmayan uzun kelimeler harf harf bölünür */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) { line = candidate; continue; }
      if (line) lines.push(line);
      line = '';
      let piece = '';
      for (const char of word) {
        if (ctx.measureText(piece + char).width > maxWidth && piece) { lines.push(piece); piece = ''; }
        piece += char;
      }
      line = piece;
    }
    lines.push(line);
  }
  // Baştaki ve sondaki boş satırlar atılır
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  return lines;
}

/** truncated: metin sığmadığı için kısaltıldı */
export async function drawQuote(card: QuoteCard): Promise<{ blob: Blob; truncated: boolean }> {
  const sample = 'Aığşçöüİ 0123';
  await Promise.all(['italic 500 60px "Playfair Display"', '600 40px "Playfair Display"', '500 30px Inter']
    .map(font => document.fonts.load(font, sample).catch(() => [])));

  const canvas = document.createElement('canvas');
  canvas.width = QUOTE_WIDTH;
  canvas.height = QUOTE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Görsel çizilemedi.');

  ctx.fillStyle = '#12100e';
  ctx.fillRect(0, 0, QUOTE_WIDTH, QUOTE_HEIGHT);
  glow(ctx, QUOTE_WIDTH, 0, 820, '245, 158, 11', 0.3);
  glow(ctx, 0, QUOTE_HEIGHT, 820, '168, 85, 247', 0.24);
  drawBrand(ctx);

  if (card.isQuote) {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
    ctx.font = `600 240px ${SERIF}`;
    ctx.fillText('“', MARGIN - 10, 380);
  }

  // Metin, alana sığan en büyük yazı boyutuyla çizilir
  const top = card.isQuote ? TEXT_TOP + 90 : TEXT_TOP;
  const area = TEXT_BOTTOM - top;
  const fontFor = (size: number) => card.isQuote ? `italic 500 ${size}px ${SERIF}` : `500 ${size}px ${SANS}`;
  let size = MAX_SIZE;
  let lines: string[] = [];
  for (; size >= MIN_SIZE; size -= 2) {
    ctx.font = fontFor(size);
    lines = wrap(ctx, card.text.trim(), CONTENT);
    if (lines.length * size * 1.42 <= area) break;
  }
  size = Math.max(size, MIN_SIZE);
  ctx.font = fontFor(size);
  const lineHeight = size * 1.42;
  const maxLines = Math.floor(area / lineHeight);
  const truncated = lines.length > maxLines;
  if (truncated) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = ellipsize(ctx, lines[maxLines - 1] + ' …', CONTENT);
    if (!lines[maxLines - 1].endsWith('…')) lines[maxLines - 1] += '…';
  }
  const startY = top + (area - lines.length * lineHeight) / 2 + size;
  ctx.fillStyle = '#ffffff';
  lines.forEach((line, i) => ctx.fillText(line, MARGIN, startY + i * lineHeight));

  // Alt kısım: kitap adı, yazar ve sayfa
  if (card.title) {
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(MARGIN, 1130, 64, 5);
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 42px ${SERIF}`;
    ctx.fillText(ellipsize(ctx, card.title, CONTENT), MARGIN, 1196);
    const detail = [card.author, card.page ? `s. ${card.page}` : ''].filter(Boolean).join(' · ');
    if (detail) {
      ctx.fillStyle = '#d6d3d1';
      ctx.font = `500 30px ${SANS}`;
      ctx.fillText(ellipsize(ctx, detail, CONTENT), MARGIN, 1246);
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Görsel oluşturulamadı.'))), 'image/png'));
  return { blob, truncated };
}
