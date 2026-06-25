/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: '#14181F', // sidebar / chrome — near-black with a navy lean, not pure black
          soft: '#5B6270', // secondary text on paper
        },
        paper: '#FAFAF9', // content background — a whisper warmer than pure white
        line: '#E4E4E0', // hairline borders
        accent: {
          DEFAULT: '#3454D1', // signature accent — "the circuit is live"
          soft: '#EEF1FC',
        },
        flow: {
          green: '#1F9D6F',
          'green-soft': '#E7F6EF',
          amber: '#C77F1A',
          'amber-soft': '#FBF1E2',
          red: '#C23B3B',
          'red-soft': '#FBEAEA',
        },
      },
      fontFamily: {
        display: ['var(--font-display)', 'sans-serif'],
        body: ['var(--font-body)', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
      borderRadius: {
        DEFAULT: '6px',
        lg: '10px',
      },
      keyframes: {
        flowdash: {
          to: { strokeDashoffset: '-24' },
        },
      },
      animation: {
        flowdash: 'flowdash 1.2s linear infinite',
      },
    },
  },
  plugins: [],
};
