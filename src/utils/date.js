const pad = (n) => String(n).padStart(2, '0');

// Tanggal 1 pada bulan dari string 'YYYY-MM-DD' -> 'YYYY-MM-01'
const firstOfMonth = (dateStr) => `${dateStr.slice(0, 7)}-01`;

// Tanggal 1 bulan berikutnya, dipakai sebagai batas eksklusif rentang bulan
const firstOfNextMonth = (dateStr) => {
  const year = Number(dateStr.slice(0, 4));
  const month = Number(dateStr.slice(5, 7)); // 1..12
  return month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`;
};

// Validasi tanggal kalender nyata (menolak 2026-02-30, dst.)
const isRealDate = (str) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};

module.exports = { firstOfMonth, firstOfNextMonth, isRealDate };
