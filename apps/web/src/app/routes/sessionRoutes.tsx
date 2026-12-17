import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { Outlet, useLocation, useNavigate } from 'react-router';

import { AppLayout } from '@/app/layouts/AppLayout';
import { Alert, AlertDescription } from '@/components/base/alert';
import { Button } from '@/components/base/button';
import { Spinner } from '@/components/base/spinner';
import { authSession, describeAuthError, LoginForm, type SessionState, useSession } from '@/features/auth';

import { loginPathFor, readLoginTarget } from './authRedirect';

export function SessionRoot() {
  useEffect(() => {
    const disconnect = authSession.connect();

    function onPageHide(event: PageTransitionEvent) {
      // 浏览器保存页面快照前移除身份与受保护内容。
      if (event.persisted) flushSync(authSession.suspend);
    }

    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      disconnect();
    };
  }, []);

  return <Outlet />;
}

function ReplaceRoute({ to }: { to: string }) {
  const navigate = useNavigate();
  const requested = useRef('');
  useEffect(() => {
    if (requested.current === to) return;
    requested.current = to;
    void navigate(to, { replace: true });
  }, [navigate, to]);
  return null;
}

function RetryIdentity() {
  return (
    <Button variant="outline" type="button" onClick={() => void authSession.retry()}>
      重新读取登录状态
    </Button>
  );
}

function SessionStatus({ session }: { session: Extract<SessionState, { status: 'checking' | 'error' }> }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-12">
      {session.status === 'checking' ? (
        <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner aria-hidden="true" />
          正在确认登录状态…
        </div>
      ) : (
        <div className="grid w-full max-w-sm gap-4 rounded-xl border bg-card p-6 text-card-foreground">
          <h1 className="text-xl font-semibold">
            {session.error.kind === 'forbidden' ? '访问受限' : '无法确认登录状态'}
          </h1>
          <Alert variant="destructive">
            <AlertDescription>{describeAuthError(session.error)}</AlertDescription>
          </Alert>
          <RetryIdentity />
        </div>
      )}
    </main>
  );
}

export function RequireSession() {
  const session = useSession();
  const location = useLocation();
  if (session.status === 'authenticated') return <AppLayout session={session} />;
  if (session.status === 'anonymous') {
    return <ReplaceRoute to={loginPathFor(location)} />;
  }
  return <SessionStatus session={session} />;
}

export function LoginRoute() {
  const session = useSession();
  const { search } = useLocation();

  if (session.status === 'authenticated') return <ReplaceRoute to={readLoginTarget(search)} />;
  if (
    session.status === 'checking' ||
    (session.status === 'error' && !(session.afterLogin && session.error.kind === 'unauthorized'))
  ) {
    return <SessionStatus session={session} />;
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-12">
      <div className="grid w-full max-w-sm gap-5 rounded-xl border bg-card p-6 text-card-foreground shadow-sm sm:p-8">
        <h1 className="text-2xl font-semibold">登录 WisePen</h1>
        {session.status === 'error' && (
          <div className="grid gap-3">
            <Alert variant="destructive">
              <AlertDescription>{describeAuthError(session.error)}</AlertDescription>
            </Alert>
            <RetryIdentity />
          </div>
        )}
        {session.status === 'anonymous' && session.reason === 'expired' && (
          <Alert>
            <AlertDescription>会话已过期，请重新登录。</AlertDescription>
          </Alert>
        )}
        <LoginForm />
      </div>
    </main>
  );
}
