import { AppError } from '../utils/AppError.js';
import { hashPassword } from '../utils/crypto.js';
import { provisionAdminInputSchema } from '../validators/admin.validator.js';

/**
 * Creates the initial administrator account from manually supplied credentials.
 * Never uses default/hardcoded passwords; requires explicit validated input.
 */
export function createAdminProvisionService({
  adminUserRepo,
  auditRepo,
  hashRounds = 12,
  logger,
}) {
  async function provisionInitialAdmin(input) {
    const parsed = provisionAdminInputSchema.safeParse(input);
    if (!parsed.success) {
      const details = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'input',
        message: issue.message,
      }));
      throw AppError.badRequest('Invalid administrator credentials.', details);
    }

    const { name, email, password } = parsed.data;
    const existing = await adminUserRepo.findByEmail(email);
    if (existing) {
      throw AppError.conflict('An account with this email address already exists.', [
        { field: 'email', message: 'Email address is already registered.' },
      ]);
    }

    const passwordHash = await hashPassword(password, hashRounds);
    const created = await adminUserRepo.create({
      name,
      email,
      passwordHash,
      role: 'admin',
      isEmailVerified: true,
      isPhoneVerified: false,
      accountStatus: 'active',
    });

    const userId = String(created._id ?? created.id);

    if (auditRepo?.create) {
      try {
        await auditRepo.create({
          actorId: null,
          actorRole: 'system',
          actorName: 'Provisioning CLI',
          action: 'admin.provisioned',
          targetType: 'user',
          targetId: userId,
          summary: 'Initial administrator account provisioned from manual credentials.',
          metadata: { email, role: 'admin' },
          requestId: '',
        });
      } catch (err) {
        logger?.warn?.('Failed to write provisioning audit entry', {
          errorName: err?.name,
          errorCode: err?.code,
        });
      }
    }

    return {
      id: userId,
      name: created.name,
      email: created.email,
      role: created.role,
      accountStatus: created.accountStatus,
      isEmailVerified: Boolean(created.isEmailVerified),
    };
  }

  return { provisionInitialAdmin };
}
