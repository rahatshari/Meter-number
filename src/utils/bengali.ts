import { Customer } from '../types';

export function toBengaliNum(str: string | number | null | undefined): string {
  if (str === null || str === undefined) return '';
  const bnDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(str).replace(/[0-9]/g, (d) => bnDigits[Number(d)]);
}

export function toEnglishNum(str: string | number | null | undefined): string {
  if (str === null || str === undefined) return '';
  const bnMap: Record<string, string> = {
    '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
    '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
  };
  return String(str).replace(/[০-৯]/g, (d) => bnMap[d]);
}

export function normalizePhone(num: string | number | null | undefined): string {
  if (!num) return '';
  let digits = toEnglishNum(String(num)).replace(/\D/g, '');
  if (digits.startsWith('880')) digits = digits.substring(2);
  if (!digits.startsWith('0') && digits.length === 10) digits = '0' + digits;
  return digits;
}

export function normalizeSms(s: string | number | null | undefined): string {
  if (!s) return '';
  return toEnglishNum(String(s)).replace(/[\s\-_]/g, '').toLowerCase();
}

export const DUE_REOPEN_AFTER_DAYS = 20;

const BN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

export interface BillCycleInfo {
  cycleKey: string;
  cycleYear: number;
  cycleMonthIndex: number;
  dueDayNum: number;
  clampedDueDay: number;
  dueDateStart: Date;
  dueDateEnd: Date;
  reopenDate: Date;
}

function buildCycleForMonth(year: number, monthIndex: number, dueDayNum: number): BillCycleInfo {
  const base = new Date(year, monthIndex, 1);
  const y = base.getFullYear();
  const m = base.getMonth();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const clampedDueDay = Math.min(dueDayNum, daysInMonth);
  const dueDateStart = new Date(y, m, clampedDueDay, 0, 0, 0, 0);
  const dueDateEnd = new Date(y, m, clampedDueDay, 23, 59, 59, 999);
  const reopenDate = new Date(y, m, clampedDueDay + DUE_REOPEN_AFTER_DAYS, 0, 0, 0, 0);

  return {
    cycleKey: `${y}-${m + 1}`,
    cycleYear: y,
    cycleMonthIndex: m,
    dueDayNum,
    clampedDueDay,
    dueDateStart,
    dueDateEnd,
    reopenDate,
  };
}

/**
 * Determines the active billing cycle for a customer based on their `dueDate` (last date).
 * After a bill is paid for a cycle, it remains Paid until `dueDate + 20 days`, at which point
 * the next month's billing cycle becomes active and shows `বকেয়া` again.
 */
export function getActiveBillCycle(
  dueDayString: string | undefined,
  now: Date = new Date()
): BillCycleInfo | null {
  if (!dueDayString) return null;
  const dueDayNum = parseInt(toEnglishNum(String(dueDayString)).trim(), 10);
  if (isNaN(dueDayNum) || dueDayNum < 1 || dueDayNum > 31) return null;

  const y = now.getFullYear();
  const m = now.getMonth();
  const nowMs = now.getTime();

  const prevCycle = buildCycleForMonth(y, m - 1, dueDayNum);
  if (nowMs < prevCycle.reopenDate.getTime()) {
    return prevCycle;
  }

  const currCycle = buildCycleForMonth(y, m, dueDayNum);
  if (nowMs < currCycle.reopenDate.getTime()) {
    return currCycle;
  }

  return buildCycleForMonth(y, m + 1, dueDayNum);
}

export function getCurrentMonthStr(now: Date = new Date()): string {
  return `${now.getFullYear()}-${now.getMonth() + 1}`;
}

export function getActiveBillCycleKey(
  dueDayString: string | undefined,
  now: Date = new Date()
): string {
  const cycle = getActiveBillCycle(dueDayString, now);
  return cycle ? cycle.cycleKey : getCurrentMonthStr(now);
}

/**
 * Compares two YYYY-M cycle strings numerically (e.g. "2026-10" > "2026-9").
 */
export function compareCycleKeys(a: string | undefined, b: string | undefined): number {
  const parse = (s?: string): [number, number] => {
    if (!s) return [0, 0];
    const parts = s.trim().split('-');
    if (parts.length !== 2) return [0, 0];
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (isNaN(y) || isNaN(m)) return [0, 0];
    return [y, m];
  };
  const [ya, ma] = parse(a);
  const [yb, mb] = parse(b);
  if (ya !== yb) return ya - yb;
  return ma - mb;
}

/**
 * Returns true if the customer's active billing cycle is marked paid.
 * Automatically returns false (`বকেয়া`) once 20 days pass after the cycle's `dueDate`.
 */
export function isCustomerPaidThisMonth(c: Customer, now: Date = new Date()): boolean {
  if (!c || !c.lastPaidMonth) return false;
  const activeKey = getActiveBillCycleKey(c.dueDate, now);
  return c.lastPaidMonth === activeKey;
}

/**
 * Returns true if the customer is currently unpaid AND today is on or past the active cycle's `dueDate`.
 */
export function isCustomerDueTodayOrOverdue(c: Customer, now: Date = new Date()): boolean {
  if (!c || isCustomerPaidThisMonth(c, now)) return false;
  const cycle = getActiveBillCycle(c.dueDate, now);
  if (!cycle) return false;
  return now.getTime() >= cycle.dueDateStart.getTime();
}

export interface CountdownResult {
  type: 'paid' | 'over' | 'warning' | 'safe';
  dueDayBn: string;
  message: string;
  daysBn?: string;
  hoursBn?: string;
}

export function getCountdownStatus(
  dueDayString: string | undefined,
  isPaid: boolean,
  now: Date = new Date()
): CountdownResult | null {
  const cycle = getActiveBillCycle(dueDayString, now);
  if (!cycle) return null;

  const dueDayBn = toBengaliNum(cycle.dueDayNum);

  if (isPaid) {
    const reopenDayBn = toBengaliNum(cycle.reopenDate.getDate());
    const reopenMonthBn = BN_MONTHS[cycle.reopenDate.getMonth()];
    return {
      type: 'paid',
      dueDayBn,
      message: `${dueDayBn} তারিখ · পরিশোধিত (${reopenDayBn} ${reopenMonthBn} আবার বকেয়া উঠবে)`,
    };
  }

  const diff = cycle.dueDateEnd.getTime() - now.getTime();

  if (diff < 0) {
    return {
      type: 'over',
      dueDayBn,
      message: `${dueDayBn} তারিখ · বিলের সময় শেষ! দ্রুত পরিশোধ করুন`,
    };
  }

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const daysBn = toBengaliNum(days);
  const hoursBn = toBengaliNum(hours);

  if (days === 0) {
    return {
      type: 'warning',
      dueDayBn,
      daysBn,
      hoursBn,
      message: `${dueDayBn} তারিখ · আর মাত্র ${hoursBn} ঘণ্টা বাকি!`,
    };
  }

  return {
    type: 'safe',
    dueDayBn,
    daysBn,
    hoursBn,
    message: `${dueDayBn} তারিখ · আর ${daysBn} দিন ${hoursBn} ঘণ্টা বাকি`,
  };
}
