import { HttpException, HttpStatus } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';

const PG_UNIQUE_VIOLATION = '23505';

export const conflict = (code: string, message: string) =>
  new HttpException({ message, code }, HttpStatus.CONFLICT);

export const notFound = (code: string, message: string) =>
  new HttpException({ message, code }, HttpStatus.NOT_FOUND);

export const isUniqueViolation = (err: unknown, constraint?: string) =>
  err instanceof QueryFailedError &&
  (err.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION &&
  (!constraint ||
    (err.driverError as { constraint?: string }).constraint === constraint);

export async function rejectUniqueViolation<T>(
  write: Promise<T>,
  code: string,
  message: string,
) {
  try {
    return await write;
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw conflict(code, message);
    }
    throw err;
  }
}
