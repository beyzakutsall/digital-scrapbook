import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.beyza.scrapbook',
  appName: 'Scrapbook',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#efe6d8',
  },
  plugins: {
    // Over-the-air web updates (see src/update/ota.ts). If a new web bundle does not
    // call ready() within 10 s, the next launch rolls back to the last good one.
    LiveUpdate: {
      readyTimeout: 10000,
      autoDeleteBundles: true,
      autoBlockRolledBackBundles: true,
      autoUpdateStrategy: 'none',
    },
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      backgroundColor: '#efe6d8',
      showSpinner: false,
    },
    CapacitorHttp: { enabled: false },
  },
};

export default config;
