import { FieldLimits } from './limits';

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

/**
 * Lo que el usuario escribe → DD/MM/AAAA: solo dígitos y «/». Las barras se ponen solas; una «/» escrita
 * tras un solo dígito lo completa con cero («5/3/2026» → «05/03/2026»). Una «/» final solo queda si la escribió
 * el usuario (al borrar no se atasca).
 */
export function maskDay(text: string) {
  const parts = ['', '', ''];
  const size = [2, 2, 4];
  let index = 0;
  let slash = false;
  for (const char of text) {
    if (char === '/') {
      if (index < 2 && parts[index].length > 0) { parts[index] = parts[index].padStart(2, '0'); index += 1; slash = true; }
    } else if (/\d/.test(char)) {
      if (parts[index].length === size[index]) continue;
      parts[index] += char;
      slash = false;
      if (index < 2 && parts[index].length === 2) index += 1;
    }
  }
  return parts.filter(Boolean).join('/') + (slash ? '/' : '');
}

/**
 * Lo que el usuario escribe o pega → importe con coma decimal y como mucho 2 decimales.
 * Quita «$», espacios, letras y signos. Con «.» y «,» a la vez, el último es el decimal («1.250,50», «1,250.50»).
 * Un separador repetido es de miles solo si los grupos siguientes tienen 3 dígitos («1.250.000»).
 * Quita ceros a la izquierda y limita los enteros a FieldLimits.amountDigits (el máximo lo avisa parseMoney).
 */
export function maskMoney(text: string) {
  const clean = text.replace(/[^\d.,]/g, '');
  if (!clean) return '';
  const separators = clean.replace(/\d/g, '');
  let whole = clean;
  let fraction: string | undefined;
  if (separators.includes('.') && separators.includes(',')) {
    const last = Math.max(clean.lastIndexOf('.'), clean.lastIndexOf(','));
    whole = clean.slice(0, last).replace(/\D/g, '');
    fraction = clean.slice(last + 1).replace(/\D/g, '');
  } else if (separators.length === 1) {
    [whole, fraction] = clean.split(/[.,]/);
  } else if (separators.length > 1) {
    const groups = clean.split(/[.,]/);
    if (groups.slice(1).every(group => group.length === 3)) whole = groups.join('');
    else { whole = groups[0]; fraction = groups.slice(1).join(''); }
  }
  whole = whole.replace(/^0+(?=\d)/, '').slice(0, FieldLimits.amountDigits);
  if (fraction === undefined) return whole;
  return `${whole || '0'},${fraction.slice(0, 2)}`;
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

/** Días completos entre una fecha-hora ISO y ahora (nunca negativo). */
export function daysSince(iso: string, now = new Date()) {
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000));
}

/** «hoy», «ayer» o «hace N días». */
export function daysAgoText(days: number) {
  return days === 0 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`;
}

/**
 * Lo que se copia al mantener pulsado un importe (Q2, revisión móvil 07/12; decisión del autor: solo el número).
 * Sin signo, sin «$» y sin punto de miles, con coma decimal como en la app: «−$1.250,50» → «1250,50».
 * Así se pega en el importe de otra app (banco, hoja de cálculo). Si el banco pide punto decimal, se cambia aquí.
 */
export function moneyCopyText(shown: string) {
  return shown.replace(/[^\d,]/g, '');
}
