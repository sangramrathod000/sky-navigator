import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Trilok / Sky Navigator — Capacitor config.
 *
 * Production (default): NO server url. The app is a client-side SPA bundled in
 * dist/client and loaded from the APK (works offline, no laptop/server needed).
 *
 * Development live-reload ONLY (phone loads the dev server on your laptop):
 *     CAP_SERVER_URL=http://192.168.x.x:8080 npx cap sync android
 * Never ship a build synced with CAP_SERVER_URL set. Cleartext HTTP is only
 * enabled when that URL itself starts with http://.
 */
const serverUrl = process.env.CAP_SERVER_URL?.trim() || undefined;
const cleartext = !!serverUrl && serverUrl.startsWith('http://');

const config: CapacitorConfig = {
  appId: 'com.skynavigator.app',
  appName: 'Trilok',
  webDir: 'dist/client',
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: process.env.NODE_ENV !== 'production',
    backgroundColor: '#0b1220',
  },
  ...(serverUrl
    ? {
        server: {
          url: serverUrl,
          cleartext,
          androidScheme: cleartext ? 'http' : 'https',
        },
      }
    : {}),
  plugins: {
    // Routes fetch/XHR through native HTTP so APIs without CORS headers still work in the APK.
    CapacitorHttp: { enabled: true },
    SplashScreen: {
      launchShowDuration: 800,
      backgroundColor: '#0b1220',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    CapacitorSQLite: {
      androidIsEncryption: false,
    },
  },
};

export default config;
