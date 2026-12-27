import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./web/index.html', './web/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        editorial: {
          bg: 'var(--color-bg)',
          surface: 'var(--color-surface)',
          elevated: 'var(--color-elevated)',
          text: 'var(--color-text)',
          muted: 'var(--color-text-muted)',
          green: 'var(--color-green)',
          'green-soft': 'var(--color-green-soft)',
          live: 'var(--color-live)',
          border: 'var(--color-border)',
          danger: 'var(--color-danger)',
          blue: 'var(--color-blue)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
