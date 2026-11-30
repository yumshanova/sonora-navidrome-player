import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sonora.navidrome',
  appName: 'Sonora',
  webDir: 'dist',
  backgroundColor: '#07090e',
  server: {
    androidScheme: 'http',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#07090e',
  },
};

export default config;
