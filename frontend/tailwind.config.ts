import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: "#f5f4fb",
          100: "#efedf8",
          200: "#dedbea",
          300: "#b9b6dc",
          400: "#7c7ec2",
          500: "#4649a3",
          600: "#2d3082",
          700: "#24266b",
          800: "#1d1f57",
          900: "#171845",
          950: "#0f102e",
        },
        korean: {
          50: "#f5f4fb",
          100: "#efedf8",
          200: "#dedbea",
          300: "#b9b6dc",
          400: "#7c7ec2",
          500: "#4649a3",
          600: "#2d3082",
          700: "#24266b",
          800: "#1d1f57",
          900: "#171845",
          950: "#0f102e",
        },
        care: {
          blue: "#2d3082",
          ink: "#24243a",
          muted: "#676877",
          cream: "#faf9f6",
          soft: "#efedf8",
          line: "#e8e6ee",
          red: "#a33c32",
        },
      },
    },
  },
  plugins: [],
};

export default config;
