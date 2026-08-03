import { NextFunction, Request, Response } from 'express';
import { ZodTypeAny } from 'zod';

/** Validates (and coerces) the request body against a zod schema and replaces
 *  req.body with the parsed result. Validation errors surface as 400s via the
 *  central error handler. */
export function validate(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      next(error);
    }
  };
}
