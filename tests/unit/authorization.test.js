import { describe, it, expect } from 'vitest';
import { requireRoles } from '../../server/middleware/authorize.js';
import { requireCanteenAccess } from '../../server/middleware/canteenAccess.js';
import { requireOwnerOrAdmin } from '../../server/middleware/ownership.js';
import { createCsrfOriginCheck } from '../../server/middleware/csrfOriginCheck.js';

function runMiddleware(mw, req) {
  return new Promise((resolve) => {
    mw(req, {}, (err) => resolve(err || null));
  });
}

describe('authorization & CSRF middleware', () => {
  it('enforces role-based access control', async () => {
    const guard = requireRoles('canteen_manager', 'admin');

    const unauth = await runMiddleware(guard, {});
    expect(unauth?.statusCode).toBe(401);

    const studentErr = await runMiddleware(guard, { user: { id: 'u1', role: 'student' } });
    expect(studentErr?.statusCode).toBe(403);

    const managerErr = await runMiddleware(guard, { user: { id: 'u2', role: 'canteen_manager' } });
    expect(managerErr).toBeNull();

    const adminErr = await runMiddleware(guard, { user: { id: 'u3', role: 'admin' } });
    expect(adminErr).toBeNull();
  });

  it('restricts canteen managers strictly to assigned canteens', async () => {
    const guard = requireCanteenAccess((req) => req.params.canteenId);

    const assigned = await runMiddleware(guard, {
      user: { id: 'm1', role: 'canteen_manager', assignedCanteenIds: ['c1', 'c2'] },
      params: { canteenId: 'c1' },
    });
    expect(assigned).toBeNull();

    const unassigned = await runMiddleware(guard, {
      user: { id: 'm1', role: 'canteen_manager', assignedCanteenIds: ['c1'] },
      params: { canteenId: 'c9' },
    });
    expect(unassigned?.statusCode).toBe(403);

    const student = await runMiddleware(guard, {
      user: { id: 's1', role: 'student', assignedCanteenIds: [] },
      params: { canteenId: 'c1' },
    });
    expect(student?.statusCode).toBe(403);

    const admin = await runMiddleware(guard, {
      user: { id: 'a1', role: 'admin', assignedCanteenIds: [] },
      params: { canteenId: 'c9' },
    });
    expect(admin).toBeNull();
  });

  it('enforces owner-or-admin checks', async () => {
    const guard = requireOwnerOrAdmin((req) => req.params.userId);

    expect(
      await runMiddleware(guard, { user: { id: 'u1', role: 'student' }, params: { userId: 'u1' } })
    ).toBeNull();

    const other = await runMiddleware(guard, {
      user: { id: 'u1', role: 'student' },
      params: { userId: 'u2' },
    });
    expect(other?.statusCode).toBe(403);

    expect(
      await runMiddleware(guard, { user: { id: 'a1', role: 'admin' }, params: { userId: 'u2' } })
    ).toBeNull();
  });

  it('blocks cross-origin CSRF requests while allowing same-origin and configured origins', async () => {
    const csrf = createCsrfOriginCheck({
      allowedOrigins: ['https://campusbites.example.com'],
    });

    const evilReq = {
      method: 'POST',
      get: (header) => {
        const map = { origin: 'https://evil.example.com', host: 'api.campusbites.local' };
        return map[header.toLowerCase()];
      },
    };
    const evilErr = await runMiddleware(csrf, evilReq);
    expect(evilErr?.statusCode).toBe(403);

    const nullOriginReq = {
      method: 'POST',
      get: (header) => (header.toLowerCase() === 'origin' ? 'null' : 'api.campusbites.local'),
    };
    const nullErr = await runMiddleware(csrf, nullOriginReq);
    expect(nullErr?.statusCode).toBe(403);

    const sameOriginReq = {
      method: 'POST',
      get: (header) => {
        const map = { origin: 'https://api.campusbites.local', host: 'api.campusbites.local' };
        return map[header.toLowerCase()];
      },
    };
    expect(await runMiddleware(csrf, sameOriginReq)).toBeNull();

    const allowedReq = {
      method: 'POST',
      get: (header) => {
        const map = {
          origin: 'https://campusbites.example.com',
          host: 'api.campusbites.local',
        };
        return map[header.toLowerCase()];
      },
    };
    expect(await runMiddleware(csrf, allowedReq)).toBeNull();
  });
});
