/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        app: 'var(--app-bg)',
        card: 'var(--card-bg)',
        muted: 'var(--muted)',
        accent: 'var(--accent)',
        'warm-100': 'var(--warm-100)',
        cream: '#f7f1e8',
        paper: '#fffdf9',
        terracotta: '#bd705d',
        rose: '#d99b9c',
        sage: '#88a28b',
        ink: '#433d38',
        plum: '#39313b',
      },
      boxShadow: {
        cozy: '0 12px 30px rgba(89, 66, 49, 0.08)',
      },
    },
  },
  plugins: [],
}
