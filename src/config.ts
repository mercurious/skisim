// Each tuple is [initial, minimum, maximum, step]. Used both headless and by the live editor.
type Ranges = Record<string, readonly [number, number, number, number]>
// Filter edges (Hz), gain, chatter strength, softened rush, resonant Hz and resonance gain.
type Timbre = [number, number, number, number, number, number, number]
function snow(glide: number, grip: number, response: number, sink: number, cushion: number, rough: number, cut: number,
  [low, high, gain, chatter, rush, frequency, ring]: Timbre) {
  return {
    glide: [glide, 0, 1.5, .001], grip: [grip, 0, 4, .01], response: [response, .01, 1, .005],
    sink: [sink, 0, .75, .001], cushion: [cushion, .2, 4, .01], rough: [rough, 0, 1, .01], cut: [cut, 0, 1.2, .01],
    low: [low, 55, 6000, 5], high: [high, 500, 17000, 10], gain: [gain, 0, 2, .01],
    chatter: [chatter, 0, 1, .01], rush: [rush, 0, 1.5, .01], frequency: [frequency, 80, 3600, 1], ring: [ring, 0, 1.5, .01],
  } satisfies Ranges
}
export const surfaces = {
  groom: snow(.034, 2.2, .065, .008, 1, .02, 1, [1450, 7900, .73, .04, .08, 582, .23]),
  ice: snow(.015, .39, .055, .001, .72, .88, .89, [3100, 12800, 1.21, .46, .02, 2280, .26]),
  powder: snow(.068, 1.52, .285, .48, 2.7, .04, .76, [125, 1480, .49, .01, .76, 175, .33]),
  crust: snow(.074, 1.29, .099, .046, .97, .73, .9, [910, 9700, 1.12, .35, .18, 960, .36]),
  chop: snow(.088, 1.40, .13, .118, 1.25, .64, .89, [570, 6500, .88, .24, .31, 371, .54]),
  corn: snow(.089, 1.65, .105, .07, 1.22, .27, .94, [650, 4400, .78, .11, .4, 557, .34]),
  slush: snow(.146, 1.1, .155, .16, 1.42, .22, .88, [280, 3500, .72, .14, .53, 243, .45]),
  grass: snow(.26, 1.13, .145, .029, .79, .56, .61, [450, 3400, .93, .38, .12, 420, .26]),
  dirt: snow(.39, .98, .125, .011, .65, .83, .52, [850, 6900, 1.05, .48, .14, 588, .41]),
  scree: snow(.53, .79, .13, .02, .67, .96, .47, [1200, 11000, 1.22, .63, .08, 783, .49]),
  rock: snow(.78, .28, .06, 0, .43, 1, .27, [2000, 10300, 1.27, .72, .03, 632, .59]),
  wood: snow(.025, .042, .065, 0, .61, .21, 0, [370, 4200, .68, .31, .09, 284, 1.33]),
  metal: snow(.012, .018, .05, 0, .49, .13, 0, [2300, 11800, .88, .28, .01, 1571, .73]),
  lake: snow(.011, .22, .05, 0, .58, .48, .68, [2550, 12000, 1.11, .46, .03, 1760, .25]),
  asphalt: snow(.31, .69, .076, 0, .42, .84, .34, [1540, 10400, 1.26, .56, .07, 960, .34]),
}
export type Surface = keyof typeof surfaces
export const materials = Object.keys(surfaces) as Surface[]
export const ranges = {
  body: {
    mass: [90, 45, 130, 1], gravity: [9.81, 2, 16, .01], airDensity: [1.07, .7, 1.3, .01],
    standingCdA: [.56, .1, 1.4, .01], tuckCdA: [.217, .08, .7, .001], reflex: [.86, 0, 1, .01],
    height: [.98, .86, 1.12, .01], compression: [.39, .18, .48, .01], extension: [.112, .04, .21, .001],
    stiffness: [411, 80, 880, 1], damping: [26, 3, 55, .5], absorption: [.68, .1, 1, .01],
    push: [1.45, 0, 4, .01], pumpRate: [2.5, .5, 6, .01], poleDrive: [5.8, 0, 10, .1],
    footPressure: [.047, 0, .15, .001], reachSpeed: [2.6, .5, 5, .1],
  },
  ski: {
    length: [1.85, 1.3, 2.2, .01], waist: [.11, .065, .16, .001], sidecut: [20, 10, 45, .1],
    maxEdge: [64, 35, 79, .1], angulation: [.105, 0, .4, .005], tipBite: [.21, 0, .6, .01],
    gripKnee: [12, 2, 26, .5], chatter: [32, 14, 60, 1], driftAngle: [7.8, 1, 26, .1],
    steer: [1.06, .4, 2, .01], pivot: [79, 25, 90, 1], pivotTime: [.115, .04, .44, .005],
    flexStiffness: [50000, 15000, 120000, 100], rebound: [.73, 0, 1, .01],
    planeSpeed: [8.7, 4, 22, .1], crossover: [.086, 0, .18, .001], stance: [.395, .28, .65, .005],
    pressAngle: [15.5, 4, 25, .5], pressPoint: [.38, .21, .4, .005], pressTime: [.12, .06, .4, .005],
  },
  response: {
    hips: [.089, .025, .26, .001], shoulders: [.11, .025, .35, .001], pitch: [.09, .02, .32, .001],
    legs: [.045, .01, .2, .001], pushRate: [.029, .01, .2, .001], lean: [.121, .035, .32, .001],
    loadSplit: [.36, .1, .49, .01], edgeBite: [.735, .31, .97, .005], floatGrip: [.22, .05, .61, .01],
    gripWarning: [.81, .48, 1, .01], fullSkid: [1.56, 1.12, 3, .01], tailWash: [.22, 0, .48, .01],
    springTime: [.063, .015, .24, .001], spinPivot: [3.2, .5, 7, .1], sinkTime: [.15, .03, .55, .005],
    maxLegForce: [6.5, 3, 10, .1], bottomOut: [.36, .24, .54, .01],
    torso: [.052, .01, .18, .001], loadLag: [.058, .01, .16, .001], switchLook: [128, -145, 145, 1],
  },
  flight: {
    pitchInertia: [16.2, 7, 34, .1], yawInertia: [6.6, 3, 16, .1], flipRatio: [2.04, 1, 2.9, .01],
    spinRatio: [1.78, 1, 2.8, .01], lever: [.164, .05, .36, .001], throwLever: [.141, .02, .31, .001],
    torqueMemory: [.172, .05, .32, .001], shoulderTransfer: [.61, .1, 1.4, .01], carveTransfer: [.76, 0, 1.3, .01],
    transition: [.36, 0, 1, .01], rollTransfer: [.68, 0, 2, .01], grabReach: [.165, .05, .4, .005],
    centering: [.016, 0, .05, .001], rampBalance: [.072, 0, .15, .001], wallBalance: [.055, 0, .13, .001],
    spotAngle: [31, 0, 52, 1], spotWindow: [.37, .1, .65, .01], landingAngle: [22, 8, 38, 1],
    cleanHeight: [1.25, .45, 2, .05], crashHeight: [2.72, 1.5, 4.5, .01], reboundLoss: [.83, .4, .98, .01],
    soakTime: [.226, .12, .48, .002], recovery: [1.86, 1.25, 2.5, .01], tumbleFriction: [.79, .35, 1.4, .01],
    snowDrag: [.086, 0, .25, .001], collisionSpeed: [3.8, 1.5, 8, .1],
  },
  controls: {
    attack: [.34, .06, .9, .01], release: [.205, .05, .8, .005], legAttack: [.23, .05, .8, .005],
    legRelease: [.091, .04, .6, .001], deadzone: [.085, 0, .3, .005], mouseGain: [.008, .001, .04, .001],
    vibration: [.76, 0, 1, .01], rewind: [2.4, .5, 6, .1],
  },
  camera: {
    fov: [64, 36, 100, .5], povFov: [94, 55, 116, .5], speedFov: [10, 0, 28, .5],
    bank: [.21, 0, .82, .01], sink: [.19, 0, .55, .01], float: [.215, 0, .65, .01],
    blur: [.28, 0, 1, .01], steady: [0, 0, 1, 1], distance: [4.15, 1.95, 8, .05],
    height: [1.33, .45, 2.6, .01], turnLag: [.19, .03, .65, .005], headSpeed: [440, 145, 720, 5],
    orbit: [1.18, 0, 2.7, .01], boom: [7.3, 4, 15, .1], replayFov: [46, 30, 79, .5], headDip: [27, 8, 40, .5],
    headLag: [.057, .01, .17, .001], airLag: [.029, .01, .11, .001], chaseSpeed: [245, 80, 560, 5],
    slashDip: [15, 0, 25, .5],
  },
  sound: {
    master: [.77, 0, 1.4, .01], wind: [.7, 0, 1.5, .01], skis: [1, 0, 2, .01],
    thump: [.83, 0, 1.7, .01], pass: [.81, 0, 1.6, .01], score: [0, 0, 1, .01],
    spread: [1, 0, 1.3, .01], windRise: [2.14, 1, 3.6, .01], windReference: [28, 15, 45, .5],
  },
  weather: {
    overcast: [0, 0, 1, .01], snowfall: [0, 0, 1, .01], drift: [1.8, -9, 9, .1],
  },
  view: {
    hour: [16.45, 7, 17.8, .05], haze: [.93, .1, 3, .01], glitter: [.66, 0, 2, .01],
    detail: [1, .4, 1.5, .05], scale: [1, .35, 1.25, .05], autoScale: [1, 0, 1, 1],
    spray: [1, 0, 2, .01], powderWash: [1, 0, 2, .01], shadows: [1, 0, 1, 1],
  },
  ...surfaces,
} as const
export type Settings = { -readonly [K in keyof typeof ranges]: { -readonly [J in keyof typeof ranges[K]]: number } }
export function defaults(): Settings {
  return Object.fromEntries(Object.entries(ranges).map(([key, group]) => [key,
    Object.fromEntries(Object.entries(group).map(([name, range]) => [name, range[0]]))])) as Settings
}
export const HZ = 240, DT = 1 / HZ
