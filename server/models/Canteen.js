import mongoose from 'mongoose';
import {
  SLUG_REGEX,
  TIME_24H_REGEX,
  isIntegerInRange,
  isValidHttpsUrl,
  normalizeOptionalString,
} from './helpers/validators.js';

export const CANTEEN_MANUAL_STATUSES = Object.freeze(['auto', 'open', 'temporarily_closed']);

const openingHourSchema = new mongoose.Schema(
  {
    dayOfWeek: {
      type: Number,
      required: true,
      validate: {
        validator: (value) => isIntegerInRange(value, 0, 6),
        message: 'dayOfWeek must be an integer between 0 (Sunday) and 6 (Saturday)',
      },
    },
    openTime: {
      type: String,
      required: true,
      validate: {
        validator: (value) => TIME_24H_REGEX.test(value),
        message: 'openTime must use 24-hour HH:MM format',
      },
    },
    closeTime: {
      type: String,
      required: true,
      validate: {
        validator: (value) => TIME_24H_REGEX.test(value),
        message: 'closeTime must use 24-hour HH:MM format',
      },
    },
    isClosed: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const coverImageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      set: normalizeOptionalString,
      validate: {
        validator: isValidHttpsUrl,
        message: 'Cover image URL must use HTTPS',
      },
    },
    storageRef: {
      type: String,
      set: normalizeOptionalString,
      maxlength: [256, 'storageRef cannot exceed 256 characters'],
    },
  },
  { _id: false }
);

const canteenSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Canteen name is required'],
      trim: true,
      minlength: [2, 'Canteen name must be at least 2 characters'],
      maxlength: [80, 'Canteen name cannot exceed 80 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Canteen slug is required'],
      trim: true,
      lowercase: true,
      validate: {
        validator: (value) => SLUG_REGEX.test(value),
        message: 'Canteen slug must be lowercase kebab-case',
      },
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },
    campusLocation: {
      type: String,
      required: [true, 'Campus location is required'],
      trim: true,
      minlength: [2, 'Campus location must be at least 2 characters'],
      maxlength: [160, 'Campus location cannot exceed 160 characters'],
    },
    campusZone: {
      type: String,
      trim: true,
      maxlength: [80, 'Campus zone cannot exceed 80 characters'],
      default: '',
    },
    openingHours: {
      type: [openingHourSchema],
      default: [],
      validate: {
        validator(entries) {
          const days = entries.map((entry) => entry.dayOfWeek);
          return new Set(days).size === days.length;
        },
        message: 'openingHours cannot contain duplicate dayOfWeek entries',
      },
    },
    coverImage: {
      type: coverImageSchema,
      default: () => ({}),
    },
    managerIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
      ],
      default: [],
      set(ids) {
        if (!Array.isArray(ids)) return [];
        const seen = new Set();
        return ids.filter((id) => {
          const key = String(id);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      },
    },
    manualStatus: {
      type: String,
      enum: {
        values: CANTEEN_MANUAL_STATUSES,
        message: 'Invalid manual status',
      },
      default: 'auto',
    },
    statusNote: {
      type: String,
      trim: true,
      maxlength: [200, 'Status note cannot exceed 200 characters'],
      default: '',
    },
    dishCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    avgRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    totalReviews: {
      type: Number,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

canteenSchema.pre('save', function syncArchiveTimestamp() {
  if (this.isModified('isActive')) {
    this.archivedAt = this.isActive ? null : this.archivedAt || new Date();
  }
});

canteenSchema.index({ slug: 1 }, { name: 'uniq_canteen_slug', unique: true });
canteenSchema.index({ isActive: 1, campusZone: 1, name: 1 }, { name: 'idx_canteen_active_zone' });
canteenSchema.index({ managerIds: 1 }, { name: 'idx_canteen_managers' });
canteenSchema.index(
  { name: 'text', campusLocation: 'text', description: 'text' },
  {
    name: 'txt_canteen_search',
    weights: { name: 10, campusLocation: 5, description: 1 },
  }
);

export const Canteen = mongoose.models.Canteen || mongoose.model('Canteen', canteenSchema);
