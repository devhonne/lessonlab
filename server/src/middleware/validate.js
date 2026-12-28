import { z } from 'zod';
import { HttpError, notFound } from '../errors.js';

export function parse(schema, value) {
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const where = issue.path.join('.');
  throw new HttpError(400, 'invalid_input', where ? `${where}: ${issue.message}` : issue.message);
}

const uuid = z.uuid();
export const checkId = (_req, _res, next, value) => next(uuid.safeParse(value).success ? undefined : notFound());
