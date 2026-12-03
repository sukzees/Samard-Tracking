type DateValue = Date | string | number | { toDate: () => Date } | null | undefined;

function asDate(value: DateValue) {
  if (value == null || value === '') return null;
  if (value instanceof Date) return value;
  if (typeof value === 'object') return value.toDate();
  return new Date(value);
}

const pad = (value: number) => String(value).padStart(2, '0');

export function formatDate(value: DateValue): string {
  if (typeof value === 'string') {
    const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (isoDate) return `${isoDate[3]}/${isoDate[2]}/${isoDate[1]}`;
  }

  const date = asDate(value);
  if (!date || Number.isNaN(date.getTime())) return '';
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${String(date.getFullYear()).padStart(4, '0')}`;
}

export function formatDateTime(value: DateValue): string {
  const date = asDate(value);
  if (!date || Number.isNaN(date.getTime())) return '';
  return `${formatDate(date)} ${date.toLocaleTimeString()}`;
}

export function parseDateInput(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, day, month, year] = match;
  if (year === '0000') return null;
  const iso = `${year}-${month}-${day}`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}
