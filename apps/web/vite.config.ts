import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [react(), tailwindcss()],
    resolve: {
        alias: {
            '@': path.resolve(__dirname, 'src'),
            '@sawit/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
        },
    },
    optimizeDeps: {
        include: ['decimal.js', 'zod'],
    },
    build: {
        commonjsOptions: {
            include: [/packages\/shared/, /node_modules/],
        },
    },
    server: {
        port: 5173,
        host: '127.0.0.1',
        proxy: {
            '/api': {
                target: 'http://127.0.0.1:3001',
                changeOrigin: true,
            },
        },
    },
});
