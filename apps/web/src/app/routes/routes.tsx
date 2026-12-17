import { Link, type RouteObject } from 'react-router';

import Page from '@/app/page';

import { HOME_PATH, LOGIN_PATH } from './authRedirect';
import { LoginRoute, RequireSession, SessionRoot } from './sessionRoutes';

function RouteProblem({ title }: { title: string }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-12">
      <div className="grid justify-items-center gap-4 text-center">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <Link to={HOME_PATH} className="text-sm text-primary underline underline-offset-4">
          返回首页
        </Link>
      </div>
    </main>
  );
}

export const appRoutes: RouteObject[] = [
  {
    element: <SessionRoot />,
    errorElement: <RouteProblem title="页面加载失败" />,
    children: [
      { path: LOGIN_PATH, element: <LoginRoute /> },
      {
        element: <RequireSession />,
        children: [{ path: HOME_PATH, element: <Page /> }],
      },
      { path: '*', element: <RouteProblem title="找不到页面" /> },
    ],
  },
];
