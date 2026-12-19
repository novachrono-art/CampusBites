/**
 * Validates request body, query, and params against Zod schemas.
 * Stores parsed output on req.validated and leaves errors to errorHandler.
 */
export function validate(schemas = {}) {
  return (req, _res, next) => {
    try {
      const validated = {};

      if (schemas.body) {
        validated.body = schemas.body.parse(req.body ?? {});
      }
      if (schemas.query) {
        validated.query = schemas.query.parse(req.query ?? {});
      }
      if (schemas.params) {
        validated.params = schemas.params.parse(req.params ?? {});
      }

      req.validated = validated;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
