import type { CapacitorConfig } from '@capacitor/cli';

// Android packaging of the shared React frontend (SRS 4/30.2).
// Install @capacitor/core @capacitor/cli @capacitor/android, then:
//   npx cap add android && npx cap sync && npx cap open android
const config: CapacitorConfig = {
  appId: 'com.repairshop.app',
  appName: 'Repair Shop Management',
  webDir: 'dist',
  server: {
    // In production point the WebView at the deployed HTTPS frontend URL,
    // or bundle the built assets locally (default).
    androidScheme: 'https',
  },
};

export default config;
