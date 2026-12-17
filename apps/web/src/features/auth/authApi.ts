import { z } from 'zod';

import { ApiError, requestJson } from '@/apis/request';

const loginRequest = z.object({
  account: z.string().trim().min(1),
  password: z.string().min(1),
});

const sessionId = z.string().trim().min(1);
const currentUser = z.object({
  userId: z.string().regex(/^[1-9]\d*$/),
  userInfo: z.object({
    username: z.string().trim().min(1),
    nickname: z.string().nullish(),
  }),
});

export type LoginRequest = z.input<typeof loginRequest>;
export type CurrentUser = z.infer<typeof currentUser>;

export async function login(input: LoginRequest, signal?: AbortSignal): Promise<void> {
  const payload = loginRequest.safeParse(input);
  if (!payload.success) throw new ApiError('invalid-input');

  await requestJson('/auth/login', sessionId, {
    method: 'POST',
    body: payload.data,
    signal,
  });
}

export function getCurrentUser(signal?: AbortSignal): Promise<CurrentUser> {
  return requestJson('/user/getUserInfo', currentUser, { signal });
}

export async function logout(signal?: AbortSignal): Promise<void> {
  await requestJson('/auth/logout', z.null(), { method: 'POST', signal });
}
