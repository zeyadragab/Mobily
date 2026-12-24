// Local print bridge for the store PC. Zero dependencies: `node bridge.mjs`
// Lets the web app pick the Windows printer (receipt vs. label) without the print dialog and open the cash drawer.
import http from 'node:http'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const PORT = Number(process.env.PRINT_BRIDGE_PORT ?? 9100)
const ORIGINS = (process.env.PRINT_BRIDGE_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173').split(',')
const dir = path.dirname(fileURLToPath(import.meta.url))
const ps = (args) => new Promise((resolve, reject) =>
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', ...args], { windowsHide: true, timeout: 15000 },
    (err, out, errOut) => (err ? reject(new Error(errOut || err.message)) : resolve(out.trim()))))

async function printers() {
  const out = await ps(['-Command', 'Get-Printer | Select-Object Name,PortName,DriverName,PrinterStatus | ConvertTo-Json -Compress'])
  const list = out ? JSON.parse(out) : []
  return Array.isArray(list) ? list : [list]
}
const known = async (name) => {
  const list = await printers()
  if (!list.some((p) => p.Name === name)) throw Object.assign(new Error('Unknown printer'), { status: 400 })
  return name
}
const body = (req) => new Promise((resolve) => { let s = ''; req.on('data', (c) => { s += c; if (s.length > 4096) req.destroy() }); req.on('end', () => { try { resolve(JSON.parse(s || '{}')) } catch { resolve({}) } }) })

http.createServer(async (req, res) => {
  const origin = req.headers.origin
  if (origin && ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Private-Network', 'true')
    res.setHeader('Vary', 'Origin')
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'content-type')
  const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)) }
  if (req.method === 'OPTIONS') return send(204, {})
  // Only the app's own origin may drive the printers (a random website must not open the drawer).
  if (origin && !ORIGINS.includes(origin)) return send(403, { error: 'origin not allowed' })
  try {
    if (req.url === '/health') return send(200, { ok: true })
    if (req.url === '/printers' && req.method === 'GET') return send(200, await printers())
    if (req.url === '/default' && req.method === 'POST') {
      const { printer } = await body(req)
      await ps(['-File', path.join(dir, 'default.ps1'), '-Printer', await known(printer)])
      return send(200, { ok: true })
    }
    if (req.url === '/drawer' && req.method === 'POST') {
      const { printer } = await body(req)
      await ps(['-File', path.join(dir, 'drawer.ps1'), '-Printer', await known(printer)])
      return send(200, { ok: true })
    }
    send(404, { error: 'not found' })
  } catch (e) { send(e.status ?? 500, { error: String(e.message ?? e) }) }
}).listen(PORT, '127.0.0.1', () => console.log(`print bridge on http://127.0.0.1:${PORT}  (origins: ${ORIGINS.join(', ')})`))
