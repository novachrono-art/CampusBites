import mongoose from 'mongoose';

export const AUDIT_TARGET_TYPES = Object.freeze([
  'user',
  'review',
  'canteen',
  'category',
  'rating',
  'system',
]);

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    actorRole: {
      type: String,
      trim: true,
      maxlength: 40,
      default: 'system',
    },
    actorName: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    action: {
      type: String,
      required: [true, 'Audit action is required'],
      trim: true,
      maxlength: 80,
      lowercase: true,
    },
    targetType: {
      type: String,
      required: [true, 'Audit target type is required'],
      enum: {
        values: AUDIT_TARGET_TYPES,
        message: 'Invalid audit target type',
      },
    },
    targetId: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    requestId: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

auditLogSchema.index({ createdAt: -1, _id: -1 }, { name: 'idx_audit_created' });
auditLogSchema.index({ action: 1, createdAt: -1 }, { name: 'idx_audit_action_created' });
auditLogSchema.index(
  { targetType: 1, targetId: 1, createdAt: -1 },
  { name: 'idx_audit_target_created' }
);
auditLogSchema.index({ actorId: 1, createdAt: -1 }, { name: 'idx_audit_actor_created' });

export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
