import mongoose from 'mongoose';
import { isIntegerInRange, normalizeOptionalString } from './helpers/validators.js';

export const REVIEW_MODERATION_STATUSES = Object.freeze([
  'visible',
  'flagged',
  'hidden',
  'removed',
]);

const reviewSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required'],
    },
    dishId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Dish',
      required: [true, 'dishId is required'],
    },
    canteenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Canteen',
      required: [true, 'canteenId is required'],
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      validate: {
        validator: (value) => isIntegerInRange(value, 1, 5),
        message: 'Rating must be an integer between 1 and 5',
      },
    },
    comment: {
      type: String,
      trim: true,
      maxlength: [1000, 'Review comment cannot exceed 1000 characters'],
      default: '',
    },
    moderationStatus: {
      type: String,
      enum: {
        values: REVIEW_MODERATION_STATUSES,
        message: 'Invalid moderation status',
      },
      default: 'visible',
      required: true,
    },
    moderationReason: {
      type: String,
      set: normalizeOptionalString,
      maxlength: [300, 'Moderation reason cannot exceed 300 characters'],
    },
    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    moderatedAt: {
      type: Date,
      default: null,
    },
    isEdited: {
      type: Boolean,
      default: false,
    },
    editedAt: {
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

// One review per user per dish.
reviewSchema.index({ userId: 1, dishId: 1 }, { name: 'uniq_review_user_dish', unique: true });
reviewSchema.index(
  { dishId: 1, moderationStatus: 1, createdAt: -1 },
  { name: 'idx_review_dish_status_date' }
);
reviewSchema.index(
  { canteenId: 1, moderationStatus: 1, createdAt: -1 },
  { name: 'idx_review_canteen_status_date' }
);
reviewSchema.index({ userId: 1, createdAt: -1 }, { name: 'idx_review_user_date' });
reviewSchema.index({ moderationStatus: 1, createdAt: -1 }, { name: 'idx_review_mod_queue' });

export const Review = mongoose.models.Review || mongoose.model('Review', reviewSchema);
