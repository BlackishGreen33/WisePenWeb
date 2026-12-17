import type { Path } from 'react-router';

export const HOME_PATH = '/';
export const LOGIN_PATH = '/login';

function safeHomeTarget(target: string | null): string {
  return target?.split(/[?#]/, 1)[0] === HOME_PATH ? target : HOME_PATH;
}

export function loginPathFor({ pathname, search, hash }: Path): string {
  const params = new URLSearchParams({ redirect: safeHomeTarget(pathname + search + hash) });
  return `${LOGIN_PATH}?${params}`;
}

export function readLoginTarget(search: string): string {
  return safeHomeTarget(new URLSearchParams(search).get('redirect'));
}
