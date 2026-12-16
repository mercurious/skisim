import { readFile } from 'node:fs/promises'

export async function load(page, id, lens) {
  const url = `https://snow.test/tapes/${id}.ski`
  const bytes = await readFile(`evidence/inputs/${id}.ski`)
  await page.route(url, route => route.fulfill({ contentType: 'application/octet-stream', body: bytes }), { times: 1 })
  return page.evaluate(async ({ url, lens }) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Cannot load recording: ${response.status}`)
    await window.instrument.load(await response.blob(), lens)
    return window.instrument.info
  }, { url, lens })
}
