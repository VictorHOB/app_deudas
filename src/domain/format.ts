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
