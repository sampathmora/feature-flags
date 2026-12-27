import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["IBM Plex Sans", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        ink: {
          950: "#07090d",
          900: "#0c1017",
          800: "#141b26",
          700: "#1d2736",
          600: "#2a384c",
        },
        accent: {
          DEFAULT: "#5b8cff",
          dim: "#3d6ae0",
        },
      },
    },
  },
  plugins: [],
};

export default config;
