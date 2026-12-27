import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { createProblemDetails } from '@creatorconnect/validation';
import { AppError, AuthError, MessagingError, NotificationError } from '../errors/app-error.js';

export function errorHandler(
  error: FastifyError | AppError | AuthError | MessagingError | NotificationError,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  if (
    error instanceof AppError ||
    error instanceof AuthError ||
    error instanceof MessagingError ||
    error instanceof NotificationError
  ) {
    request.log.warn(
      { code: error.code, statusCode: error.statusCode, reqId: request.id, detail: error.detail },
      'Application Security/Domain Rejection',
    );

    const problem = createProblemDetails({
      type: `https://api.creatorconnect.com/errors/${error.code.toLowerCase().replace(/_/g, '-')}`,
      title: error.title,
      status: error.statusCode,
      detail: error.detail,
      code: error.code,
      instance: request.url,
      requestId: request.id,
    });

    if ('retryAfterSeconds' in error && typeof (error as any).retryAfterSeconds === 'number') {
      reply.header('Retry-After', (error as any).retryAfterSeconds);
    }

    const extra =
      'extra' in error && typeof (error as any).extra === 'object' && (error as any).extra !== null
        ? (error as any).extra
        : undefined;

    return reply
      .status(error.statusCode)
      .type('application/problem+json')
      .send(extra ? { ...problem, ...extra } : problem);
  }

  const statusCode = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;

  request.log.error({ err: error, reqId: request.id }, 'API Request Error Encountered');

  const isProdInternalError = statusCode >= 500 && process.env.NODE_ENV === 'production';

  const problem = createProblemDetails({
    type: `https://api.creatorconnect.com/errors/${isProdInternalError ? 'internal-server-error' : error.code || 'internal-server-error'}`,
    title: isProdInternalError ? 'Internal Server Error' : error.name || 'Internal Server Error',
    status: statusCode,
    detail: isProdInternalError
      ? 'An unexpected error occurred. Please try again later.'
      : error.message,
    instance: request.url,
    requestId: request.id,
  });

  return reply.status(statusCode).type('application/problem+json').send(problem);
}
