import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: true,
  },
  build: {
    chunkSizeWarningLimit: 650,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              debugName: 'three-vendor',
              name(moduleId) {
                if (moduleId.includes('node_modules/three')) return 'three-vendor';
                return null;
              },
            },
          ],
        },
      },
    },
  },
});
