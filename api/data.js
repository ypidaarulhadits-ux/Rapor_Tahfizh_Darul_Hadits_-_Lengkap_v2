// Penghubung Vercel -> Apps Script. Alamat dan kunci hanya ada di server.
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metode tidak diizinkan.' });
  const { APPS_SCRIPT_URL, API_KEY } = process.env;
  if (!APPS_SCRIPT_URL || !API_KEY) return res.status(500).json({ error: 'APPS_SCRIPT_URL / API_KEY belum diisi di Vercel.' });
  try {
    const { email, kode, aksi, nama, kelas, nilai } = req.body || {};
    const r = await fetch(APPS_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ key: API_KEY, email, kode, aksi, nama, kelas, nilai }) });
    return res.status(200).json(await r.json());
  } catch (e) {
    return res.status(502).json({ error: 'Spreadsheet tidak merespons. Periksa deployment Apps Script.' });
  }
};
