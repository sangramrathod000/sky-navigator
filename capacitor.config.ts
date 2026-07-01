import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Trilok / Sky Navigator — Capacitor config.
 *
 * TanStack Start is an SSR framework, so the Android app runs as a native shell
 * over the hosted web app. Set CAP_SERVER_URL to the URL you want the WebView
 * to load:
 *
 *   • Development (live-reload from your laptop):
 *       CAP_SERVER_URL=http://192.168.x.x:8080 npx cap sync android
 *
 *   • Release (published Lovable URL, custom domain, or self-hosted origin):
 *       CAP_SERVER_URL=https://your-app.lovable.app npx cap sync android
 *
 * If CAP_SERVER_URL is not set, no server URL is embedded and the WebView will
 * fall back to bundled dist/client assets (useful once a static SPA build is
 * wired up). Cleartext HTTP is only allowed when the URL starts with http://.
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
