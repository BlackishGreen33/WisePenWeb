import { z } from 'zod';

const envelopeSchema = z.object({
  code: z.number().int(),
  key: z.string().nullable(),
  msg: z.string().nullable(),
  data: z.unknown().refine((value) => value !== undefined),
});

type ApiErrorKind =
  | 'unauthorized'
  | 'forbidden'
  | 'network'
  | 'timeout'
  | 'cancelled'
  | 'http'
  | 'business'
  | 'invalid-response'
  | 'invalid-input';

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    readonly status?: number,
    readonly code?: number,
  ) {
    super(kind);
    this.name = 'ApiError';
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST';
  body?: object;
  signal?: AbortSignal;
};

async function readEnvelope(response: Response) {
  const contentType = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json' && !contentType?.endsWith('+json')) return;

  try {
    const body: unknown = await response.json();
    return envelopeSchema.safeParse(body).data;
  } catch (error) {
    if (response.ok && !(error instanceof SyntaxError)) throw error;
  }
}

export async function requestJson<T>(
  endpoint: `/${string}`,
  schema: z.ZodType<T>,
  { method = 'GET', body, signal }: RequestOptions = {},
): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => controller.abort('timeout'), 10_000);

  try {
    controller.signal.throwIfAborted();
    const headers = new Headers({ Accept: 'application/json' });
    if (body !== undefined) headers.set('Content-Type', 'application/json');
    const response = await fetch(`/api${endpoint}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      mode: 'same-origin',
      cache: 'no-store',
      redirect: 'manual',
      signal: controller.signal,
    });

    const { status } = response;
    if (response.type === 'opaqueredirect' || (status >= 300 && status < 400)) {
      throw new ApiError('invalid-response', status);
    }

    const envelope = await readEnvelope(response);
    controller.signal.throwIfAborted();
    if (!response.ok) {
      const kind = status === 401 ? 'unauthorized' : status === 403 ? 'forbidden' : 'http';
      throw new ApiError(kind, status, envelope?.code);
    }
    if (!envelope) throw new ApiError('invalid-response', status);
    if (envelope.code !== 200) throw new ApiError('business', status, envelope.code);

    const result = schema.safeParse(envelope.data);
    if (!result.success) throw new ApiError('invalid-response', status, envelope.code);
    return result.data;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ApiError(controller.signal.reason === 'timeout' ? 'timeout' : 'cancelled');
    }
    if (error instanceof ApiError) throw error;
    throw new ApiError('network');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
