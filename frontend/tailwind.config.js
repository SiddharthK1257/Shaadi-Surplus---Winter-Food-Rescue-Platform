import colors from 'tailwindcss/colors';

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        background: '#f0f9ff',
        surface: '#ffffff',
        primary: '#0f172a',
        secondary: '#334155',
        accent: {
          DEFAULT: '#0284c7',
          hover: '#0369a1',
        },
        frost: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          300: '#7dd3fc',
          500: '#0ea5e9',
          700: '#0369a1',
          900: '#0c4a6e',
        },
        green: {
          ...colors.emerald,
          DEFAULT: '#0d9488',
        },
        muted: '#64748b',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
