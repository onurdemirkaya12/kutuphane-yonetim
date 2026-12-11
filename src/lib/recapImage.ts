// Yıl özetini paylaşılabilir bir görsele (PNG) çizer. Tarayıcıda çalışır, ek servis gerekmez.
// Kapak görselleri kullanılmaz: başka sitelerden geldikleri için tarayıcı, içinde
// onlar olan bir çizimin dosyaya çevrilmesine izin vermez. Yerine kitap sırtları çizilir.
import type { Book } from '../types';
import type { YearRecap } from './yearRecap';

export const RECAP_WIDTH = 1080;
export const RECAP_HEIGHT = 1350;

export const MARGIN = 80;
export const CONTENT = RECAP_WIDTH - MARGIN * 2;
export const SERIF = '"Playfair Display", Georgia, serif';
export const SANS = 'Inter, system-ui, sans-serif';
const MAX_SPINES = 120;

const SPINE_COLORS = ['#b45309', '#1d4ed8', '#047857', '#b91c1c', '#7e22ce', '#57534e', '#0e7490', '#be185d'];
const COVER_COLORS: Record<string, string> = {
  'bg-red-800': '#b91c1c',
  'bg-blue-800': '#1d4ed8',
  'bg-emerald-800': '#047857',
  'bg-amber-800': '#b45309',
  'bg-purple-800': '#7e22ce',
  'bg-stone-800': '#57534e',
};

export function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = [...text];
  while (chars.length > 1 && ctx.measureText(chars.join('').trimEnd() + '…').width > maxWidth) chars.pop();
  return chars.join('').trimEnd() + '…';
}

export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, alpha: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, RECAP_WIDTH, RECAP_HEIGHT);
}

/** Sol üstte uygulamanın adı ve simgesi */
export function drawBrand(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#e7e5e4';
  ctx.beginPath();
  ctx.roundRect(MARGIN, 76, 52, 52, 13);
  ctx.fill();
  ctx.fillStyle = '#1c1917';
  ctx.font = `600 32px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText('K', MARGIN + 26, 113);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5f5f4';
  ctx.font = `600 34px ${SERIF}`;
  ctx.fillText('Kütüphanem', MARGIN + 70, 113);
}

/** Her biten kitap için bir sırt; yüksekliği sayfa sayısına göre */
function drawShelf(ctx: CanvasRenderingContext2D, books: Book[], baseY: number) {
  const shown = books.slice(-MAX_SPINES);
  const slot = Math.min(72, CONTENT / Math.max(1, shown.length));
  const gap = slot > 30 ? 6 : slot > 12 ? 3 : 1;
  const width = slot - gap;
  const radius = Math.min(6, width / 3);
  let x = MARGIN + (CONTENT - (slot * shown.length - gap)) / 2;

  shown.forEach((book, i) => {
    const pages = book.pageCount ? Math.min(800, Math.max(100, book.pageCount)) : 300;
    const height = 140 + ((pages - 100) / 700) * 90;
    const y = baseY - height;
    ctx.fillStyle = COVER_COLORS[book.coverColor || ''] || SPINE_COLORS[i % SPINE_COLORS.length];
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, [radius, radius, 0, 0]);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x, y + 14, width, 3);
    ctx.fillRect(x, baseY - 17, width, 3);

    // Yer varsa kitabın adı sırta yazılır
    if (width >= 34) {
      ctx.save();
      ctx.translate(x + width / 2, baseY - 28);
      ctx.rotate(-Math.PI / 2);
      ctx.font = `500 ${width >= 50 ? 21 : 18}px ${SANS}`;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.textBaseline = 'middle';
      ctx.fillText(ellipsize(ctx, book.title, height - 56), 0, 0);
      ctx.restore();
    }
    x += slot;
  });

  ctx.fillStyle = '#78716c';
  ctx.fillRect(MARGIN, baseY, CONTENT, 8);
}

export async function drawRecap(recap: YearRecap, name: string): Promise<Blob> {
  // Yazı tipleri çizimden önce yüklenmeli; yüklenemezse (internet yoksa) yedek yazı tipi kullanılır
  const sample = 'Aığşçöüİ 0123';
  await Promise.all(['600 100px "Playfair Display"', '500 30px Inter', '600 80px Inter']
    .map(font => document.fonts.load(font, sample).catch(() => [])));

  const canvas = document.createElement('canvas');
  canvas.width = RECAP_WIDTH;
  canvas.height = RECAP_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Görsel çizilemedi.');

  ctx.fillStyle = '#12100e';
  ctx.fillRect(0, 0, RECAP_WIDTH, RECAP_HEIGHT);
  glow(ctx, RECAP_WIDTH, 0, 820, '245, 158, 11', 0.3);
  glow(ctx, 0, RECAP_HEIGHT, 820, '168, 85, 247', 0.24);

  // Üst satır: uygulama adı ve (istenirse) okurun adı
  drawBrand(ctx);
  if (name) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#d6d3d1';
    ctx.font = `500 30px ${SANS}`;
    ctx.fillText(ellipsize(ctx, name, 480), RECAP_WIDTH - MARGIN, 113);
    ctx.textAlign = 'left';
  }

  // Başlık
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 190px ${SANS}`;
  ctx.fillText(String(recap.year), MARGIN - 8, 335);
  ctx.fillStyle = '#fbbf24';
  ctx.font = `600 62px ${SERIF}`;
  ctx.fillText('Okuma Yılım', MARGIN, 418);

  // Büyük sayılar: ortadaki sütun geniş, beş haneli sayfa toplamı da sığsın
  const columns = [0.26, 0.4, 0.34].map(w => w * CONTENT);
  recap.stats.forEach((stat, i) => {
    const column = columns[i];
    const x = MARGIN + columns.slice(0, i).reduce((sum, w) => sum + w, 0);
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 82px ${SANS}`;
    ctx.fillText(ellipsize(ctx, stat.value, column - 20), x, 555);
    ctx.fillStyle = '#d6d3d1';
    ctx.font = `500 28px ${SANS}`;
    ctx.fillText(ellipsize(ctx, stat.label, column - 20), x, 600);
  });

  drawShelf(ctx, recap.books, 905);

  // Alt bilgiler: iki sütun
  const half = CONTENT / 2;
  recap.facts.forEach((fact, i) => {
    const x = MARGIN + half * (i % 2);
    const y = 995 + Math.floor(i / 2) * 155;
    const max = half - 30;
    ctx.fillStyle = '#fbbf24';
    ctx.font = `500 26px ${SANS}`;
    ctx.fillText(fact.label, x, y);
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 36px ${SANS}`;
    ctx.fillText(ellipsize(ctx, fact.value, max), x, y + 46);
    if (fact.detail) {
      ctx.fillStyle = '#d6d3d1';
      ctx.font = `500 26px ${SANS}`;
      ctx.fillText(ellipsize(ctx, fact.detail, max), x, y + 84);
    }
  });

  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Görsel oluşturulamadı.'))), 'image/png'));
}
