import { sendSuccess } from '../utils/apiResponse.js';

export function createAdminController(adminService) {
  return {
    async overview(req, res) {
      const result = await adminService.getOverview(req.user);
      return sendSuccess(res, result);
    },

    async analytics(req, res) {
      const result = await adminService.getAnalytics(req.user, req.validated.query);
      return sendSuccess(res, result);
    },

    async listUsers(req, res) {
      const result = await adminService.listUsers(req.user, req.validated.query);
      return sendSuccess(res, result.items, 200, result.meta);
    },

    async getUser(req, res) {
      const user = await adminService.getUser(req.user, req.validated.params.userId);
      return sendSuccess(res, { user });
    },

    async updateUser(req, res) {
      const user = await adminService.updateUser(
        req.user,
        req.validated.params.userId,
        req.validated.body,
        { requestId: req.id || '' }
      );
      return sendSuccess(res, { user });
    },

    async listAuditLogs(req, res) {
      const result = await adminService.listAuditLogs(req.user, req.validated.query);
      return sendSuccess(res, result.items, 200, result.meta);
    },
  };
}
