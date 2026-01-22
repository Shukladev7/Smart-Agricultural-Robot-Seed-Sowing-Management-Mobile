/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require("nativewind/preset")], // 👈 THIS is the missing part
  content: [
    "./App.{js,jsx,ts,tsx}",
    "./app/**/*.{js,jsx,ts,tsx}",  // if using Expo Router
    "./src/**/*.{js,jsx,ts,tsx}"   // if using src folder
  ],
  theme: {
    extend: {},
  },
  plugins: [],
};
