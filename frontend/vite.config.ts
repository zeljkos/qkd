import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5175,
    proxy: {
      '/simulate': 'http://localhost:8002',
      '/health': 'http://localhost:8002',
      '/bloch': 'http://localhost:8002',
    },
  },
})
