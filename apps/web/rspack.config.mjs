import { resolve } from 'node:path';
import { RsdoctorRspackPlugin } from '@rsdoctor/core';
import { rspack } from '@rspack/core';
import { ReactRefreshRspackPlugin } from '@rspack/plugin-react-refresh';

function createDevServer() {
  const environment = process.env.WISEPEN_API_ENV ?? 'test';
  if (environment !== 'test' && environment !== 'production') {
    throw new Error('WISEPEN_API_ENV 只接受 test 或 production');
  }

  const production = environment === 'production';
  const host = production ? '127.0.0.1' : 'localhost';
  const port = 3000;

  return {
    host,
    port,
    historyApiFallback: true,
    proxy: [
      {
        // Cookie 不按端口隔离，只接受当前环境对应的本机 Host。
        pathFilter: (pathname, request) =>
          pathname.startsWith('/api/') && request.headers.host === `${host}:${port}`,
        target: production ? 'https://wisepen.oriole.cn/' : 'http://test.wisepen.oriole.cn/',
        pathRewrite: { '^/api/': '/' },
        changeOrigin: true,
        cookieDomainRewrite: '',
        followRedirects: false,
        proxyTimeout: 8_000,
      },
    ],
  };
}

export default (env, { mode }) => {
  const isDevelopment = mode === 'development';

  return {
    entry: './src/main.tsx',
    output: {
      path: 'build',
      publicPath: '/',
      clean: true,
      filename: isDevelopment ? '[name].js' : '[name].[contenthash:8].js',
    },
    resolve: {
      extensions: ['.tsx', '.ts', '...'],
      tsConfig: resolve(import.meta.dirname, 'tsconfig.json'),
    },
    module: {
      parser: {
        'css/auto': { namedExports: false },
      },
      rules: [
        {
          test: /\.[jt]sx?$/,
          exclude: /node_modules/,
          loader: 'builtin:swc-loader',
          options: {
            detectSyntax: 'auto',
            jsc: {
              transform: {
                react: { runtime: 'automatic', refresh: isDevelopment },
                reactCompiler: true,
              },
            },
          },
        },
        { test: /\.css$/i, type: 'css/auto', use: ['@tailwindcss/webpack'] },
        {
          test: /\.scss$/i,
          type: 'css/auto',
          oneOf: [
            {
              include: resolve(import.meta.dirname, 'src/styles/global.scss'),
              use: [
                '@tailwindcss/webpack',
                {
                  loader: 'sass-loader',
                  // 保留导入语句中的空格，供 Tailwind 解析。
                  options: { sassOptions: { style: 'expanded' } },
                },
              ],
            },
            { use: ['sass-loader'] },
          ],
        },
      ],
    },
    plugins: [
      new rspack.HtmlRspackPlugin({ template: './public/index.html' }),
      isDevelopment && new ReactRefreshRspackPlugin(),
      env?.rsdoctor === true &&
        new RsdoctorRspackPlugin({
          disableClientServer: true,
          output: {
            mode: 'brief',
            reportDir: resolve(import.meta.dirname, '.rsdoctor'),
          },
        }),
    ],
    ...(isDevelopment && { devServer: createDevServer() }),
  };
};
