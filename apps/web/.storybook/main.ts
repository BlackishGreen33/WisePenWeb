import { resolve } from 'node:path';
import { pluginSass } from '@rsbuild/plugin-sass';
import { pluginTailwindcss } from '@rsbuild/plugin-tailwindcss';
import type { StorybookConfig } from 'storybook-react-rsbuild';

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
    rsbuildConfig.plugins.push(pluginSass(), pluginTailwindcss());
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
