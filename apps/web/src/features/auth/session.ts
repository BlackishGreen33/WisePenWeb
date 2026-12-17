import { useSyncExternalStore } from 'react';

import { ApiError } from '@/apis/request';

import {
  type CurrentUser,
  getCurrentUser,
  type LoginRequest,
  login,
  logout,
} from './authApi';

type SignOutStatus = { status: 'idle' | 'pending' } | { status: 'error'; error: ApiError };
type AnonymousReason = 'initial' | 'logout' | 'expired';
type SessionSignal = 'login' | 'logout' | 'expired';

export type SessionState =
  | { status: 'checking' }
  | { status: 'anonymous'; reason: AnonymousReason }
  | { status: 'authenticated'; user: CurrentUser; signOut: SignOutStatus }
  | { status: 'error'; error: ApiError; afterLogin: boolean };

const listeners = new Set<() => void>();
let state: SessionState = { status: 'checking' };
let version = 0;
let confirmed = false;
let reading: { controller: AbortController; promise: Promise<void> } | undefined;
let pendingLogin: Promise<void> | undefined;
let channel: BroadcastChannel | undefined;

function publish(next: SessionState) {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return state;
}

function abandonRead() {
  version += 1;
  const previous = reading;
  reading = undefined;
  previous?.controller.abort();
}

function signalOtherTabs(signal: SessionSignal) {
  try {
    channel?.postMessage(signal);
  } catch {
    // 标签页通信不可用时，本页仍按服务器响应更新会话。
  }
}

function endSession(reason: AnonymousReason) {
  abandonRead();
  confirmed = false;
  publish({ status: 'anonymous', reason });
}

function asApiError(error: unknown) {
  return error instanceof ApiError ? error : new ApiError('network');
}

function confirmSession(afterLogin = false): Promise<void> {
  if (reading) return reading.promise;

  const controller = new AbortController();
  const checkingVersion = version;
  const promise = getCurrentUser(controller.signal)
    .then(
      (user) => {
        if (checkingVersion !== version) return;
        confirmed = true;
        publish({ status: 'authenticated', user, signOut: { status: 'idle' } });
      },
      (failure: unknown) => {
        if (checkingVersion !== version) return;
        const error = asApiError(failure);
        if (error.kind === 'unauthorized' && !afterLogin) {
          const reason = confirmed ? 'expired' : 'initial';
          endSession(reason);
          if (reason === 'expired') signalOtherTabs(reason);
        } else if (error.kind !== 'cancelled') {
          publish({ status: 'error', error, afterLogin });
        }
      },
    )
    .finally(() => {
      if (reading?.controller === controller) reading = undefined;
    });

  reading = { controller, promise };
  publish({ status: 'checking' });
  return promise;
}

function retrySession() {
  return confirmSession(state.status === 'error' && state.afterLogin);
}

function signIn(credentials: LoginRequest): Promise<void> {
  if (pendingLogin) return pendingLogin;

  pendingLogin = login(credentials)
    .then(() => {
      abandonRead();
      confirmed = false;
      signalOtherTabs('login');
      return confirmSession(true);
    })
    .finally(() => {
      pendingLogin = undefined;
    });
  return pendingLogin;
}

async function signOut(): Promise<void> {
  const active = state;
  if (active.status !== 'authenticated' || active.signOut.status === 'pending') return;

  const signingOutVersion = version;
  publish({ ...active, signOut: { status: 'pending' } });
  try {
    await logout();
  } catch (failure) {
    if (signingOutVersion !== version) return;
    const error = asApiError(failure);
    if (error.kind !== 'unauthorized') {
      const signOut: SignOutStatus =
        error.kind === 'cancelled' ? { status: 'idle' } : { status: 'error', error };
      publish({ ...active, signOut });
      return;
    }
  }
  if (signingOutVersion !== version) return;
  endSession('logout');
  signalOtherTabs('logout');
}

function onSessionSignal({ data }: MessageEvent<unknown>) {
  if (data === 'login') {
    abandonRead();
    confirmed = false;
    void confirmSession();
  } else if (state.status !== 'anonymous' && (data === 'logout' || data === 'expired')) {
    endSession(data === 'expired' && confirmed ? 'expired' : 'logout');
  }
}

function recheckVisibleSession() {
  if (
    document.visibilityState === 'visible' &&
    (state.status === 'checking' ||
      (state.status === 'authenticated' && state.signOut.status !== 'pending'))
  ) {
    void confirmSession();
  }
}

function recheckRestoredPage(event: PageTransitionEvent) {
  if (event.persisted && state.status === 'checking') void confirmSession();
}

function connect() {
  let connection: BroadcastChannel | undefined;
  try {
    connection = new BroadcastChannel('wisepenweb:session');
    connection.addEventListener('message', onSessionSignal);
    channel = connection;
  } catch {
    // 当前页面的登录与退出不依赖跨标签页通信。
  }
  document.addEventListener('visibilitychange', recheckVisibleSession);
  window.addEventListener('pageshow', recheckRestoredPage);
  if (state.status === 'checking') void confirmSession();

  return () => {
    document.removeEventListener('visibilitychange', recheckVisibleSession);
    window.removeEventListener('pageshow', recheckRestoredPage);
    if (channel === connection) channel = undefined;
    connection?.close();
  };
}

function suspend() {
  if (!confirmed) return;
  abandonRead();
  publish({ status: 'checking' });
}

export const authSession = {
  confirm: confirmSession,
  retry: retrySession,
  signIn,
  signOut,
  connect,
  suspend,
};

export function useSession() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
