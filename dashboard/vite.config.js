import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

function canCommandPlugin() {
  return {
    name: 'can-command-plugin',
    configureServer(server) {
      server.middlewares.use('/api/sample-log', (req, res) => {
        const logPath = path.resolve(import.meta.dirname, '../logs/anomali.log')
        if (!fs.existsSync(logPath)) {
          res.statusCode = 404
          res.end('No sample log found')
          return
        }
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        res.end(fs.readFileSync(logPath, 'utf8'))
      })

      server.middlewares.use('/api/cmd', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end('Method Not Allowed')
          return
        }
        const url = new URL(req.url, 'http://localhost')
        const action = (url.searchParams.get('action') || '').trim()
        const allowed = new Set(['FUZZ_0', 'FUZZ_1', 'FUZZ_2', 'FUZZ_3', 'FUZZ_5', 'AUTO_ON', 'AUTO_OFF'])
        if (!allowed.has(action)) {
          res.statusCode = 400
          res.end('Invalid action')
          return
        }
        const logsDir = path.resolve(import.meta.dirname, '../logs')
        fs.mkdirSync(logsDir, { recursive: true })
        fs.writeFileSync(path.join(logsDir, 'can_cmd.txt'), action + '\n', 'utf8')
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ ok: true, action }))
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), canCommandPlugin()],
})
