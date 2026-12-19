import mongoose from 'mongoose';
import {
  EMAIL_REGEX,
  E164_PHONE_REGEX,
  isIntegerInRange,
  normalizeOptionalString,
} from './helpers/validators.js';

export const CHALLENGE_CHANNELS = Object.freeze(['email', 'sms']);
export const CHALLENGE_PURPOSES = Object.freeze(['email_verify', 'phone_verify', 'phone_login']);

const verificationChallengeSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    channel: {
      type: String,
      enum: {
        values: CHALLENGE_CHANNELS,
        message: 'channel must be email or sms',
      },
      required: [true, 'channel is required'],
    },
    purpose: {
      type: String,
      enum: {
        values: CHALLENGE_PURPOSES,
        message: 'Invalid challenge purpose',
      },
      required: [true, 'purpose is required'],
    },
    target: {
      type: String,
      required: [true, 'target is required'],
      set(value) {
        const cleaned = normalizeOptionalString(value);
        if (!cleaned) return cleaned;
        return cleaned.includes('@') ? cleaned.toLowerCase() : cleaned;
      },
    },
    codeHash: {
      type: String,
      required: [true, 'codeHash is required'],
      select: false,
      minlength: [32, 'codeHash must be a valid cryptographic hash'],
      maxlength: [128, 'codeHash cannot exceed 128 characters'],
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'attempts must be an integer',
      },
    },
    maxAttempts: {
      type: Number,
      default: 5,
      validate: {
        validator: (value) => isIntegerInRange(value, 1, 10),
        message: 'maxAttempts must be an integer between 1 and 10',
      },
    },
    consumedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: [true, 'expiresAt is required'],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.codeHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

verificationChallengeSchema.pre('validate', function validateChannelTarget() {
  if (this.channel === 'email' && !EMAIL_REGEX.test(this.target || '')) {
    this.invalidate('target', 'target must be a valid email address for email channel');
  }
  if (this.channel === 'sms' && !E164_PHONE_REGEX.test(this.target || '')) {
    this.invalidate('target', 'target must be a valid E.164 phone number for sms channel');
  }
});

verificationChallengeSchema.index(
  { target: 1, purpose: 1, createdAt: -1 },
  { name: 'idx_challenge_target_purpose' }
);
verificationChallengeSchema.index(
  { userId: 1, purpose: 1 },
  { name: 'idx_challenge_user_purpose' }
);
// MongoDB TTL automatically removes expired OTP/verification challenges.
verificationChallengeSchema.index(
  { expiresAt: 1 },
  { name: 'ttl_verification_challenge_expiry', expireAfterSeconds: 0 }
);

export const VerificationChallenge =
  mongoose.models.VerificationChallenge ||
  mongoose.model('VerificationChallenge', verificationChallengeSchema);
