import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';

/** Every API error has the same shape: `{ error: { code, message } }`. */
export function sendError(reply: FastifyReply, status: number, code: string, message: string) {
  return reply.code(status).send({ error: { code, message } });
}

/**
 * Maps framework errors (body parsing, size limits, unexpected throws) to the
 * stable API shape without leaking internals. Routes may wrap it to remap codes.
 */
export function platformErrorHandler(caught: FastifyError | Error, _request: FastifyRequest, reply: FastifyReply) {
  const status = (caught as { statusCode?: number }).statusCode;
  if (status === 413) return sendError(reply, 413, 'PAYLOAD_TOO_LARGE', 'Zahtev je prevelik.');
  if (status === 415) return sendError(reply, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Zahtev mora biti JSON.');
  if (status === 400) return sendError(reply, 400, 'INVALID_INPUT', 'Nevalidan JSON zahtev.');
  return sendError(reply, 500, 'INTERNAL_ERROR', 'Interna greška servera.');
}
