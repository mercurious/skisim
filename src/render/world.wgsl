struct Frame {
  eye: vec4f,      // aspect
  right: vec4f,    // tan(fov/2)
  up: vec4f,       // simulation time
  forward: vec4f,  // peripheral blur
  light: vec4f,    // warmth
  origin: vec4f,   // haze
  sx: vec4f,       // shadow half width
  sy: vec4f,       // enabled
  opts: vec4f,     // sparkle, detail, pixel x, pixel y
  feet: vec4f,     // contact
  weather: vec4f,
}
@group(0) @binding(0) var<uniform> g: Frame;
@group(1) @binding(0) var snowTex: texture_2d<f32>;
@group(1) @binding(1) var grainSampler: sampler;
@group(1) @binding(2) var shadowTex: texture_depth_2d;
@group(1) @binding(3) var compare: sampler_comparison;

struct Vertex {
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec3f,
  @location(3) kind: f32,
}
struct Fragment {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec3f,
  @location(3) @interpolate(flat) kind: f32,
}
struct Screen {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,
}
fn sunlight(p: vec3f) -> vec3f {
  let q = p - g.origin.xyz;
  return vec3f(dot(q,g.sx.xyz)/g.sx.w, dot(q,g.sy.xyz)/g.sx.w, 0.5 - dot(q,g.light.xyz)/320.);
}
@vertex fn shadow(a: Vertex) -> @builtin(position) vec4f { return vec4f(sunlight(a.position), 1.); }
@vertex fn project(a: Vertex) -> Fragment {
  let q = a.position - g.eye.xyz;
  let clip = vec4f(dot(q,g.right.xyz)/(g.eye.w*g.right.w),dot(q,g.up.xyz)/g.right.w,0.045,dot(q,g.forward.xyz));
  return Fragment(clip, a.position, a.normal, a.color, a.kind);
}
@vertex fn full(@builtin(vertex_index) i: u32) -> Screen {
  let c = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Screen(vec4f(c*2.-1., 0., 1.), c*vec2f(1.,-1.)+vec2f(0.,1.));
}
fn visibility(p: vec3f, n: vec3f) -> f32 {
  if (g.sy.w < 0.5) { return 1.; }
  let q = sunlight(p+n*.043);
  let edge = max(abs(q.x),abs(q.y));
  if (edge >= 1.) { return 1.; }
  let uv = q.xy*vec2f(.5,-.5)+.5;
  let z = q.z-.000093;
  let w = .54 / f32(textureDimensions(shadowTex).x);
  var light = textureSampleCompareLevel(shadowTex,compare,uv+vec2f(-w,w),z);
  light += textureSampleCompareLevel(shadowTex,compare,uv+vec2f(w,w),z);
  light += textureSampleCompareLevel(shadowTex,compare,uv+vec2f(-w,-w),z);
  light += textureSampleCompareLevel(shadowTex,compare,uv+vec2f(w,-w),z);
  return mix(light*.25,1.,smoothstep(.76,.99,edge));
}
fn field(uv: vec2f, lod: f32) -> vec4f { return textureSampleLevel(snowTex,grainSampler,uv,lod); }
fn horizon(ray: vec3f) -> vec3f {
  let facing = pow(max(0.,dot(ray,g.light.xyz)),5.);
  return mix(vec3f(.72,.815,.915), vec3f(1.,.864,.705), g.light.w * (.18+.82*facing));
}
@fragment fn sky(a: Screen) -> @location(0) vec4f {
  let xy = (a.uv*2.-1.)*vec2f(g.eye.w,-1.)*g.right.w;
  let d = normalize(g.forward.xyz+xy.x*g.right.xyz+xy.y*g.up.xyz);
  let mu = dot(d,g.light.xyz);
  let airMass = 1./(.087+max(d.y,0.));
  let rayleigh = vec3f(.048,.116,.242);
  let trans = exp(-rayleigh*airMass);
  let cosinePhase = .75*(1.+mu*mu);
  var color = (1.-trans)*vec3f(.68,.91,1.22)*cosinePhase + vec3f(.078,.235,.407);
  let mie = .058*pow(max(.018,1.73-1.706*mu),-1.26);
  let sun = mix(vec3f(1.,.99,.94),vec3f(1.,.78,.53),g.light.w);
  color = mix(horizon(d),color,smoothstep(-.035,.46,d.y));
  color += sun * (mie*.61+smoothstep(.99992,.999977,mu)*1.3);
  let p = d.xz / max(.055,d.y+.065);
  let cirrus = field(p*vec2f(.075,.31),1.).a * .65 + field(p*.29+.1,1.).a*.35;
  color = mix(color, vec3f(.986,.949,.925), smoothstep(.578,.831,cirrus)*.28*smoothstep(.06,.34,d.y));
  return vec4f(color,1.);
}
fn haze(c: vec3f, dir: vec3f, dist: f32) -> vec3f {
  let optical = dist * g.origin.w * (.000202 + .00012*exp(-max(dir.y,0.)*8.));
  let veil = 1.-exp(-optical);
  let tint = mix(vec3f(.44,.618,.838),horizon(dir),smoothstep(.04,1.95,optical));
  return mix(c,tint,veil);
}
@fragment fn scene(i: Fragment) -> @location(0) vec4f {
  let p = i.world;
  let delta = p-g.eye.xyz;
  let dist = max(.001,length(delta));
  let ray = delta/dist;
  let l = g.light.xyz;
  let kind = i32(i.kind);
  var n = normalize(i.normal);
  let lod = log2(max(.1,dist)*g.opts.w*g.right.w*1024.);
  let warm = g.light.w;
  var albedo = i.color;
  var occ = 1.;
  var spec = vec3f(0.);
  var sun = 1.;
  if (dist < 146.) { sun = visibility(p,n); }
  let ice = kind==1 || kind==13;
  if (kind == -5) {
    let detail = field(p.xz*.0013 + p.y*vec2f(.0002,.001),.8);
    let cracks = field(p.xy*vec2f(.0006,.002)+p.z*.00035,.4);
    let snow = smoothstep(.27,.67,i.color.x+.84*(detail.a-.5)+.51*(cracks.a-.5));
    albedo = mix(vec3f(.263,.291,.37)*(cracks.r*.29+.88),vec3f(.98,.986,1.),snow);
    sun = smoothstep(-.17,.29,dot(n,l)+.47*(detail.a-.5));
    occ = .73+.43*detail.a;
  } else if (kind >= 0) {
    let deposit = field(p.xz*.0093, max(0.,lod-6.)).a;
    let drift = vec2f(p.x*.106-p.z*.036,p.z*.187+p.x*.043);
    let ridges = field(drift*vec2f(.42,1.23)+deposit*.12,lod-3.4);
    let sh = ridges.a-.51;
    let micro = field(p.xz*.358,lod-1.5);
    let crystal = field(p.xz*1.75,lod+.76);
    let grain = (micro.rg-.5)*.38+(crystal.rg-.5)*.54;
    let wind = vec3f(grain.x+.31*sh,0.,grain.y+.53*sh);
    var textureScale = .22;
    if (kind==0) { textureScale = .14; }
    if (kind==2) { textureScale = .28; }
    n = normalize(n+wind*textureScale*g.opts.y);
    albedo = vec3f(.996,.995,1.) * (1.+.072*sh + (deposit-.5)*.054 + (micro.b-.5)*.076*g.opts.y);
    if (kind==0) {
      let line = p.x+.091*sin(p.z*.115)+.006*sin(p.z*.6);
      let rib = sin(line*77.6);
      let rake = (1.-smoothstep(5.,31.,dist))*(.56+micro.a*.74);
      n = normalize(n + vec3f(rake*.082*rib,0.,0.));
      albedo *= 1.+rake*.038*rib;
    }
    if (kind<7 && !ice) {
      // Older traces break at drifts, in pairs, without any screen-space motion.
      let arcs = p.x+4.3*sin(p.z*.102+1.67)+.85*sin(.117*p.z+.24*p.x);
      let pair = abs(abs(fract(arcs*.085)-.5)*11.76-.204);
      albedo *= 1.-(1.-smoothstep(.015,.061+dist*.001,pair))*.118*smoothstep(.295,.59,deposit)*(1.-smoothstep(21.,102.,dist));
    }
    if (kind==3 || kind==4) { albedo *= vec3f(.945,.974,.998) * (.97+.075*ridges.a); }
    if (kind==5 || kind==6) { albedo *= vec3f(.952,.938,.87) * (.95+.093*ridges.a); }
    if (ice) {
      albedo = mix(vec3f(.47,.682,.811),vec3f(.914,.966,.998),smoothstep(.32,.73,ridges.a));
      spec += vec3f(.43,.59,.72) * pow(1.-max(0.,dot(-ray,n)),3.);
    }
    if (kind>=7 && kind<13) {
      var base = vec3f(.329,.37,.143);
      if (kind==8) { base = vec3f(.46,.322,.229); }
      if (kind==9) { base = vec3f(.426,.408,.368); }
      if (kind==10) { base = vec3f(.263,.262,.286); }
      if (kind==11) { base = vec3f(.574,.308,.173); }
      if (kind==12) { base = vec3f(.39,.415,.492); }
      albedo = base*(.52+.56*deposit+.27*ridges.r+.2*micro.g);
    }
    let halfRay = normalize(l-ray);
    let sparkle = pow(max(0.,dot(halfRay,n)),iceScale(ice));
    let sparkleMask = smoothstep(.84,.986,crystal.b+.135*micro.r);
    let glint = sparkleMask * (.14 + .83*pow(1.-abs(dot(ray,n)),2.)) * (1.-smoothstep(13.,48.,dist));
    spec += sun*(vec3f(1.,.967,.883)*sparkle*select(.118,.63,ice)+vec3f(g.opts.x*glint));
    let under = p-g.feet.xyz;
    occ *= 1.-.255*exp(-dot(under,under)*2.48)*g.feet.w;
  } else if (kind == -3) {
    let reflectDir = reflect(ray,n);
    albedo = mix(vec3f(.85,.131,.034),vec3f(1.,.83,.213),smoothstep(-.4,.47,reflectDir.y));
    spec = vec3f(.52,.32,.25)*pow(1.-abs(dot(n,ray)),2.);
  } else if (kind == -2) {
    spec += vec3f(.39,.407,.44)*pow(max(0.,dot(reflect(ray,n),l)),23.)*sun;
  } else if (kind == -1) {
    let rim = pow(1.-abs(dot(n,ray)),3.);
    spec += vec3f(.119,.126,.155)*rim;
  }
  let nl = max(0.,dot(n,l));
  let blue = mix(vec3f(.195,.236,.304),vec3f(.519,.664,.847),n.y*.44+.56);
  let solar = mix(vec3f(.59,.54,.47),vec3f(.73,.498,.253),warm);
  let bounce = vec3f(.125,.136,.142)*max(0.,-.55*n.y+.43);
  let wrap = pow(nl,.74);
  let diffuse = blue + bounce + solar*(wrap*sun + .048*sun);
  var color = albedo*diffuse*occ + spec;
  if (kind == -6) { color = albedo*mix(vec3f(.54,.683,.818),vec3f(1.,.958,.91),sun); }
  let high = max(color.r,max(color.g,color.b));
  color /= 1.+max(0.,high-.927)*.49;
  return vec4f(haze(color,ray,dist),1.);
}
fn iceScale(ice: bool) -> f32 { return select(47.,131.,ice); }
@fragment fn particles(i: Fragment) -> @location(0) vec4f {
  let r2 = dot(i.normal.xy,i.normal.xy);
  let a = max(0.,1.-r2);
  let cloud = mix(a*a, smoothstep(0.,.15,a), select(0.,1.,i.kind == -8.));
  return vec4f(i.color,cloud*i.normal.z);
}
