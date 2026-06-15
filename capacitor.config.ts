import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.skynavigator.app',
  appName: 'Sky Navigator',
  webDir: 'dist/client',
  server: {
    url: 'http://10.93.118.177:8080',
    cleartext: true
  }
};

export default config;
