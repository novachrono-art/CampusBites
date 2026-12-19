import { getHealthSnapshot } from '../services/health.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function getHealth(req, res) {
  const health = getHealthSnapshot();
  return sendSuccess(res, health, 200);
}
