import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        canvas: "#eef1f4",
        surface: "#ffffff",
        ink: "#12151a",
        muted: "#3d4654",
        line: "#d3dae3",
        accent: {
          DEFAULT: "#0b6e4f",
          hover: "#095c42",
        },
        danger: "#9b2c2c",
        prod: {
          fg: "#7a2e0e",
          bg: "#f6d7c3",
        },
      },
      boxShadow: {
        panel: "0 10px 30px -18px rgba(18, 21, 26, 0.35)",
      },
    },
  },
  plugins: [],
};

export default config;
