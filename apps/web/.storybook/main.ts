import { resolve } from 'node:path';
import type { RsbuildPlugin } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginSass } from '@rsbuild/plugin-sass';
import { pluginTailwindcss } from '@rsbuild/plugin-tailwindcss';
import type { StorybookConfig } from 'storybook-react-rsbuild';

// Rsbuild 的 Tailwind 插件会把 loader 插在 Sass 之前，
// 生产构建中需要调整到末尾，才能正确扫描并生成组件工具类。
const reorderTailwindLoader = (): RsbuildPlugin => ({
  name: 'reorder-tailwind-loader',
  setup(api) {
    api.modifyRspackConfig((config) => {
      const reorder = (rule: unknown) => {
        if (!rule || typeof rule !== 'object') return;
        const current = rule as {
          use?: unknown;
          oneOf?: unknown[];
          rules?: unknown[];
        };

        if (Array.isArray(current.use)) {
          const index = current.use.findIndex((item) => {
            if (typeof item === 'string') {
              return item.includes('@tailwindcss/webpack');
            }
            if (!item || typeof item !== 'object' || !('loader' in item)) {
              return false;
            }
            const loader = (item as { loader?: unknown }).loader;
            return typeof loader === 'string' && loader.includes('@tailwindcss/webpack');
          });

          if (index !== -1 && index !== current.use.length - 1) {
            const [tailwindLoader] = current.use.splice(index, 1);
            current.use.push(tailwindLoader);
          }
        }

        for (const nested of current.oneOf ?? []) reorder(nested);
        for (const nested of current.rules ?? []) reorder(nested);
      };

      for (const rule of config.module?.rules ?? []) reorder(rule);
      return config;
    });
  },
});

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: [],
  framework: {
    name: 'storybook-react-rsbuild',
    options: {},
  },
  docs: {
    autodocs: 'tag',
  },
  rsbuildFinal: (rsbuildConfig) => {
    rsbuildConfig.plugins ??= [];
    rsbuildConfig.plugins.push(
      pluginReact(),
      pluginSass(),
      pluginTailwindcss(),
      reorderTailwindLoader(),
    );
    rsbuildConfig.resolve ??= {};
    rsbuildConfig.resolve.alias = {
      ...rsbuildConfig.resolve.alias,
      '@': resolve(import.meta.dirname, '../src'),
    };
    rsbuildConfig.output ??= {};
    rsbuildConfig.output.assetPrefix = './';

    return rsbuildConfig;
  },
};

export default config;
