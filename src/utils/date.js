const pad = (n) => String(n).padStart(2, '0');

// Tanggal lokal hari ini berformat 'YYYY-MM-DD'
const todayStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

// Bulan berjalan berformat 'YYYY-MM'
const currentMonthStr = () => todayStr().slice(0, 7);

// Tanggal 1 pada bulan dari string 'YYYY-MM' atau 'YYYY-MM-DD' -> 'YYYY-MM-01'
const firstOfMonth = (dateStr) => `${dateStr.slice(0, 7)}-01`;

// Tanggal terakhir pada bulan dari string 'YYYY-MM' atau 'YYYY-MM-DD' -> 'YYYY-MM-DD'
const lastOfMonth = (dateOrMonthStr) => {
  const year = Number(dateOrMonthStr.slice(0, 4));
  const month = Number(dateOrMonthStr.slice(5, 7)); // 1..12
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad(month)}-${pad(lastDay)}`;
};

// Tanggal 1 bulan berikutnya, dipakai sebagai batas eksklusif rentang bulan
const firstOfNextMonth = (dateStr) => {
  const year = Number(dateStr.slice(0, 4));
  const month = Number(dateStr.slice(5, 7)); // 1..12
  return month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`;
};

// Selisih hari integer: targetDateStr - fromDateStr (negatif bila sudah lewat)
const diffDays = (targetDateStr, fromDateStr = todayStr()) => {
  const [ty, tm, td] = targetDateStr.split('-').map(Number);
  const [fy, fm, fd] = fromDateStr.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
};

// Validasi format bulan 'YYYY-MM' (01..12)
const isValidMonth = (str) => /^\d{4}-(0[1-9]|1[0-2])$/.test(str);

// Validasi tanggal kalender nyata (menolak 2026-02-30, dst.)
const isRealDate = (str) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};

module.exports = {
  todayStr,
  currentMonthStr,
  firstOfMonth,
  lastOfMonth,
  firstOfNextMonth,
  diffDays,
  isValidMonth,
  isRealDate,
};
