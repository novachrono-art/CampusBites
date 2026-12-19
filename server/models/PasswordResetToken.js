import mongoose from 'mongoose';

const passwordResetTokenSchema = new mongoose.Schema(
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
    usedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: [true, 'expiresAt is required'],
    },
    requestedIpHash: {
      type: String,
      maxlength: [128, 'requestedIpHash cannot exceed 128 characters'],
      default: '',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.tokenHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

passwordResetTokenSchema.index({ tokenHash: 1 }, { name: 'uniq_reset_token_hash', unique: true });
passwordResetTokenSchema.index({ userId: 1, usedAt: 1 }, { name: 'idx_reset_user_unused' });
// MongoDB TTL automatically deletes expired password reset tokens.
passwordResetTokenSchema.index(
  { expiresAt: 1 },
  { name: 'ttl_password_reset_expiry', expireAfterSeconds: 0 }
);

export const PasswordResetToken =
  mongoose.models.PasswordResetToken ||
  mongoose.model('PasswordResetToken', passwordResetTokenSchema);
