import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { resolve } from 'node:path'

export const chrome = process.env.CHROME_PATH || '/usr/bin/google-chrome'
export const flags = ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan',
  '--disable-background-networking', '--disable-default-apps', '--disable-sync', '--disable-extensions',
  '--no-first-run', '--no-default-browser-check', '--disable-background-mode', '--password-store=basic',
  '--autoplay-policy=no-user-gesture-required']
export const asahi = '/usr/share/vulkan/icd.d/asahi_icd.aarch64.json'
export const environment = existsSync(asahi) ? { ...process.env, VK_DRIVER_FILES: asahi, VK_ICD_FILENAMES: asahi } : process.env

export async function isolated(run) {
  const profile = await mkdtemp(resolve('.chrome-'))
  try { return await run(profile) }
  finally { await rm(profile, { recursive: true, force: true, maxRetries: 5 }) }
}
