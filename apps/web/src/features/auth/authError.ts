import type { ApiError } from '@/apis/request';

export function describeAuthError(error: ApiError): string {
  if (error.code === 3111) return '账号或密码错误。';
  if (error.code === 3121) return '账号已禁用。';
  switch (error.kind) {
    case 'unauthorized':
      return '登录状态未生效。请重新读取登录状态，或重新登录。';
    case 'forbidden':
      return '当前账号无权访问。';
    case 'network':
      return '无法连接到服务，请检查网络后重试。';
    case 'timeout':
      return '连接服务超时，请重试。';
    case 'invalid-response':
      return '服务返回了无法识别的响应，请稍后重试。';
    case 'http':
      return '服务暂时无法处理请求，请稍后重试。';
    default:
      return '请求失败，请重试。';
  }
}
