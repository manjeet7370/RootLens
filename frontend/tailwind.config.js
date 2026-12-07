export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        ink: { 950: '#0c1018', 900: '#111723', 800: '#192131', 700: '#243046', 600: '#33425e' },
        lens: { 400: '#5ad1e6', 500: '#2fb8d0', 600: '#1f93a8' },
      },
    },
  },
  plugins: [],
};
