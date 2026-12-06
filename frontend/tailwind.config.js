/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        nycu: {
          blue: "#0033A0",       // Pantone 286 C (Ultramarine)
          "blue-dark": "#00267A",
          "blue-light": "#EBF0FA",
          silver: "#8A8D8F",     // Pantone 877 C
          surface: "#F4F7FC",    // Light cool canvas
        },
      },
      fontFamily: {
        sans: [
          '"Avenir Next"',
          "Avenir",
          "Roboto",
          '"Noto Sans TC"',
          "-apple-system",
          "BlinkMacSystemFont",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
};
