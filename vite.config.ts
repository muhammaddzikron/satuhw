import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: '/',
    plugins: [react(), tailwindcss()],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY || process.env.GEMINI_API_KEY || null),
    },
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), './src'),
      },
      dedupe: [
        'react',
        'react-dom',
        'zustand',
      ],
    },
    optimizeDeps: {
      include: [
        'react',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-dom',
        'react-dom/client',
        'react-router-dom',
        'motion/react',
        'zustand',
        'zustand/middleware',
        'lucide-react',
        'clsx',
        'tailwind-merge',
        'dompurify',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'html2canvas',
        'html5-qrcode',
        'jspdf',
        'jspdf-autotable',
        'qrcode',
        'xlsx',
        'axios',
        '@google/genai',
        'page-flip',
        'pdfjs-dist/legacy/build/pdf.mjs',
      ],
    },
    build: {
      chunkSizeWarningLimit: 2000,
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom', 'react-router-dom', 'zustand'],
            'vendor-pdf': ['jspdf', 'jspdf-autotable', 'html2canvas'],
            'vendor-icons': ['lucide-react'],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify - file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      warmup: {
        clientFiles: [
          './src/App.tsx',
          './src/pages/HomePage.tsx',
          './src/pages/AdminDashboard.tsx',
        ],
      },
    },
  };
});
