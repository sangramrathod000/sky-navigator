import type { CapacitorConfig } from '@capacitor/cli';

// Production = bundled client-side app loaded from webDir (no server, no network dependency).
// Live-reload on a phone during development ONLY: set CAP_DEV_SERVER_URL (https preferred), e.g.
//   CAP_DEV_SERVER_URL=http://192.168.x.x:8080 npx cap run android
const devUrl = process.env.CAP_DEV_SERVER_URL;

const config: CapacitorConfig = {
  appId: 'com.skynavigator.app',
  appName: 'Sky Navigator',
  webDir: 'dist/client',
  plugins: {
    // Routes fetch/XHR through native HTTP so APIs without CORS headers still work in the APK.
    CapacitorHttp: { enabled: true },
  },
  ...(devUrl
    ? { server: { url: devUrl, cleartext: devUrl.startsWith('http://') } }
    : {}),
};

export default config;
