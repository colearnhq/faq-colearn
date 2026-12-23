// FAQ images live in a public Supabase Storage bucket, but the FAQ itself keeps a relative path
// (/uploads/<file>): the Live Chat widget only accepts images of this site, and the storage can
// move without touching the FAQ rows. api/image.js serves those paths.
const BUCKET = 'faq-images';
const PUBLIC_PREFIX = '/uploads/';
// Vercel refuses request bodies over 4.5 MB; the admin page compresses before uploading.
const MAX_BYTES = 4 * 1024 * 1024;
const FILE_NAME = /^[a-z0-9][a-z0-9-]*\.(jpg|png|webp)$/;

// The type comes from the bytes, never from the name or headers the client sent.
function sniffImage(buffer) {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', contentType: 'image/jpeg' };
  }
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: 'png', contentType: 'image/png' };
  }
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') {
    return { ext: 'webp', contentType: 'image/webp' };
  }
  return null;
}

function slugify(name) {
  return String(name || '')
    .replace(/\.[^.]*$/, '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '') || 'gambar';
}

module.exports = { BUCKET, PUBLIC_PREFIX, MAX_BYTES, FILE_NAME, sniffImage, slugify };
