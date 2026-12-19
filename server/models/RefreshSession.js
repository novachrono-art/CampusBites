import mongoose from 'mongoose';

export const REFRESH_REVOKE_REASONS = Object.freeze([
  'logout',
  'logout_all',
  'rotation',
  'reuse_detected',
  'password_reset',
  'suspended',
]);

const refreshSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required'],
    },
    tokenHash: {
      type: String,
      required: [true, 'tokenHash is required'],
      select: false,
      minlength: [32, 'tokenHash must be a valid cryptographic hash'],
      maxlength: [128, 'tokenHash cannot exceed 128 characters'],
    },
    familyId: {
      type: String,
      required: [true, 'familyId is required'],
      trim: true,
      maxlength: [64, 'familyId cannot exceed 64 characters'],
    },
    replacedByHash: {
      type: String,
      select: false,
      default: null,
      maxlength: [128, 'replacedByHash cannot exceed 128 characters'],
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedReason: {
      type: String,
      enum: {
        values: [...REFRESH_REVOKE_REASONS, null],
        message: 'Invalid revocation reason',
      },
      default: null,
    },
    expiresAt: {
      type: Date,
      required: [true, 'expiresAt is required'],
    },
    userAgent: {
      type: String,
      trim: true,
      maxlength: [256, 'userAgent cannot exceed 256 characters'],
      default: '',
    },
    ipHash: {
      type: String,
      maxlength: [128, 'ipHash cannot exceed 128 characters'],
      default: '',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.tokenHash;
        delete ret.replacedByHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

refreshSessionSchema.index({ tokenHash: 1 }, { name: 'uniq_refresh_token_hash', unique: true });
refreshSessionSchema.index({ userId: 1, revokedAt: 1 }, { name: 'idx_refresh_user_active' });
refreshSessionSchema.index({ familyId: 1 }, { name: 'idx_refresh_family' });
// MongoDB TTL automatically deletes expired refresh sessions.
refreshSessionSchema.index(
  { expiresAt: 1 },
  { name: 'ttl_refresh_session_expiry', expireAfterSeconds: 0 }
);

export const RefreshSession =
  mongoose.models.RefreshSession || mongoose.model('RefreshSession', refreshSessionSchema);
