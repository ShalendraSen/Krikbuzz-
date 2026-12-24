import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./web/index.html', './web/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#081426',
          900: '#0D1E38',
          850: '#122748',
          800: '#19325A',
          700: '#244270',
        },
        brand: {
          DEFAULT: '#1264F5',
          hover: '#0E52CC',
        },
        live: {
          DEFAULT: '#19C37D',
        },
        surface: {
          DEFAULT: '#F5F7FB',
          alt: '#E9EEF6',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
