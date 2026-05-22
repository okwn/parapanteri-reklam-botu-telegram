/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        background: '#0f1117',
        'background-secondary': '#1a1d2e',
        'background-tertiary': '#252a3d',
        border: '#2d3348',
        'text-primary': '#f0f0f0',
        'text-secondary': '#8b8f9e',
        accent: '#f59e0b',
        'accent-hover': '#d97706',
        success: '#22c55e',
        warning: '#f59e0b',
        error: '#ef4444',
      },
      fontFamily: {
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
};