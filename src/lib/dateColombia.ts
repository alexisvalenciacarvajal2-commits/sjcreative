/**
 * Utilidades de fecha y hora ancladas a la zona horaria oficial de Colombia (America/Bogota, UTC-5).
 * Evita el error de cambio de día a las 19:00 hora local que ocurre al usar `new Date().toISOString().split('T')[0]`.
 */

export const COLOMBIA_TIMEZONE = 'America/Bogota';

const colombiaDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: COLOMBIA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const colombiaTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: COLOMBIA_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/**
 * Retorna la fecha en formato YYYY-MM-DD en hora oficial de Colombia (America/Bogota).
 */
export function getColombiaDateIso(date: Date = new Date()): string {
  try {
    const formatted = colombiaDateFormatter.format(date);
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      return formatted;
    }
  } catch {
    // Fallback determinístico UTC-5 (Colombia no usa horario de verano)
  }
  const utcMinus5 = new Date(date.getTime() - 5 * 60 * 60 * 1000);
  const y = utcMinus5.getUTCFullYear();
  const m = String(utcMinus5.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcMinus5.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Retorna la fecha en Colombia desplazada en N días (positivos o negativos) en formato YYYY-MM-DD.
 */
export function getColombiaDateOffsetIso(daysOffset: number, base: Date = new Date()): string {
  return getColombiaDateIso(new Date(base.getTime() + daysOffset * 86_400_000));
}

/**
 * Retorna el prefijo mensual YYYY-MM en hora de Colombia.
 */
export function getColombiaMonthPrefix(date: Date = new Date()): string {
  return getColombiaDateIso(date).slice(0, 7);
}

/**
 * Retorna la hora actual HH:mm (24h) en hora oficial de Colombia.
 */
export function getColombiaTimeHHMM(date: Date = new Date()): string {
  try {
    return colombiaTimeFormatter.format(date);
  } catch {
    const utcMinus5 = new Date(date.getTime() - 5 * 60 * 60 * 1000);
    const hh = String(utcMinus5.getUTCHours()).padStart(2, '0');
    const mm = String(utcMinus5.getUTCMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
}
