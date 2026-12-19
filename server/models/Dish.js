import mongoose from 'mongoose';
import {
  SLUG_REGEX,
  isIntegerInRange,
  isValidHttpsUrl,
  normalizeOptionalString,
} from './helpers/validators.js';
import { computeRatingStats, paiseToInr } from '../utils/ratingMath.js';

export const DIETARY_TYPES = Object.freeze(['veg', 'non_veg', 'egg']);
export const DISH_AVAILABILITY_STATUSES = Object.freeze(['available', 'sold_out', 'seasonal']);

// Price stored in integer paise (₹1 = 100 paise, up to ₹10,000 = 1,000,000 paise).
export const MIN_DISH_PRICE_PAISE = 100;
export const MAX_DISH_PRICE_PAISE = 1_000_000;

const ratingBreakdownSchema = new mongoose.Schema(
  {
    1: { type: Number, default: 0, min: 0 },
    2: { type: Number, default: 0, min: 0 },
    3: { type: Number, default: 0, min: 0 },
    4: { type: Number, default: 0, min: 0 },
    5: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const dishSchema = new mongoose.Schema(
  {
    canteenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Canteen',
      required: [true, 'canteenId is required'],
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'categoryId is required'],
    },
    name: {
      type: String,
      required: [true, 'Dish name is required'],
      trim: true,
      minlength: [2, 'Dish name must be at least 2 characters'],
      maxlength: [100, 'Dish name cannot exceed 100 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Dish slug is required'],
      trim: true,
      lowercase: true,
      validate: {
        validator: (value) => SLUG_REGEX.test(value),
        message: 'Dish slug must be lowercase kebab-case',
      },
    },
    canonicalKey: {
      type: String,
      set: (value) => {
        const cleaned = normalizeOptionalString(value);
        return cleaned ? cleaned.toLowerCase() : undefined;
      },
      validate: {
        validator: (value) => value === undefined || SLUG_REGEX.test(value),
        message: 'canonicalKey must be lowercase kebab-case',
      },
    },
    description: {
      type: String,
      trim: true,
      maxlength: [600, 'Description cannot exceed 600 characters'],
      default: '',
    },
    pricePaise: {
      type: Number,
      required: [true, 'pricePaise is required'],
      validate: {
        validator: (value) => isIntegerInRange(value, MIN_DISH_PRICE_PAISE, MAX_DISH_PRICE_PAISE),
        message: `pricePaise must be an integer between ${MIN_DISH_PRICE_PAISE} and ${MAX_DISH_PRICE_PAISE}`,
      },
    },
    portionLabel: {
      type: String,
      trim: true,
      maxlength: [40, 'portionLabel cannot exceed 40 characters'],
      default: '',
    },
    dietaryType: {
      type: String,
      enum: {
        values: DIETARY_TYPES,
        message: 'dietaryType must be veg, non_veg, or egg',
      },
      required: [true, 'dietaryType is required'],
    },
    imageUrl: {
      type: String,
      set: normalizeOptionalString,
      validate: {
        validator: isValidHttpsUrl,
        message: 'imageUrl must use HTTPS',
      },
    },
    storageRef: {
      type: String,
      set: normalizeOptionalString,
      maxlength: [256, 'storageRef cannot exceed 256 characters'],
    },
    availability: {
      type: String,
      enum: {
        values: DISH_AVAILABILITY_STATUSES,
        message: 'Invalid availability status',
      },
      default: 'available',
      required: true,
    },
    tags: {
      type: [String],
      default: [],
      set(values) {
        if (!Array.isArray(values)) return [];
        const unique = new Set(
          values.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean)
        );
        return Array.from(unique);
      },
      validate: {
        validator: (tags) => tags.length <= 8,
        message: 'Dish cannot have more than 8 tags',
      },
    },
    ratingSum: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'ratingSum must be an integer',
      },
    },
    ratingCount: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'ratingCount must be an integer',
      },
    },
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    weightedRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    trendingScore: {
      type: Number,
      default: 0,
      min: 0,
    },
    recentReviewCount: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'recentReviewCount must be an integer',
      },
    },
    ratingBreakdown: {
      type: ratingBreakdownSchema,
      default: () => ({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }),
    },
    favouriteCount: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'favouriteCount must be an integer',
      },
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
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      virtuals: true,
    },
  }
);

dishSchema.virtual('priceInr').get(function getPriceInr() {
  return paiseToInr(this.pricePaise);
});

dishSchema.pre('validate', function syncDerivedRatingFields() {
  if (this.ratingCount === 0 && this.ratingSum !== 0) {
    this.invalidate('ratingSum', 'ratingSum must be 0 when ratingCount is 0');
    return;
  }
  if (this.ratingSum > this.ratingCount * 5) {
    this.invalidate('ratingSum', 'ratingSum cannot exceed ratingCount * 5');
    return;
  }
  if (this.ratingSum < this.ratingCount) {
    this.invalidate('ratingSum', 'ratingSum cannot be less than ratingCount');
    return;
  }
  const stats = computeRatingStats(this.ratingSum, this.ratingCount);
  this.averageRating = stats.averageRating;
  // Preserve platform-wide Bayesian weightedRating when explicitly set by the rating aggregator.
  if (!this.isModified('weightedRating') || this.ratingCount === 0) {
    this.weightedRating = stats.weightedRating;
  }
});

dishSchema.pre('save', function syncArchiveTimestamp() {
  if (this.isModified('isActive')) {
    this.archivedAt = this.isActive ? null : this.archivedAt || new Date();
  }
});

dishSchema.index({ canteenId: 1, slug: 1 }, { name: 'uniq_dish_canteen_slug', unique: true });
dishSchema.index(
  { isActive: 1, availability: 1, dietaryType: 1, categoryId: 1, pricePaise: 1 },
  { name: 'idx_dish_browse_filter_price' }
);
dishSchema.index({ isActive: 1, canteenId: 1, categoryId: 1 }, { name: 'idx_dish_canteen_cat' });
dishSchema.index(
  { isActive: 1, canonicalKey: 1, pricePaise: 1 },
  {
    name: 'idx_dish_price_compare',
    partialFilterExpression: { canonicalKey: { $type: 'string' } },
  }
);
dishSchema.index(
  { isActive: 1, weightedRating: -1, ratingCount: -1 },
  { name: 'idx_dish_weighted_rating' }
);
dishSchema.index(
  { isActive: 1, trendingScore: -1, recentReviewCount: -1, weightedRating: -1 },
  { name: 'idx_dish_trending' }
);
dishSchema.index(
  { isActive: 1, averageRating: -1, ratingCount: -1 },
  { name: 'idx_dish_avg_rating' }
);
dishSchema.index(
  { isActive: 1, ratingCount: -1, weightedRating: -1 },
  { name: 'idx_dish_popular' }
);
dishSchema.index({ isActive: 1, createdAt: -1 }, { name: 'idx_dish_newest' });
dishSchema.index(
  { isActive: 1, pricePaise: 1, weightedRating: -1 },
  { name: 'idx_dish_budget_price' }
);
dishSchema.index(
  { name: 'text', description: 'text', tags: 'text' },
  {
    name: 'txt_dish_search',
    weights: { name: 10, tags: 5, description: 1 },
  }
);

export const Dish = mongoose.models.Dish || mongoose.model('Dish', dishSchema);
