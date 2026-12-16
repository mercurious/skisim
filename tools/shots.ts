import type { Lens } from '../src/camera.ts'

export interface Shot {
  id: string, run: string, view: Lens, from: number, seconds: number,
  // [seconds into this clip, duration] for the continuous showreel edit.
  use?: [number, number]
}
export const fps = 60, width = 1920, height = 1080
export const shots: Shot[] = [
  { id: '01-ridge', run: 'descent', view: 'follow', from: 2, seconds: 6, use: [0, 4.5] },
  { id: '02-north-face', run: 'descent', view: 'pov', from: 30, seconds: 5, use: [.5, 4] },
  { id: '25-cliff', run: 'big-cliff', view: 'follow', from: 0, seconds: 5, use: [.5, 4] },
  { id: '03-wind-lip', run: 'descent', view: 'follow', from: 79, seconds: 5, use: [.5, 4] },
  { id: '04-powder', run: 'powder', view: 'cinema', from: 1, seconds: 6, use: [.5, 3.5] },
  { id: '05-glade', run: 'descent', view: 'pov', from: 121, seconds: 5, use: [.5, 4] },
  { id: '06-turns', run: 'linked', view: 'follow', from: 0, seconds: 7, use: [.5, 5] },
  { id: '07-rollers', run: 'rollers', view: 'pov', from: .5, seconds: 7, use: [.5, 4] },
  { id: '26-butter', run: 'nose', view: 'cinema', from: 0, seconds: 4, use: [0, 3] },
  { id: '08-backflip', run: 'triple', view: 'cinema', from: .5, seconds: 5, use: [0, 5] },
  { id: '09-spin', run: 'triple', view: 'pov', from: 11, seconds: 5, use: [.5, 4] },
  { id: '10-off-axis', run: 'triple', view: 'follow', from: 20.5, seconds: 6, use: [.5, 5] },
  { id: '11-rail', run: 'rail', view: 'cinema', from: 0, seconds: 4, use: [.5, 3] },
  { id: '12-switch', run: 'switch', view: 'follow', from: .5, seconds: 5 },
  { id: '13-roof', run: 'lodge', view: 'follow', from: 1.5, seconds: 5, use: [.5, 4] },
  { id: '14-underpass', run: 'tunnel', view: 'pov', from: .5, seconds: 4, use: [.5, 3] },
  { id: '15-lake', run: 'lake', view: 'cinema', from: 1, seconds: 7, use: [.5, 5.5] },
  { id: '16-turns-pov', run: 'linked', view: 'pov', from: 0, seconds: 7 },
  { id: '17-air-follow', run: 'triple', view: 'follow', from: .5, seconds: 5 },
  { id: '18-air-pov', run: 'triple', view: 'pov', from: .5, seconds: 5 },
  { id: '19-carve', run: 'carve', view: 'overhead', from: 0, seconds: 5 },
  { id: '20-smear', run: 'smear', view: 'overhead', from: 0, seconds: 5 },
  { id: '21-short', run: 'spin-short', view: 'follow', from: 1.5, seconds: 5 },
  { id: '22-ice', run: 'ice', view: 'pov', from: 1, seconds: 5 },
  { id: '23-stairs', run: 'steps', view: 'cinema', from: .5, seconds: 4 },
  { id: '24-storm', run: 'storm', view: 'follow', from: 1, seconds: 5 },
  { id: '27-wall', run: 'quarter', view: 'cinema', from: 0, seconds: 5 },
  { id: '28-frontflip', run: 'frontflip', view: 'follow', from: .5, seconds: 5 },
  { id: '29-powder-pov', run: 'powder', view: 'pov', from: 1, seconds: 6 },
  { id: '30-cliff-pov', run: 'big-cliff', view: 'pov', from: 0, seconds: 5 },
]
