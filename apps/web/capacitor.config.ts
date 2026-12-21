import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
    appId: 'id.sawitkalkulator.app',
    appName: 'SawitKalkulator',
    webDir: 'dist',
    server: {
        androidScheme: 'https',
    },
    android: {
        backgroundColor: '#F7F8F5',
    },
};

export default config;
