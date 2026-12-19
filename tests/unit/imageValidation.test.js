import { describe, it, expect } from 'vitest';
import {
  buildCanteenUploadFolder,
  buildOptimisedImageUrl,
  detectImageFormat,
  isAssetOwnedByCanteen,
} from '../../server/utils/imageValidation.js';

const JPEG_HEADER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const WEBP_HEADER = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
]);

describe('imageValidation utilities', () => {
  describe('detectImageFormat', () => {
    it('detects JPEG, PNG, and WebP magic bytes', () => {
      expect(detectImageFormat(JPEG_HEADER)).toBe('jpeg');
      expect(detectImageFormat(PNG_HEADER)).toBe('png');
      expect(detectImageFormat(WEBP_HEADER)).toBe('webp');
    });

    it('rejects spoofed text, short buffers, and non-image payloads', () => {
      expect(detectImageFormat(Buffer.from('<html><script>alert(1)</script></html>'))).toBeNull();
      expect(detectImageFormat(Buffer.from([0xff, 0xd8, 0xff]))).toBeNull();
      expect(detectImageFormat(null)).toBeNull();
      expect(detectImageFormat('not-a-buffer')).toBeNull();
    });
  });

  describe('canteen folder & ownership checks', () => {
    it('builds sanitised upload folder paths', () => {
      expect(buildCanteenUploadFolder('canteen_1')).toBe('campusbites/canteens/canteen_1');
      expect(buildCanteenUploadFolder('canteen/../../admin')).toBe(
        'campusbites/canteens/canteenadmin'
      );
    });

    it('allows assets strictly inside the target canteen folder', () => {
      expect(isAssetOwnedByCanteen('campusbites/canteens/canteen_1/abc123', 'canteen_1')).toBe(
        true
      );
    });

    it('blocks cross-canteen references and path traversal attempts', () => {
      expect(isAssetOwnedByCanteen('campusbites/canteens/canteen_2/abc123', 'canteen_1')).toBe(
        false
      );
      expect(
        isAssetOwnedByCanteen('campusbites/canteens/canteen_1/../canteen_2/abc', 'canteen_1')
      ).toBe(false);
      expect(isAssetOwnedByCanteen('campusbites/canteens/canteen_10/abc', 'canteen_1')).toBe(false);
      expect(isAssetOwnedByCanteen('', 'canteen_1')).toBe(false);
    });
  });

  describe('buildOptimisedImageUrl', () => {
    it('injects Cloudinary f_auto,q_auto,c_fill transformations', () => {
      const url =
        'https://res.cloudinary.com/demo/image/upload/v1700000000/campusbites/canteens/c1/dish.jpg';
      expect(buildOptimisedImageUrl(url, { width: 400, height: 300 })).toBe(
        'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_fill,w_400,h_300/v1700000000/campusbites/canteens/c1/dish.jpg'
      );
    });

    it('avoids double-transforming already optimised URLs', () => {
      const url =
        'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_fill,w_400/dish.jpg';
      expect(buildOptimisedImageUrl(url, { width: 800 })).toBe(url);
    });

    it('returns non-Cloudinary HTTPS URLs unchanged and rejects unsafe protocols', () => {
      expect(buildOptimisedImageUrl('https://images.example.com/dosa.jpg', { width: 400 })).toBe(
        'https://images.example.com/dosa.jpg'
      );
      expect(
        buildOptimisedImageUrl('http://res.cloudinary.com/demo/image/upload/a.jpg')
      ).toBeNull();
      expect(buildOptimisedImageUrl('javascript:alert(1)')).toBeNull();
    });
  });
});
