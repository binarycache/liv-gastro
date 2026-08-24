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
          50: "#eef7ff",
          100: "#d9edff",
          200: "#bce0ff",
          300: "#8ecdff",
          400: "#59b0ff",
          500: "#338cff",
          600: "#1c6ef5",
          700: "#1558e1",
          800: "#1848b6",
          900: "#1a408f",
        },
        teal: {
          50: "#effcf9",
          100: "#cbf7ec",
          200: "#98edd7",
          300: "#5ddcbe",
          400: "#2cc4a3",
          500: "#11a887",
          600: "#06866c",
          700: "#0a6b58",
          800: "#0d5447",
          900: "#0e453b",
        },
      },
    },
  },
  plugins: [],
};

export default config;
