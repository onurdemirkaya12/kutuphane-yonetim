import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Yerel saate göre YYYY-MM-DD. toISOString() UTC kullandığı için Türkiye'de
 * gece 00:00–03:00 arası kayıtlar bir önceki güne düşüyordu.
 */
export function toLocalDateStr(date: Date | number = new Date()): string {
  const d = typeof date === 'number' ? new Date(date) : date;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Arama için normalleştirme: büyük/küçük harf ve Türkçe karakter farkını yok sayar.
 * "İlhan", "ilhan", "ILHAN" ve "Hülyası"/"Hulyasi" birbirini bulur.
 */
export function normalizeTr(text: string | undefined | null): string {
  return (text || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();
}

/** Dosya indirmeyi tetikler; URL'yi hemen iptal etmek bazı tarayıcılarda indirmeyi bozar. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
