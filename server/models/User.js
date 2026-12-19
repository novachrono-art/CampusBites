import mongoose from 'mongoose';
import {
  EMAIL_REGEX,
  E164_PHONE_REGEX,
  isValidHttpsUrl,
  normalizeOptionalEmail,
  normalizeOptionalString,
} from './helpers/validators.js';

export const USER_ROLES = Object.freeze(['student', 'canteen_manager', 'admin']);
export const ACCOUNT_STATUSES = Object.freeze(['active', 'suspended', 'deleted']);
export const DIET_PREFERENCES = Object.freeze(['all', 'veg', 'non_veg', 'egg']);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      set: normalizeOptionalEmail,
      validate: {
        validator: (value) => value === undefined || EMAIL_REGEX.test(value),
        message: 'Invalid email address format',
      },
    },
    phone: {
      type: String,
      set: normalizeOptionalString,
      validate: {
        validator: (value) => value === undefined || E164_PHONE_REGEX.test(value),
        message: 'Phone number must be in E.164 format (e.g., +919876543210)',
      },
    },
    passwordHash: {
      type: String,
      select: false,
      minlength: [20, 'passwordHash must be a valid hash'],
    },
    role: {
      type: String,
      enum: {
        values: USER_ROLES,
        message: 'Invalid user role',
      },
      default: 'student',
      required: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    isPhoneVerified: {
      type: Boolean,
      default: false,
    },
    accountStatus: {
      type: String,
      enum: {
        values: ACCOUNT_STATUSES,
        message: 'Invalid account status',
      },
      default: 'active',
      required: true,
    },
    assignedCanteenIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Canteen',
        },
      ],
      default: [],
    },
    preferredDiet: {
      type: String,
      enum: {
        values: DIET_PREFERENCES,
        message: 'Invalid dietary preference',
      },
      default: 'all',
    },
    avatarUrl: {
      type: String,
      set: normalizeOptionalString,
      validate: {
        validator: isValidHttpsUrl,
        message: 'Avatar URL must use HTTPS',
      },
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.pre('validate', function ensureContactIdentifier() {
  if (!this.email && !this.phone) {
    this.invalidate('email', 'Either email or phone number is required');
  }
  if (this.role !== 'canteen_manager' && this.assignedCanteenIds?.length > 0) {
    this.assignedCanteenIds = [];
  }
});

// Partial unique indexes allow multiple users without email OR without phone while enforcing uniqueness when present.
userSchema.index(
  { email: 1 },
  {
    name: 'uniq_user_email_partial',
    unique: true,
    partialFilterExpression: { email: { $type: 'string' } },
  }
);
userSchema.index(
  { phone: 1 },
  {
    name: 'uniq_user_phone_partial',
    unique: true,
    partialFilterExpression: { phone: { $type: 'string' } },
  }
);
userSchema.index({ role: 1, accountStatus: 1 }, { name: 'idx_user_role_status' });
userSchema.index({ assignedCanteenIds: 1 }, { name: 'idx_user_assigned_canteens' });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
