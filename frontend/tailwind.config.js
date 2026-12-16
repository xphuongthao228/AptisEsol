/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Montserrat', 'Inter', 'ui-sans-serif', 'system-ui']
      },
      colors: {
        brand: {
          50: '#F0F6FC',
          100: '#D6E5EE',
          200: '#AAD0F1',
          300: '#8ABCE8',
          500: '#66A3DF',
          600: '#236AAD',
          700: '#1B568E'
        },
        sky: {
          50: '#F0F6FC',
          100: '#E3F0FA',
          200: '#AAD0F1',
          300: '#66A3DF'
        },
        navy: '#0D2A4B',
        slatePanel: '#5F728B',
        accent: {
          blue: '#66A3DF',
          orange: '#F89115'
        }
      },
      boxShadow: {
        soft: '0 8px 24px rgba(13, 42, 75, 0.08)',
        lift: '0 18px 45px rgba(13, 42, 75, 0.14)'
      }
    }
  },
  plugins: []
};
