import mongoose from 'mongoose';
import { SLUG_REGEX } from './helpers/validators.js';

const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      minlength: [2, 'Category name must be at least 2 characters'],
      maxlength: [40, 'Category name cannot exceed 40 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Category slug is required'],
      trim: true,
      lowercase: true,
      validate: {
        validator: (value) => SLUG_REGEX.test(value),
        message: 'Category slug must be lowercase kebab-case',
      },
    },
    description: {
      type: String,
      trim: true,
      maxlength: [200, 'Description cannot exceed 200 characters'],
      default: '',
    },
    displayOrder: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'displayOrder must be an integer',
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

categorySchema.pre('save', function syncArchiveTimestamp() {
  if (this.isModified('isActive')) {
    this.archivedAt = this.isActive ? null : this.archivedAt || new Date();
  }
});

categorySchema.index({ slug: 1 }, { name: 'uniq_category_slug', unique: true });
categorySchema.index(
  { isActive: 1, displayOrder: 1, name: 1 },
  { name: 'idx_category_active_order' }
);

export const Category = mongoose.models.Category || mongoose.model('Category', categorySchema);
