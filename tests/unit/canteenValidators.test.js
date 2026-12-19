import { describe, it, expect } from 'vitest';
import {
  adminUpdateCanteenBodySchema,
  createCanteenBodySchema,
  listPublicCanteensQuerySchema,
  managerUpdateCanteenBodySchema,
} from '../../server/validators/canteen.validator.js';

describe('canteen Zod validators', () => {
  it('accepts valid create canteen payload and bounds defaults', () => {
    const parsed = createCanteenBodySchema.parse({
      name: 'Banyan Courtyard Canteen',
      campusLocation: 'Central Lawn',
      campusZone: 'Central Campus',
      coverImage: { url: 'https://res.cloudinary.com/demo/image/upload/sample.jpg' },
      openingHours: [{ dayOfWeek: 1, openTime: '08:00', closeTime: '20:30', isClosed: false }],
    });
    expect(parsed.manualStatus).toBe('auto');
    expect(parsed.description).toBe('');
  });

  it('rejects non-HTTPS cover image URLs and javascript schemes', () => {
    const httpRes = createCanteenBodySchema.safeParse({
      name: 'Test Canteen',
      campusLocation: 'Block A',
      coverImage: { url: 'http://example.com/photo.jpg' },
    });
    const jsRes = createCanteenBodySchema.safeParse({
      name: 'Test Canteen',
      campusLocation: 'Block A',
      coverImage: { url: 'javascript:alert(1)' },
    });
    expect(httpRes.success).toBe(false);
    expect(jsRes.success).toBe(false);
  });

  it('rejects duplicate dayOfWeek entries in openingHours', () => {
    const result = createCanteenBodySchema.safeParse({
      name: 'Test Canteen',
      campusLocation: 'Block A',
      openingHours: [
        { dayOfWeek: 1, openTime: '08:00', closeTime: '20:00', isClosed: false },
        { dayOfWeek: 1, openTime: '09:00', closeTime: '18:00', isClosed: false },
      ],
    });
    expect(result.success).toBe(false);
  });

  it('blocks managers from updating name, slug, isActive, or managerIds', () => {
    expect(managerUpdateCanteenBodySchema.safeParse({ name: 'Renamed' }).success).toBe(false);
    expect(managerUpdateCanteenBodySchema.safeParse({ slug: 'new-slug' }).success).toBe(false);
    expect(managerUpdateCanteenBodySchema.safeParse({ isActive: false }).success).toBe(false);
    expect(managerUpdateCanteenBodySchema.safeParse({ managerIds: ['u1'] }).success).toBe(false);
    expect(
      managerUpdateCanteenBodySchema.safeParse({ description: 'Freshly updated description.' })
        .success
    ).toBe(true);
  });

  it('rejects empty admin updates and clamps pagination limit max 50', () => {
    expect(adminUpdateCanteenBodySchema.safeParse({}).success).toBe(false);
    expect(listPublicCanteensQuerySchema.safeParse({ limit: '51' }).success).toBe(false);
    expect(
      listPublicCanteensQuerySchema.parse({ page: '2', limit: '10', openNow: 'true' })
    ).toEqual({ page: 2, limit: 10, openNow: true });
  });
});
