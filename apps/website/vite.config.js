import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import path from 'path';
import { transformToHackathonHtml } from '../../scripts/generateHackathonHtml.js';

function hackathonHtmlPlugin() {
  return {
    name: 'hackathon-html-plugin',
    closeBundle() {
      try {
        const distDir = path.resolve(__dirname, 'dist');
        const indexPath = path.join(distDir, 'index.html');
        if (fs.existsSync(indexPath)) {
          const rawHtml = fs.readFileSync(indexPath, 'utf-8');
          const hackathonHtml = transformToHackathonHtml(rawHtml);
          fs.writeFileSync(path.join(distDir, 'hackathon.html'), hackathonHtml, 'utf-8');
          console.log('[website-vite] Generated hackathon.html in apps/website/dist');
        }
      } catch (err) {
        console.warn('[website-vite] Warning: Could not generate hackathon.html:', err.message);
      }
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  envDir: path.resolve(__dirname, '../../'),
  plugins: [
    tailwindcss(),
    react(),
    hackathonHtmlPlugin()
  ],
  resolve: {
    alias: {
      '@nacos/animations': path.resolve(__dirname, '../../packages/animations/src/index.js'),
      '@nacos/media': path.resolve(__dirname, '../../packages/media/src/index.js'),
      '@nacos/supabase/adminAuth': path.resolve(__dirname, '../../packages/supabase/src/adminAuth.js'),
      '@nacos/supabase/idCard': path.resolve(__dirname, '../../packages/supabase/src/idCard.js'),
      '@nacos/supabase/auth': path.resolve(__dirname, '../../packages/supabase/src/auth.js'),
      '@nacos/supabase/media': path.resolve(__dirname, '../../packages/supabase/src/media.js'),
      '@nacos/supabase/academicProgressionService': path.resolve(__dirname, '../../packages/supabase/src/academicProgressionService.js'),
      '@nacos/supabase/results': path.resolve(__dirname, '../../packages/supabase/src/results.js'),
      '@nacos/supabase': path.resolve(__dirname, '../../packages/supabase/src/index.js'),
      '@nacos/ui': path.resolve(__dirname, '../../packages/ui/src/index.js'),
      '@nacos/types': path.resolve(__dirname, '../../packages/types/src/index.js'),
      '@nacos/config/academic': path.resolve(__dirname, '../../packages/config/academic.js'),
      '@nacos/config/grading': path.resolve(__dirname, '../../packages/config/grading.js'),
      '@nacos/config/idCardTemplate': path.resolve(__dirname, '../../packages/config/idCardTemplate.js'),
      '@nacos/config/seo': path.resolve(__dirname, '../../packages/config/seo.js'),
      '@nacos/config/urls': path.resolve(__dirname, '../../packages/config/urls.js'),
      '@nacos/config': path.resolve(__dirname, '../../packages/config/tailwind.preset.js')
    }
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
  esbuild: {
    target: 'esnext'
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'esnext'
    },
    exclude: [
      'bcrypt',
      'jsonwebtoken',
      'crypto',
      'fs',
      'path',
      'express',
      'mysql',
      'mysql2/promise',
      'dotenv'
    ],
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      external: [
        /^backend\/.*/,
      ],
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('react-dom') || id.includes('react-router') || /[/\\]node_modules[/\\]react[/\\]/.test(id)) return 'vendor-react';
          if (id.includes('@supabase')) return 'vendor-supabase';
          if (id.includes('framer-motion') || id.includes('gsap') || id.includes('lenis')) return 'vendor-motion';
          if (id.includes('lucide-react')) return 'vendor-icons';
          return undefined;
        },
      },
    },
  },
});
