/** Chrome with a real graphics chip, at the size and pixel density of a common laptop. */
import fs from 'node:fs'
import puppeteer from 'puppeteer-core'

const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((p) => p && fs.existsSync(p))

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export function open(more = []) {
  return puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    protocolTimeout: 900000,
    args: [...(process.platform === 'win32' ? [`--use-angle=${process.env.WARP ? 'd3d11-warp' : 'd3d11'}`] : []), // without a graphics chip, reading back a picture drawn on a "graphics chip" takes minutes
    ...((process.env.WARP || process.env.SOFT) && !process.env.PROFILE ? ['--disable-accelerated-2d-canvas'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--disable-component-update', ...more],
    defaultViewport: process.env.WARP ? { width: 480, height: 270 } : { width: 1536, height: 730, deviceScaleFactor: 1.25 },
  })
}

/** Opens the museum with its own content (no database) and waits until the visitor is inside. */
export async function enter(page, base, tier, more = '') {
  page.on('pageerror', (e) => console.log('page error', e.message))
  await page.goto(`${base}/gallery?autostart&noarrival&static&noanalytics&quality=${tier}${more}`, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.waitForFunction(() => window.__museum?.store.getState().phase === 'entered' && window.__museum.store.getState().sceneCompiled, { timeout: 240000, polling: 300 })
}
