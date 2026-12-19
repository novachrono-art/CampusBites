import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { buildOptimisedImageUrl } from '../../utils/imageValidation.js';

function signParams(params, apiSecret) {
  const canonical = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== '')
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${canonical}${apiSecret}`).digest('hex');
}

/**
 * Configurable Cloudinary REST adapter using native fetch and SHA-1 request signing.
 * Fails honestly with 503 SERVICE_NOT_CONFIGURED whenever credentials are absent.
 */
export function createCloudinaryProvider({ envConfig = env, fetchImpl = fetch } = {}) {
  function isConfigured() {
    return Boolean(
      envConfig.CLOUDINARY_CLOUD_NAME &&
      envConfig.CLOUDINARY_API_KEY &&
      envConfig.CLOUDINARY_API_SECRET
    );
  }

  function assertConfigured() {
    if (!isConfigured()) {
      throw AppError.serviceNotConfigured('Image storage service', envConfig.missing.cloudinary);
    }
  }

  async function uploadImage({ buffer, mimeType, folder, format }) {
    assertConfigured();

    const cloudName = envConfig.CLOUDINARY_CLOUD_NAME;
    const apiKey = envConfig.CLOUDINARY_API_KEY;
    const apiSecret = envConfig.CLOUDINARY_API_SECRET;
    const timestamp = Math.floor(Date.now() / 1000);

    const signPayload = { folder, timestamp };
    const signature = signParams(signPayload, apiSecret);

    const formData = new FormData();
    const ext = format === 'jpeg' ? 'jpg' : format || 'jpg';
    const blob = new Blob([buffer], { type: mimeType || `image/${format || 'jpeg'}` });
    formData.append('file', blob, `dish-upload.${ext}`);
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('folder', folder);
    formData.append('signature', signature);

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      body: formData,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.secure_url || !data?.public_id) {
      throw new AppError(
        502,
        'IMAGE_UPLOAD_FAILED',
        data?.error?.message || 'Image upload failed at the storage provider.'
      );
    }

    return {
      imageUrl: data.secure_url,
      optimisedUrl: buildOptimisedImageUrl(data.secure_url, { width: 800, height: 600 }),
      thumbnailUrl: buildOptimisedImageUrl(data.secure_url, { width: 400, height: 300 }),
      storageRef: data.public_id,
      width: Number(data.width || 0),
      height: Number(data.height || 0),
      bytes: Number(data.bytes || buffer.length),
      format: data.format || format || '',
    };
  }

  async function deleteImage(publicId) {
    assertConfigured();

    const cloudName = envConfig.CLOUDINARY_CLOUD_NAME;
    const apiKey = envConfig.CLOUDINARY_API_KEY;
    const apiSecret = envConfig.CLOUDINARY_API_SECRET;
    const timestamp = Math.floor(Date.now() / 1000);

    const signPayload = { public_id: publicId, timestamp };
    const signature = signParams(signPayload, apiSecret);

    const formData = new FormData();
    formData.append('public_id', publicId);
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('signature', signature);

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`;
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      body: formData,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new AppError(
        502,
        'IMAGE_DELETE_FAILED',
        data?.error?.message || 'Unable to delete image from storage provider.'
      );
    }

    return {
      deleted: data?.result === 'ok',
      result: data?.result || 'unknown',
    };
  }

  return {
    isConfigured,
    assertConfigured,
    uploadImage,
    deleteImage,
  };
}
