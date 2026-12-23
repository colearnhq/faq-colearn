const crypto = require('crypto');
const { getSupabaseAdmin } = require('../_lib/supabase-admin');
const { isAuthenticated } = require('../_lib/auth');
const { BUCKET, PUBLIC_PREFIX, MAX_BYTES, sniffImage, slugify } = require('../_lib/images');

// POST the image bytes as application/octet-stream, ?name=<original file name>.
module.exports = async (req, res) => {
  if (!isAuthenticated(req)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const buffer = req.body;
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    res.status(400).json({ error: 'File gambar kosong' });
    return;
  }
  if (buffer.length > MAX_BYTES) {
    res.status(413).json({ error: 'Gambar terlalu besar (maksimal 4 MB)' });
    return;
  }
  const image = sniffImage(buffer);
  if (!image) {
    res.status(400).json({ error: 'Format harus JPG, PNG, atau WebP' });
    return;
  }

  let supabase;
  try {
    supabase = getSupabaseAdmin();
  } catch (e) {
    res.status(500).json({ error: e.message });
    return;
  }

  // Always a new name: files are cached for a year, so a replaced image needs a new URL.
  const file = `${slugify(req.query.name)}-${crypto.randomBytes(4).toString('hex')}.${image.ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(file, buffer, {
    contentType: image.contentType,
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) {
    res.status(500).json({ error: `Upload gagal: ${error.message}` });
    return;
  }
  res.status(201).json({ path: PUBLIC_PREFIX + file });
};
