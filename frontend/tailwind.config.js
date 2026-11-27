/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#0B3558',
        teal: '#087E8B',
        emerald: {
          DEFAULT: '#16A36A',
          500: '#16A36A',
          600: '#138A59',
        },
        offwhite: '#F7F9FC',
        charcoal: '#263445',
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(11, 53, 88, 0.06), 0 1px 2px -1px rgba(11, 53, 88, 0.04)',
      },
    },
  },
  plugins: [],
};
