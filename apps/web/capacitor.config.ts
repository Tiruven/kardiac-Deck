const config = {
  appId: 'mu.kardiacdeck.app',
  appName: 'Kardiac Deck',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'kardiacdeck',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#0f172a',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0f172a',
    },
  },
};

export default config;
