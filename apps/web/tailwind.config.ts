import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef6fb",
          100: "#d7e8f5",
          200: "#b3d1ea",
          300: "#7fb0d8",
          400: "#4a8fc4",
          500: "#3978be",
          600: "#002c5d",
          700: "#00244d",
          800: "#001c3b",
          900: "#001529",
        },
        teal: {
          50: "#eefcf9",
          100: "#d5f7f1",
          200: "#aef0e5",
          300: "#79e3d3",
          400: "#39cabb",
          500: "#2eb8ac",
          600: "#1f948b",
          700: "#1a7670",
          800: "#185e5a",
          900: "#164e4b",
        },
      },
      fontFamily: {
        sans: ["var(--font-source-sans)", "Segoe UI", "sans-serif"],
        display: ["var(--font-source-sans)", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
