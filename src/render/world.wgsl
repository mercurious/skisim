struct Frame {
  eye: vec4f,      // aspect
  right: vec4f,    // tan(fov/2)
  up: vec4f,       // seconds
  forward: vec4f,  // peripheral blur
  light: vec4f,    // warmth
  origin: vec4f,   // haze
  sx: vec4f,       // shadow half width
  sy: vec4f,       // shadows enabled
  opts: vec4f,     // sparkle, detail, pixel x, pixel y
  feet: vec4f,     // contact
  weather: vec4f,  // overcast, snowfall, drift, snow texture span
}
@group(0) @binding(0) var<uniform> g: Frame;
@group(0) @binding(1) var bedTex: texture_2d<f32>;
@group(0) @binding(2) var bedSampler: sampler;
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
struct Screen { @builtin(position) clip: vec4f, @location(0) uv: vec2f }
fn sunlight(p: vec3f) -> vec3f {
  let q = p - g.origin.xyz;
  return vec3f(dot(q,g.sx.xyz)/g.sx.w, dot(q,g.sy.xyz)/g.sx.w, .5-dot(q,g.light.xyz)/320.);
}
fn imprint(p: vec2f) -> vec2f {
  return textureSampleLevel(bedTex,bedSampler,p/g.weather.w,0.).rg;
}
fn surface(a: Vertex) -> vec3f {
  var p = a.position;
  let delta = abs(p.xz-g.feet.xz);
  let dist = max(delta.x,delta.y);
  if (a.kind>=0.) {
    let morph = smoothstep(1.68,2.25,dist/a.color.y);
    p.y += a.color.x*morph;
  }
  if ((a.kind>=0. || a.kind == -6.) && dist<55.) {
    p.y -= imprint(p.xz).r*(1.-smoothstep(43.,55.,dist));
  }
  return p;
}
fn viewPoint(p: vec3f) -> vec4f {
  let q = p - g.eye.xyz;
  return vec4f(dot(q,g.right.xyz)/(g.eye.w*g.right.w),dot(q,g.up.xyz)/g.right.w,.045,dot(q,g.forward.xyz));
}
@vertex fn shadow(a: Vertex) -> @builtin(position) vec4f { return vec4f(sunlight(surface(a)),1.); }
@vertex fn project(a: Vertex) -> Fragment {
  let p = surface(a);
  return Fragment(viewPoint(p),p,a.normal,a.color,a.kind);
}
fn orient(p:vec3f, cs:vec2f) -> vec3f {
  return vec3f(p.x*cs.x+p.z*cs.y,p.y,p.z*cs.x-p.x*cs.y);
}
@vertex fn shadowForest(a:Vertex, @location(4) loc:vec4f, @location(5) info:vec4f) -> @builtin(position) vec4f {
  return vec4f(sunlight(loc.xyz+orient(a.position,info.xy)*loc.w),1.);
}
@vertex fn forest(a:Vertex, @location(4) loc:vec4f, @location(5) info:vec4f) -> Fragment {
  var p = loc.xyz+orient(a.position,info.xy)*loc.w;
  p.y -= info.w*smoothstep(485.,612.,distance(loc.xz,g.feet.xz));
  return Fragment(viewPoint(p),p,orient(a.normal,info.xy),a.color*info.z,a.kind);
}
@vertex fn full(@builtin(vertex_index) i: u32) -> Screen {
  let c = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Screen(vec4f(c*2.-1.,0.,1.),c*vec2f(1.,-1.)+vec2f(0.,1.));
}
fn visibility(p: vec3f, n: vec3f) -> f32 {
  if (g.sy.w < .5) { return 1.; }
  let q = sunlight(p+n*.038);
  let edge = max(abs(q.x),abs(q.y));
  if (edge >= 1.) { return 1.; }
  let uv = q.xy*vec2f(.5,-.5)+.5;
  let z = q.z-.000073;
  let w = .56 / f32(textureDimensions(shadowTex).x);
  var light = textureSampleCompareLevel(shadowTex,compare,uv+vec2f(-w,w),z);
  light += textureSampleCompareLevel(shadowTex,compare,uv+vec2f(w,w),z);
  light += textureSampleCompareLevel(shadowTex,compare,uv+vec2f(-w,-w),z);
  light += textureSampleCompareLevel(shadowTex,compare,uv+vec2f(w,-w),z);
  return mix(light*.25,1.,smoothstep(.76,.99,edge));
}
fn field(uv:vec2f,lod:f32) -> vec4f { return textureSampleLevel(snowTex,grainSampler,uv,lod); }
fn horizon(ray:vec3f) -> vec3f {
  let facing = pow(max(0.,dot(ray,g.light.xyz)),6.);
  return mix(vec3f(.684,.794,.887),vec3f(1.,.842,.681),g.light.w*(.09+.9*facing));
}
@fragment fn sky(a: Screen) -> @location(0) vec4f {
  let xy = (a.uv*2.-1.)*vec2f(g.eye.w,-1.)*g.right.w;
  let d = normalize(g.forward.xyz+xy.x*g.right.xyz+xy.y*g.up.xyz);
  let mu = dot(d,g.light.xyz);
  let airMass = 1./(.065+max(d.y,0.));
  let rayleigh = vec3f(.046,.107,.237);
  let trans = exp(-rayleigh*airMass);
  let cosinePhase = .75*(1.+mu*mu);
  let haze = horizon(d);
  var color = (1.-trans)*vec3f(.82,.934,1.04)*cosinePhase+vec3f(.073,.214,.375);
  let mie = .025*pow(max(.001,1.74-1.72*mu),-1.15);
  let sun = mix(vec3f(1.,.982,.932),vec3f(1.,.709,.418),g.light.w);
  color = mix(haze,color,smoothstep(-.04,.38,d.y));
  color += sun*(mie*.54+smoothstep(.99991,.999978,mu)*1.63);
  let p = d.xz/max(.042,d.y+.059);
  let cirrus = field(p*vec2f(.077,.253)+g.up.w*.00046,.45).a*.69+field(p*.247+.13,1.).a*.31;
  color = mix(color,vec3f(1.,.927,.855),smoothstep(.542,.84,cirrus)*.42*smoothstep(.04,.22,d.y));
  color = mix(color,vec3f(.665,.739,.816)*(.81+.382*cirrus),g.weather.x);
  return vec4f(color,1.);
}
fn haze(c:vec3f,dir:vec3f,dist:f32) -> vec3f {
  let optical = dist*g.origin.w*(.000092+.000068*exp(-max(dir.y,0.)*8.)+.0032*g.weather.y);
  let veil = 1.-exp(-optical);
  let tint = mix(vec3f(.39,.552,.747),horizon(dir),smoothstep(.04,1.59,optical));
  let glare = pow(max(0.,dot(dir,g.light.xyz)),19.)*.101*(1.-g.weather.x);
  return mix(c,tint,veil)+glare*vec3f(1.,.743,.497)*smoothstep(0.,130.,dist);
}
// A fracture field draped over the flanks, continuous through steep walls.
fn granite(p:vec3f, n:vec3f, lod:f32) -> vec4f {
  let st = vec2f(.68*p.x-.74*p.z,p.y+.19*p.x+.077*p.z);
  let rock = field(st * vec2f(.0018,.0042),max(0.,lod-8.));
  let detail = field(st * vec2f(.011,.075)+rock.a*.064,lod-5.);
  let seam = smoothstep(.31,.55,detail.a+.119*rock.a);
  let base = mix(vec3f(.234,.228,.252),vec3f(.468,.409,.382),rock.a);
  let albedo = base*(.66+.39*seam+.34*detail.b);
  let snow = smoothstep(.565,.832,n.y+.45*(rock.a-.5)+.22*(detail.a-.5));
  return vec4f(albedo,snow);
}
fn iceCrack(p:vec2f) -> f32 {
  let cell = floor(p);
  let local = p-cell;
  var first = 8.;
  var second = 8.;
  for (var x=-1; x<=1; x++) {
    for (var z=-1; z<=1; z++) {
      let id = vec2f(f32(x), f32(z));
      let seed = field((cell+id)/512.,0.).rg;
      let delta = local-id-seed;
      let d = dot(delta,delta);
      second = min(second,max(first,d));
      first = min(first,d);
    }
  }
  return 1.-smoothstep(.0018,.009,second-first);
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
  let rock = saturate(-i.color.z);
  if (kind == -5) {
    let detail = field(p.xz*.0013+p.y*vec2f(.0002,.001),.8);
    let cracks = field(p.xy*vec2f(.0006,.002)+p.z*.00035,.4);
    let snow = smoothstep(.267,.657,i.color.x+.72*(detail.a-.5)+.53*(cracks.a-.5));
    albedo = mix(vec3f(.281,.302,.367)*(cracks.r*.26+.88),vec3f(.967,.98,1.),snow);
    sun = smoothstep(-.21,.34,dot(n,l)+.67*(detail.a-.5));
    occ = .64+.56*detail.a;
  } else if (kind >= 0) {
    let deposit = field(p.xz*.0137,max(0.,lod-6.)).a;
    let drift = vec2f(p.x*.106-p.z*.036,p.z*.187+p.x*.043);
    let ridges = field(drift*vec2f(.38,1.23)+deposit*.17,lod-3.4);
    let sh = ridges.a-.53;
    let micro = field(p.xz*.358,lod-1.5);
    let crystal = field(p.xz*1.57,lod+.69);
    let grain = (micro.rg-.5)*.33+(crystal.rg-.5)*.63;
    let trough = sin(p.z*5.7+p.x*2.7+sh*9.+deposit*4.);
    let flute = (trough*.19+sh)*smoothstep(.32,.81,deposit);
    // Thin wind-scoured lips and clumps between the metre-scale swales
    // and individual crystals. Fixed in world space, even when banking.
    let scallop = field(drift*vec2f(1.48,3.93)+.14*ridges.a,lod-1.7).a;
    let cut = smoothstep(.365,.56,scallop)-smoothstep(.56,.676,scallop);
    let relief = (cut-.4)*(1.-smoothstep(9.,42.,dist))*select(.63,1.,kind!=0);
    let wind = vec3f(grain.x+.31*sh+.39*flute+.22*relief,0.,grain.y+.64*sh+.85*flute+.38*relief);
    var textureScale = .255;
    if (kind == 0) { textureScale = .14; }
    if (kind == 2) { textureScale = .265; }
    n = normalize(n+wind*textureScale*g.opts.y);
    let brushed = .171*sh+(deposit-.5)*.132+(micro.b-.5)*.153+.083*flute+.064*relief;
    albedo = vec3f(.993,.992,1.)*(1.+brushed*g.opts.y);
    if (kind == 0) {
      let line = p.x+.091*sin(p.z*.115)+.006*sin(p.z*.6);
      let rib = sin(line*77.6);
      let rake = (1.-smoothstep(5.,27.,dist))*(.58+micro.a*.79);
      n = normalize(n+vec3f(rake*.11*rib,0.,0.));
      albedo *= 1.+rake*.046*rib;
    }
    if (kind<7 && kind!=1) {
      let arcs = p.x+4.3*sin(p.z*.102+1.67)+.85*sin(.117*p.z+.24*p.x);
      let pair = abs(abs(fract(arcs*.085)-.5)*11.76-.204);
      albedo *= 1.-(1.-smoothstep(.012,.051+dist*.001,pair))*.146*smoothstep(.311,.64,deposit)*(1.-smoothstep(21.,96.,dist));
    }
    if (kind == 3 || kind == 4) { albedo *= vec3f(.955,.979,1.)*(.95+.094*ridges.a); }
    if (kind == 5 || kind == 6) { albedo *= vec3f(.969,.945,.896)*(.93+.101*ridges.a); }
    let ice = smoothstep(.08,.96,i.color.z+.42*sh);
    if (ice > .001) {
      let glaze = mix(vec3f(.524,.696,.813),vec3f(.876,.925,.964),smoothstep(.25,.736,ridges.a));
      albedo = mix(albedo,glaze,ice);
      spec += vec3f(.174,.246,.305)*pow(1.-max(0.,dot(-ray,n)),3.)*ice;
    }
    if (kind>=7 && kind<13 && kind!=10) {
      var base = vec3f(.329,.37,.143);
      if (kind==8) { base = vec3f(.46,.322,.229); }
      if (kind==9) { base = vec3f(.426,.408,.368); }
      if (kind==11) { base = vec3f(.574,.308,.173); }
      if (kind==12) { base = vec3f(.39,.415,.492); }
      albedo = base*(.52+.56*deposit+.27*ridges.r+.2*micro.g);
    }
    if (kind==13) {
      let fresnel = pow(1.-saturate(dot(n,-ray)),3.);
      let sheets = field(p.xz*.027+sh*.022,lod-5.);
      let glaze = vec3f(.284,.498,.61)+sheets.a*vec3f(.29,.284,.262);
      albedo = mix(glaze,vec3f(.808,.89,.944),smoothstep(.53,.813,deposit))*(.913+.16*micro.a);
      if (dist<63.) {
        let crack = iceCrack(p.xz*.17+sh*.073);
        albedo += crack*vec3f(.19,.259,.25)*(1.-smoothstep(26.,60.,dist));
      }
      spec += fresnel*vec3f(.112,.134,.164);
    }
    if (kind == 14) {
      albedo = vec3f(.24,.24,.272)*(.58+.59*deposit+.34*micro.b);
    }
    if (rock>.001) {
      let stone = granite(p,normalize(i.normal),lod);
      let shell = smoothstep(.06,.76,rock+.36*sh);
      albedo = mix(albedo,stone.rgb,shell*(1.-stone.a));
      occ *= 1.-.19*shell*smoothstep(.3,.76,1.-deposit);
    }
    let under = p-g.feet.xyz;
    let range = max(abs(under.x),abs(under.z));
    if (range < 55.) {
      let groove = imprint(p.xz);
      let fade = 1.-smoothstep(43.,55.,range);
      if (groove.r > .001) {
        let a = vec2f(.075,0.);
        let gx = imprint(p.xz+a).r-imprint(p.xz-a).r;
        let gz = imprint(p.xz+a.yx).r-imprint(p.xz-a.yx).r;
        n = normalize(n+vec3f(gx,0.,gz)*5.6*fade);
      }
      occ *= 1.-min(.31,.76*groove.g+.42*groove.r)*fade;
      occ *= 1.-.216*exp(-dot(under,under)*2.74)*g.feet.w;
    }
    let sparkle = pow(max(0.,dot(normalize(l-ray),n)),mix(67.,171.,ice));
    let sparkleMask = smoothstep(.802,.956,max(crystal.b,micro.g)+.103*micro.r);
    let glint = sparkleMask*(.185+.78*pow(1.-abs(dot(ray,n)),2.))*(1.-smoothstep(11.,43.,dist));
    spec += sun*(vec3f(1.,.954,.844)*sparkle*mix(.078,.497,ice)+vec3f(g.opts.x*glint))*(1.-rock);
  } else if (kind == -9) {
    let axis = abs(n.x) > .68;
    let u = select(p.x,p.z,axis);
    let v = select(p.y, p.z, n.y>.8);
    let plank = fract(v*4.78);
    let fibers = field(vec2f(u*.028,v*.45),lod-2.);
    let joint = smoothstep(.0,.079,plank)*(1.-smoothstep(.95,1.,plank));
    albedo *= (.65+.43*fibers.a+.14*fibers.r)*(.84+.16*joint);
  } else if (kind == -10) {
    let dust = field(p.xz*.157+p.y*.03,lod-2.8);
    n = normalize(n+vec3f(dust.r-.5,0.,dust.g-.5)*.134);
    albedo *= .956+.079*dust.a;
  } else if (kind == -11) {
    spec += albedo*.67;
  } else if (kind == -12) {
    albedo *= .77+.43*field(p.xz*.52,lod-1.).r;
  } else if (kind == -3) {
    let reflectDir = reflect(ray,n);
    albedo = mix(vec3f(.714,.085,.034),vec3f(1.,.838,.183),smoothstep(-.39,.48,reflectDir.y));
    spec = vec3f(.52,.32,.25)*pow(1.-abs(dot(n,ray)),2.);
  } else if (kind == -2) {
    spec += vec3f(.39,.407,.44)*pow(max(0.,dot(reflect(ray,n),l)),23.)*sun;
  } else if (kind == -1) {
    let rim = pow(1.-abs(dot(n,ray)),3.);
    spec += vec3f(.115,.124,.153)*rim;
  } else if (kind == -4) {
    // Dither only intervening branches, keeping the rest of a passing tree
    // and its shadow intact. No scene object vanishes at the camera boundary.
    if (dist < 8.) {
      let boom = g.feet.xyz + vec3f(0.,.9,0.) - g.eye.xyz;
      let t = clamp(dot(delta,boom)/max(.01,dot(boom,boom)),0.,1.);
      let radius = length(delta-t*boom);
      let alpha = smoothstep(.46,1.22,radius);
      if (fract(52.982*fract(dot(i.clip.xy,vec2f(.0671,.00584)))) > alpha) { discard; }
    }
    let frost = field(p.xz*.137+p.y*.061,lod-2.46);
    albedo *= .854+.18*frost.a+.108*frost.b;
  }
  let nl = max(0.,dot(n,l));
  let blue = mix(vec3f(.183,.223,.302),vec3f(.496,.629,.819),n.y*.44+.56);
  let solar = mix(vec3f(.594,.51,.408),vec3f(.843,.551,.252),warm);
  let bounce = vec3f(.162,.149,.156)*max(0.,-.55*n.y+.5);
  let wrap = pow(nl,.716);
  let halo = (1.-abs(sun*2.-1.))*.069;
  let direct = solar*((wrap+.045)*sun+halo);
  let diffuse = mix(blue+bounce+direct,blue*1.19+bounce,g.weather.x);
  var color = albedo*diffuse*occ+spec*(1.-.75*g.weather.x);
  if (kind == -6) { color = albedo*mix(vec3f(.544,.678,.812),vec3f(.882,.906,.941),sun); }
  let hi = max(color.r,max(color.g,color.b));
  // Reserve headroom for the solar lobe without bleaching the fall line.
  color /= 1.+max(0.,hi-.818)*.653;
  return vec4f(haze(color,ray,dist),1.);
}
fn randomParticle(i:u32) -> vec3f {
  var a = vec3u(i, i*92381u+17u, i*4409u+43u);
  a = ((a >> vec3u(16u)) ^ a)*0x7feb352du;
  a = ((a >> vec3u(15u)) ^ a)*0x846ca68bu;
  return vec3f((a >> vec3u(16u)) ^ a)*2.3283064e-10;
}
@vertex fn flurry(@builtin(vertex_index) index:u32, @builtin(instance_index) particle:u32) -> Fragment {
  let pos = randomParticle(particle+733u);
  let q = randomParticle(particle+29u);
  let wind = vec3f(g.weather.z*(.64+.45*q.x), -(.78+1.4*q.y), .23+q.x*.46);
  let extent = 24.;
  let local = (fract(pos + (wind*g.up.w-g.eye.xyz)/extent + .5)-.5)*extent;
  let dist = length(local);
  let center = g.eye.xyz+local;
  let size = (.006+.017*q.z)*(.49+g.weather.y);
  let id = array<u32,6>(0,1,3,3,2,0)[index];
  let quad = vec2f(f32(id & 1u),f32(id >> 1u))*2.-1.;
  let p = center + size*(g.right.xyz*quad.x+g.up.xyz*quad.y*1.18);
  let fade = (1.-smoothstep(7.,11.9,dist))*smoothstep(.16,.84,dist);
  let opacity = fade*(.47+.43*max(q.x,g.weather.y));
  return Fragment(viewPoint(p),p,vec3f(quad,opacity),vec3f(1.054,1.075,1.15),-7.);
}
@fragment fn particles(i: Fragment) -> @location(0) vec4f {
  let r2 = dot(i.normal.xy,i.normal.xy);
  let a = max(0.,1.-r2);
  let cloud = mix(a*a,smoothstep(0.,.15,a),select(0.,1.,i.kind == -8.));
  let glow = pow(saturate(dot(normalize(i.world-g.eye.xyz),g.light.xyz)),5.);
  let tint = mix(vec3f(.889,.931,.994),vec3f(1.,.923,.783),glow);
  return vec4f(i.color*tint,cloud*i.normal.z);
}
