import { User } from '../models/User.js';
import { RefreshSession } from '../models/RefreshSession.js';
import { VerificationChallenge } from '../models/VerificationChallenge.js';
import { PasswordResetToken } from '../models/PasswordResetToken.js';

export function createMongooseAuthRepositories() {
  const userRepo = {
    findById(id) {
      return User.findById(id).exec();
    },
    findByIdWithPassword(id) {
      return User.findById(id).select('+passwordHash').exec();
    },
    findByEmail(email) {
      return User.findOne({ email }).exec();
    },
    findByEmailWithPassword(email) {
      return User.findOne({ email }).select('+passwordHash').exec();
    },
    findByPhone(phone) {
      return User.findOne({ phone }).exec();
    },
    create(data) {
      return User.create(data);
    },
    async updateById(id, patch) {
      return User.findByIdAndUpdate(id, { $set: patch }, { new: true, runValidators: true }).exec();
    },
  };

  const refreshSessionRepo = {
    create(data) {
      return RefreshSession.create(data);
    },
    findByTokenHash(tokenHash) {
      return RefreshSession.findOne({ tokenHash }).select('+tokenHash +replacedByHash').exec();
    },
    markRotated(id, nextTokenHash) {
      return RefreshSession.findOneAndUpdate(
        { _id: id, revokedAt: null },
        {
          $set: {
            revokedAt: new Date(),
            revokedReason: 'rotation',
            replacedByHash: nextTokenHash,
          },
        },
        { new: true }
      ).exec();
    },
    revokeById(id, reason) {
      return RefreshSession.updateOne(
        { _id: id, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: reason } }
      ).exec();
    },
    revokeFamily(familyId, reason) {
      return RefreshSession.updateMany(
        { familyId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: reason } }
      ).exec();
    },
    revokeAllForUser(userId, reason) {
      return RefreshSession.updateMany(
        { userId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: reason } }
      ).exec();
    },
  };

  const challengeRepo = {
    create(data) {
      return VerificationChallenge.create(data);
    },
    findLatestByTargetAndPurpose(target, purpose) {
      return VerificationChallenge.findOne({ target, purpose })
        .sort({ createdAt: -1 })
        .select('+codeHash')
        .exec();
    },
    invalidateActive(target, purpose) {
      return VerificationChallenge.updateMany(
        { target, purpose, consumedAt: null },
        { $set: { consumedAt: new Date() } }
      ).exec();
    },
    incrementAttempts(id) {
      return VerificationChallenge.findByIdAndUpdate(id, { $inc: { attempts: 1 } }, { new: true })
        .select('+codeHash')
        .exec();
    },
    consume(id) {
      return VerificationChallenge.findOneAndUpdate(
        { _id: id, consumedAt: null },
        { $set: { consumedAt: new Date() } },
        { new: true }
      ).exec();
    },
  };

  const resetTokenRepo = {
    create(data) {
      return PasswordResetToken.create(data);
    },
    findByTokenHash(tokenHash) {
      return PasswordResetToken.findOne({ tokenHash }).select('+tokenHash').exec();
    },
    findLatestForUser(userId) {
      return PasswordResetToken.findOne({ userId }).sort({ createdAt: -1 }).exec();
    },
    invalidateActiveForUser(userId) {
      return PasswordResetToken.updateMany(
        { userId, usedAt: null },
        { $set: { usedAt: new Date() } }
      ).exec();
    },
    consume(id) {
      return PasswordResetToken.findOneAndUpdate(
        { _id: id, usedAt: null },
        { $set: { usedAt: new Date() } },
        { new: true }
      ).exec();
    },
  };

  return {
    userRepo,
    refreshSessionRepo,
    challengeRepo,
    resetTokenRepo,
  };
}
