import { Router } from 'express';
import { env } from '../config/env.js';
import { createAuthenticate } from '../middleware/authenticate.js';
import { createRequireConfig } from '../middleware/requireConfig.js';
import { validate } from '../middleware/validate.js';
import { changePasswordSchema, updateProfileSchema } from '../validators/user.validator.js';
import { createMongooseAuthRepositories } from '../services/authRepositories.js';
import { createSmtpEmailProvider } from '../services/providers/emailProvider.js';
import { createUserService } from '../services/user.service.js';
import { createUserController } from '../controllers/user.controller.js';

export function createUserRouter({
  envConfig = env,
  emailProvider,
  repos,
  requireDatabase,
  requireAuthConfig,
  authenticate,
  hashRounds = 12,
} = {}) {
  const router = Router();
  const resolvedRepos = repos || createMongooseAuthRepositories();
  const resolvedEmail = emailProvider || createSmtpEmailProvider(envConfig);
  const configGuards = createRequireConfig(envConfig);
  const dbGuard = requireDatabase || configGuards.requireDatabase;
  const authGuard = requireAuthConfig || configGuards.requireAuthConfig;
  const authMiddleware =
    authenticate ||
    createAuthenticate({
      envConfig,
      findUserById: (id) => resolvedRepos.userRepo.findById(id),
    });

  const userService = createUserService({
    userRepo: resolvedRepos.userRepo,
    refreshSessionRepo: resolvedRepos.refreshSessionRepo,
    emailProvider: resolvedEmail,
    envConfig,
    hashRounds,
  });

  const controller = createUserController({ userService, envConfig });

  router.get('/me', dbGuard, authGuard, authMiddleware, controller.getMe);
  router.patch(
    '/me',
    dbGuard,
    authGuard,
    authMiddleware,
    validate({ body: updateProfileSchema }),
    controller.updateMe
  );
  router.patch(
    '/me/password',
    dbGuard,
    authGuard,
    authMiddleware,
    validate({ body: changePasswordSchema }),
    controller.changePassword
  );

  return router;
}

export default createUserRouter();
