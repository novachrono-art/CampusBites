export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIME_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Inspects file header magic bytes so spoofed MIME types or extensions are rejected.
 * Returns 'jpeg' | 'png' | 'webp' | null.
 */
export function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // WebP: RIFF????WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

export function buildCanteenUploadFolder(canteenId) {
  const safeId = String(canteenId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  return `campusbites/canteens/${safeId}`;
}

/**
 * Verifies a Cloudinary public_id belongs strictly inside the target canteen folder
 * so managers cannot delete assets owned by another canteen.
 */
export function isAssetOwnedByCanteen(storageRef, canteenId) {
  if (typeof storageRef !== 'string' || !storageRef.trim()) return false;
  const normalized = storageRef.trim();
  if (normalized.includes('..')) return false;
  const prefix = `${buildCanteenUploadFolder(canteenId)}/`;
  return normalized.startsWith(prefix);
}

/**
 * Injects Cloudinary transformation flags (`f_auto,q_auto,c_fill,w_<width>`) on
 * HTTPS res.cloudinary.com delivery URLs. Non-Cloudinary URLs are returned unchanged.
 */
export function buildOptimisedImageUrl(rawUrl, { width = 800, height } = {}) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.hostname !== 'res.cloudinary.com') return rawUrl.trim();

  const marker = '/image/upload/';
  const idx = parsed.pathname.indexOf(marker);
  if (idx === -1) return parsed.toString();

  const afterMarker = parsed.pathname.slice(idx + marker.length);
  // Avoid double-transforming URLs that already specify f_auto / q_auto.
  if (afterMarker.startsWith('f_auto,q_auto')) {
    return parsed.toString();
  }

  const parts = [
    'f_auto',
    'q_auto',
    'c_fill',
    `w_${Math.max(100, Math.min(1600, Math.round(width)))}`,
  ];
  if (height) {
    parts.push(`h_${Math.max(100, Math.min(1600, Math.round(height)))}`);
  }
  parsed.pathname = `${parsed.pathname.slice(0, idx + marker.length)}${parts.join(',')}/${afterMarker}`;
  return parsed.toString();
}
