import { mkdir, writeFile } from 'node:fs/promises'
import { withPage } from './browser.mjs'

const [mode = 'local', folder = '.cache/range', ...shots] = process.argv.slice(2)
const images = shots.length ? shots : ['range:follow:0', 'linked:follow:0.93', 'linked:pov:1.15', 'rollers:follow:3.25', 'powder:follow:4.6', 'ice:pov:3.9', 'smear:overhead:3.25']
await mkdir(folder, { recursive: true })
await withPage(mode, async (page, open) => {
  await open()
  console.log(await page.evaluate(() => window.instrument.info))
  for (const shot of images) {
    const [course, lens, time, w = '1280', h = '720'] = shot.split(':')
    const result = await page.evaluate(async ({ course, lens, time, w, h }) => {
      const api = window.instrument
      api.reset(course, lens)
      api.step(Math.round(time * api.info.hz))
      api.draw(+w, +h)
      const data = await api.readback()
      await api.flush()
      return { data, ...api.sample() }
    }, { course, lens, time, w, h })
    const path = `${folder}/${course}-${lens}-${time}`
    const { data, ...telemetry } = result
    await writeFile(`${path}.png`, Buffer.from(data.split(',')[1], 'base64'))
    await writeFile(`${path}.json`, JSON.stringify(telemetry))
    console.log(path, result.s.mode, `${result.s.speed.toFixed(2)} m/s`, `${result.s.load.toFixed(2)} g`)
  }
})
