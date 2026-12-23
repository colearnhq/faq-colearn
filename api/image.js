const { BUCKET, FILE_NAME } = require('./_lib/images');

// /uploads/<file> (see vercel.json) -> the file in the public Supabase Storage bucket.
module.exports = (req, res) => {
  const name = req.query.name;
  if (typeof name !== 'string' || !FILE_NAME.test(name)) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  const base = String(process.env.SUPABASE_BASE_URL).replace(/\/+$/, '');
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
  res.setHeader('Location', `${base}/storage/v1/object/public/${BUCKET}/${name}`);
  res.status(302).end();
};
