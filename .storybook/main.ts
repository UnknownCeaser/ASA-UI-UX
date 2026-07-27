import type { StorybookConfig } from "@storybook/preact-vite";

const config: StorybookConfig = {
  framework: "@storybook/preact-vite",
  stories: ["../storybook-v7/**/*.stories.@(ts|tsx)"],
  staticDirs: ["../storybook-v7/public"],
  addons: ["@storybook/addon-a11y", "@storybook/addon-vitest"],
  docs: { autodocs: true },
  viteFinal: async (viteConfig) => ({
    ...viteConfig,
    resolve: {
      ...viteConfig.resolve,
      alias: [
        { find: "react-dom/test-utils", replacement: "preact/test-utils" },
        { find: "react-dom/client", replacement: "preact/compat" },
        { find: "react-dom", replacement: "preact/compat" },
        { find: "react/jsx-runtime", replacement: "preact/jsx-runtime" },
        { find: "react/jsx-dev-runtime", replacement: "preact/jsx-runtime" },
        { find: "react", replacement: "preact/compat" },
        ...(Array.isArray(viteConfig.resolve?.alias) ? viteConfig.resolve.alias : []),
      ],
    },
  }),
};

export default config;
