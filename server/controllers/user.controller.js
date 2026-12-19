import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { clearRefreshCookies } from '../utils/cookies.js';

export function createUserController({ userService, envConfig }) {
  const cookieOpts = {
    isProduction: envConfig.isProduction,
  };

  return {
    getMe: asyncHandler(async (req, res) => {
      const user = await userService.getCurrentUser(req.user.id);
      return sendSuccess(res, { user }, 200);
    }),

    updateMe: asyncHandler(async (req, res) => {
      const user = await userService.updateProfile(req.user.id, req.validated.body);
      return sendSuccess(res, { user }, 200);
    }),

    changePassword: asyncHandler(async (req, res) => {
      const result = await userService.changePassword(req.user.id, req.validated.body);
      clearRefreshCookies(res, req, cookieOpts);
      return sendSuccess(res, result, 200);
    }),
  };
}
