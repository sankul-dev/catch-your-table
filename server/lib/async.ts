import type { NextFunction, Request, RequestHandler, Response } from "express";

/** Express 5 forwards rejected promises, but this keeps handler types tidy. */
export const handler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };
