import { afterEach, beforeEach, expect, rs, test } from '@rstest/core';
import { act, cleanup, renderHook } from '@testing-library/react';

import { ApiError } from '@/apis/request';

import { type CurrentUser, getCurrentUser, login, logout } from './authApi';
import { authSession, useSession } from './session';

rs.mock('./authApi', () => ({
  getCurrentUser: rs.fn(),
  login: rs.fn(),
  logout: rs.fn(),
}));

const readUser = rs.mocked(getCurrentUser);
const postLogin = rs.mocked(login);
const postLogout = rs.mocked(logout);
const accountA = { userId: '1', userInfo: { username: 'A' } };
const accountB = { userId: '2', userInfo: { username: 'B' } };
const credentials = { account: 'B', password: 'fixture' };

beforeEach(() => {
  rs.resetAllMocks();
  postLogin.mockResolvedValue();
  postLogout.mockResolvedValue();
});
afterEach(cleanup);

for (const outcome of ['success', '401']) {
  test(`keeps account B after the old account request completes with ${outcome}`, async () => {
    const old = Promise.withResolvers<CurrentUser>();
    readUser.mockReturnValueOnce(old.promise).mockResolvedValueOnce(accountB);
    const { result } = renderHook(useSession);

    let firstCheck: Promise<void> | undefined;
    act(() => {
      firstCheck = authSession.confirm();
      expect(authSession.confirm()).toBe(firstCheck);
    });
    expect(readUser).toHaveBeenCalledTimes(1);

    await act(() => authSession.signIn(credentials));
    await act(async () => {
      if (outcome === 'success') old.resolve(accountA);
      else old.reject(new ApiError('unauthorized', 401));
      await firstCheck;
    });

    expect(result.current).toMatchObject({ status: 'authenticated', user: accountB });
    expect(readUser).toHaveBeenCalledTimes(2);
    expect(postLogin).toHaveBeenCalledTimes(1);
  });
}

test('retries identity and a failed exit without replaying credentials or clearing the user early', async () => {
  readUser.mockRejectedValueOnce(new ApiError('network')).mockResolvedValueOnce(accountB);
  postLogout.mockRejectedValueOnce(new ApiError('network'));
  const { result } = renderHook(useSession);

  await act(() => authSession.signIn(credentials));
  expect(result.current).toMatchObject({ status: 'error', afterLogin: true });
  await act(() => authSession.retry());
  expect(result.current).toMatchObject({ status: 'authenticated', user: accountB });
  expect(postLogin).toHaveBeenCalledTimes(1);
  expect(readUser).toHaveBeenCalledTimes(2);

  await act(() => authSession.signOut());
  expect(result.current).toMatchObject({
    status: 'authenticated',
    user: accountB,
    signOut: { status: 'error' },
  });
  await act(() => authSession.signOut());
  expect(result.current).toEqual({ status: 'anonymous', reason: 'logout' });
  expect(postLogout).toHaveBeenCalledTimes(2);
});

test('confirms a remote login and emits one local expiration without echoing remote events', async () => {
  const events = new EventTarget();
  const send = rs.fn();
  rs.stubGlobal(
    'BroadcastChannel',
    class {
      addEventListener = events.addEventListener.bind(events);
      postMessage = send;
      close() {}
    },
  );
  readUser.mockResolvedValueOnce(accountB);
  const disconnect = authSession.connect();
  try {
    const { result } = renderHook(useSession);
    await act(() => authSession.confirm());
    readUser.mockRejectedValueOnce(new ApiError('forbidden', 403));
    await act(() => authSession.confirm());
    expect(result.current).toMatchObject({ status: 'error', error: { kind: 'forbidden' } });
    expect(send).not.toHaveBeenCalled();

    readUser.mockRejectedValueOnce(new ApiError('unauthorized', 401));
    await act(async () => {
      await Promise.all([authSession.confirm(), authSession.confirm()]);
    });
    expect(result.current).toEqual({ status: 'anonymous', reason: 'expired' });
    expect(readUser).toHaveBeenCalledTimes(3);
    expect(send).toHaveBeenCalledExactlyOnceWith('expired');
    act(() => {
      events.dispatchEvent(new MessageEvent('message', { data: 'expired' }));
    });
    expect(result.current).toEqual({ status: 'anonymous', reason: 'expired' });

    readUser.mockResolvedValueOnce(accountA);
    await act(async () => {
      events.dispatchEvent(new MessageEvent('message', { data: 'login' }));
      await authSession.confirm();
    });
    expect(result.current).toMatchObject({ status: 'authenticated', user: accountA });
    act(() => {
      events.dispatchEvent(new MessageEvent('message', { data: 'logout' }));
    });
    expect(result.current).toEqual({ status: 'anonymous', reason: 'logout' });
    expect(send).toHaveBeenCalledTimes(1);
  } finally {
    disconnect();
    rs.unstubAllGlobals();
  }
});
