import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.beyza.scrapbook',
  appName: 'Scrapbook',
  webDir: 'dist',
  android: {
    // WebView renders at device refresh rate; keep hardware acceleration on.
    allowMixedContent: false,
    backgroundColor: '#efe6d8',
  },
};

export default config;
