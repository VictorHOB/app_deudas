const currency = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' });

export function formatMoney(cents: number): string {
  const absolute = currency.format(Math.abs(cents) / 100);
  return cents < 0 ? `−${absolute}` : absolute;
}

const pad = (value: number) => String(value).padStart(2, '0');

/** Fecha económica guardada como AAAA-MM-DD → DD/MM/AAAA. */
export function formatDay(value: string) {
  return value.slice(0, 10).split('-').reverse().join('/');
}

/** Fecha de hoy en la zona horaria del dispositivo, como AAAA-MM-DD. */
export function today(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Instante ISO (UTC) mostrado en la hora local del dispositivo. */
export function formatLocalStamp(iso: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return iso;
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} · ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Lo que el usuario escribe → DD/MM/AAAA: solo dígitos y barras automáticas. */
export function maskDay(text: string) {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join('/');
}

/** DD/MM/AAAA → AAAA-MM-DD, o '' si está incompleta o no existe (31/02). */
export function parseDay(text: string) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!match) return '';
  const [, day, month, year] = match;
  const iso = `${year}-${month}-${day}`;
  const date = new Date(`${iso}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso && Number(year) >= 1900 ? iso : '';
}
