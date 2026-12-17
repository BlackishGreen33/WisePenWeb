import { type FormEvent, useId, useState } from 'react';

import { ApiError } from '@/apis/request';
import { Alert, AlertDescription } from '@/components/base/alert';
import { Button } from '@/components/base/button';
import { Field, FieldError, FieldLabel } from '@/components/base/field';
import { Input } from '@/components/base/input';

import { describeAuthError } from './authError';
import { authSession } from './session';

export function LoginForm() {
  const id = useId();
  const accountId = `${id}-account`;
  const passwordId = `${id}-password`;
  const [fields, setFields] = useState<{ account?: string; password?: string }>({});
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const values = new FormData(event.currentTarget);
    const account = String(values.get('account') ?? '').trim();
    const password = String(values.get('password') ?? '');
    const validation = {
      account: account ? undefined : '请输入账号。',
      password: password ? undefined : '请输入密码。',
    };
    setFields(validation);
    setError('');
    if (validation.account || validation.password) return;

    setPending(true);
    try {
      await authSession.signIn({ account, password });
    } catch (failure) {
      if (!(failure instanceof ApiError)) {
        setError('登录失败，请重试。');
      } else if (failure.kind === 'unauthorized' && failure.code !== 3121) {
        setError('账号或密码错误。');
      } else if (failure.kind !== 'cancelled') {
        setError(describeAuthError(failure));
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" noValidate aria-busy={pending} onSubmit={handleSubmit} className="grid gap-4">
      <Field data-invalid={Boolean(fields.account)}>
        <FieldLabel htmlFor={accountId}>账号</FieldLabel>
        <Input
          id={accountId}
          name="account"
          autoComplete="username"
          autoCapitalize="none"
          required
          disabled={pending}
          aria-invalid={Boolean(fields.account)}
          aria-describedby={fields.account ? `${accountId}-error` : undefined}
        />
        <FieldError id={`${accountId}-error`}>{fields.account}</FieldError>
      </Field>
      <Field data-invalid={Boolean(fields.password)}>
        <FieldLabel htmlFor={passwordId}>密码</FieldLabel>
        <Input
          id={passwordId}
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={pending}
          aria-invalid={Boolean(fields.password)}
          aria-describedby={fields.password ? `${passwordId}-error` : undefined}
        />
        <FieldError id={`${passwordId}-error`}>{fields.password}</FieldError>
      </Field>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? '正在登录…' : '登录'}
      </Button>
    </form>
  );
}
