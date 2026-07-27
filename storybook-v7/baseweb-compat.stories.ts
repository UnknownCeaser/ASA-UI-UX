import { h } from "preact";
import type { Meta, StoryObj } from "@storybook/preact-vite";
import { BaseWebPreactSpike } from "../src/core/v7/baseweb-preact-spike.js";

const meta = {
  title: "ASA v7/Compatibility/Base Web 18.2.0",
  render: () => h(BaseWebPreactSpike, { includeDataTable: true }),
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component: "Isolated React-to-Preact compatibility evidence. Select behavior is nondeterministic and strict Select/DataTable SSR parity fails the measured gate; Base Web is not part of ASA's public contract.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const RepresentativePrimitives: Story = {};
