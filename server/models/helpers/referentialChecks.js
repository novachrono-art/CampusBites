import mongoose from 'mongoose';
import { AppError } from '../../utils/AppError.js';
import { Canteen } from '../Canteen.js';
import { Category } from '../Category.js';
import { Dish } from '../Dish.js';
import { User } from '../User.js';

export function assertValidObjectId(id, label = 'id') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw AppError.badRequest(`Invalid ${label} identifier.`, [
      { field: label, message: 'Must be a valid ObjectId' },
    ]);
  }
  return id;
}

export async function assertCanteenExists(canteenId, { requireActive = true } = {}) {
  assertValidObjectId(canteenId, 'canteenId');
  const query = { _id: canteenId };
  if (requireActive) query.isActive = true;
  const canteen = await Canteen.findOne(query).select('_id name slug isActive managerIds').lean();
  if (!canteen) {
    throw AppError.notFound('Referenced canteen was not found or is archived.');
  }
  return canteen;
}

export async function assertCategoryExists(categoryId, { requireActive = true } = {}) {
  assertValidObjectId(categoryId, 'categoryId');
  const query = { _id: categoryId };
  if (requireActive) query.isActive = true;
  const category = await Category.findOne(query).select('_id name slug isActive').lean();
  if (!category) {
    throw AppError.notFound('Referenced category was not found or is archived.');
  }
  return category;
}

export async function assertDishExists(dishId, { requireActive = true } = {}) {
  assertValidObjectId(dishId, 'dishId');
  const query = { _id: dishId };
  if (requireActive) query.isActive = true;
  const dish = await Dish.findOne(query).select('_id canteenId name isActive').lean();
  if (!dish) {
    throw AppError.notFound('Referenced dish was not found or is archived.');
  }
  return dish;
}

export async function assertUserExists(userId, { requireActive = true } = {}) {
  assertValidObjectId(userId, 'userId');
  const query = { _id: userId };
  if (requireActive) query.accountStatus = 'active';
  const user = await User.findOne(query).select('_id role accountStatus').lean();
  if (!user) {
    throw AppError.notFound('Referenced user account was not found or is inactive.');
  }
  return user;
}

export async function assertManagersExist(managerIds = []) {
  if (!Array.isArray(managerIds) || managerIds.length === 0) return [];
  const uniqueIds = [
    ...new Set(managerIds.map((id) => String(assertValidObjectId(id, 'managerId')))),
  ];
  const users = await User.find({
    _id: { $in: uniqueIds },
    role: 'canteen_manager',
    accountStatus: 'active',
  })
    .select('_id')
    .lean();

  if (users.length !== uniqueIds.length) {
    throw AppError.badRequest(
      'One or more assigned managers do not exist or do not have an active canteen_manager role.'
    );
  }
  return users.map((user) => user._id);
}
