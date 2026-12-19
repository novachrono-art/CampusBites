import mongoose from 'mongoose';

const favouriteSchema = new mongoose.Schema(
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

favouriteSchema.index({ userId: 1, dishId: 1 }, { name: 'uniq_favourite_user_dish', unique: true });
favouriteSchema.index({ userId: 1, createdAt: -1 }, { name: 'idx_favourite_user_date' });
favouriteSchema.index({ dishId: 1 }, { name: 'idx_favourite_dish' });

export const Favourite = mongoose.models.Favourite || mongoose.model('Favourite', favouriteSchema);
