import { createVuetify } from 'vuetify'

export default createVuetify({
  icons: { defaultSet: 'mdi' },
  theme: {
    defaultTheme: 'light',
    themes: {
      light: {
        colors: {
          primary: '#18734c',
          secondary: '#075d32',
          surface: '#ffffff',
          background: '#f4f7f4',
          error: '#b42318',
        },
      },
      dark: {
        dark: true,
        colors: {
          primary: '#72d49a',
          secondary: '#a1f4bc',
          surface: '#17231b',
          background: '#101a14',
          error: '#ff817d',
        },
      },
      'dark-blue': {
        dark: true,
        colors: {
          primary: '#86aaff',
          secondary: '#bfd0ff',
          surface: '#141d33',
          background: '#0b1020',
          error: '#ff8a9b',
        },
      },
      'dark-purple': {
        dark: true,
        colors: {
          primary: '#c2a4ff',
          secondary: '#ddccff',
          surface: '#1c1730',
          background: '#110d1f',
          error: '#ff91ad',
        },
      },
    },
  },
  defaults: {
    VBtn: { rounded: 'lg', elevation: 0, height: 42 },
    VCard: { rounded: 'xl', elevation: 0 },
    VTextField: { variant: 'outlined', density: 'comfortable' },
    VSelect: { variant: 'outlined', density: 'comfortable' },
  },
})
