/** @type {import('tailwindcss').Config} */
export default {
  // Hover styles only on devices that really hover (mouse). On phones a tap leaves a "sticky" :hover on
  // whatever button lands under the finger next (e.g. an answer on the next question looked pre-selected).
  future: { hoverOnlyWhenSupported: true },
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ludiko: {
          pink: '#FFB6C1',
          blue: '#87CEEB',
          green: '#98FB98',
          yellow: '#FFFACD',
          purple: '#DDA0DD',
          orange: '#FFDAB9',
          bg: '#FFF8F0',
          text: '#4A4A4A',
        },
      },
      fontFamily: {
        nunito: ['Nunito', 'sans-serif'],
        dyslexic: ['OpenDyslexic', 'sans-serif'],
      },
      keyframes: {
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(40px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'confetti-fall': {
          '0%': { opacity: '1', transform: 'translateY(0) translateX(0) rotate(0deg)' },
          '100%': { opacity: '0', transform: 'translateY(100vh) translateX(var(--drift, 0px)) rotate(720deg)' },
        },
      },
      animation: {
        'slide-up': 'slide-up 0.6s ease-out forwards',
        'confetti-fall': 'confetti-fall 2.5s ease-in forwards',
      },
    },
  },
  plugins: [],
};
