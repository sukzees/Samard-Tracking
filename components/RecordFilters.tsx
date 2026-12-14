'use client';

import { useState } from 'react';
import { useLanguage } from './LanguageProvider';

function dateKey(value: unknown): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const raw = value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function' ? value.toDate() : value;
  const date = raw instanceof Date ? raw : typeof raw === 'string' ? new Date(raw) : null;
  if (!date || !Number.isFinite(date.getTime())) return '';
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function useRecordFilters<T>(records: T[], getDate: (record: T) => unknown, filterKey: string) {
  const { language } = useLanguage();
  const lo = language === 'lo';
  const [mode, setMode] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [size, setSize] = useState(10);
  const [position, setPosition] = useState({ key: '', page: 1 });
  const key = JSON.stringify([mode, from, to, size, filterKey]);
  const today = dateKey(new Date());
  const invalidRange = mode === 'custom' && from && to && from > to;
  const matches = records.filter(record => {
    if (mode === 'all') return true;
    const date = dateKey(getDate(record));
    if (!date || invalidRange) return false;
    if (mode === 'day') return date === today;
    if (mode === 'month') return date.slice(0, 7) === today.slice(0, 7);
    if (mode === 'year') return date.slice(0, 4) === today.slice(0, 4);
    return (!from || date >= from) && (!to || date <= to);
  });
  const pages = Math.max(1, Math.ceil(matches.length / size));
  const page = Math.min(position.key === key ? position.page : 1, pages);
  const go = (next: number) => setPosition({ key, page: next });
  const field = 'rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2';
  const filters = <div className="mb-4 flex flex-wrap items-end gap-3 text-sm">
    <label className="grid gap-1">{lo ? 'ຊ່ວງວັນທີ' : 'Date range'}
      <select className={field} value={mode} onChange={e => setMode(e.target.value)}>
        <option value="all">{lo ? 'ທັງໝົດ' : 'All dates'}</option>
        <option value="day">{lo ? 'ມື້ນີ້' : 'Today'}</option>
        <option value="month">{lo ? 'ເດືອນນີ້' : 'This month'}</option>
        <option value="year">{lo ? 'ປີນີ້' : 'This year'}</option>
        <option value="custom">{lo ? 'ກຳນົດເອງ' : 'Custom range'}</option>
      </select>
    </label>
    {mode === 'custom' && <>
      <label className="grid gap-1">{lo ? 'ຈາກວັນທີ' : 'From'}<input className={field} type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
      <label className="grid gap-1">{lo ? 'ຫາວັນທີ' : 'To'}<input className={field} type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
      {invalidRange && <p role="alert">{lo ? 'ວັນສິ້ນສຸດຕ້ອງບໍ່ກ່ອນວັນເລີ່ມ' : 'End date must be on or after the start date.'}</p>}
    </>}
    <label className="grid gap-1">{lo ? 'ລາຍການຕໍ່ໜ້າ' : 'Rows per page'}
      <select className={field} value={size} onChange={e => setSize(Number(e.target.value))}>
        {[5, 10, 15, 20, 50, 100].map(n => <option key={n}>{n}</option>)}
      </select>
    </label>
  </div>;
  const pagination = matches.length > 0 && <div className="my-4 flex flex-wrap items-center justify-center gap-3 text-sm">
    <button type="button" className={field + ' disabled:opacity-40'} disabled={page === 1} onClick={() => go(page - 1)}>{lo ? 'ກ່ອນໜ້າ' : 'Previous'}</button>
    <span aria-live="polite">{page} / {pages}</span>
    <button type="button" className={field + ' disabled:opacity-40'} disabled={page === pages} onClick={() => go(page + 1)}>{lo ? 'ຖັດໄປ' : 'Next'}</button>
  </div>;
  return { rows: matches.slice((page - 1) * size, page * size), count: matches.length, filters, pagination };
}
