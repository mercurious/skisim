struct Frame { eye:vec4f, right:vec4f, up:vec4f, forward:vec4f, light:vec4f, origin:vec4f, sx:vec4f, sy:vec4f, opts:vec4f }
@group(0) @binding(0) var<uniform> g: Frame;
@group(0) @binding(1) var image: texture_2d<f32>;
@group(0) @binding(2) var filterImage: sampler;
struct Screen { @builtin(position) clip: vec4f, @location(0) uv: vec2f }
@vertex fn full(@builtin(vertex_index) i: u32) -> Screen {
  let c = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Screen(vec4f(c*2.-1., 0., 1.), c*vec2f(1.,-1.)+vec2f(0.,1.));
}
fn at(uv: vec2f) -> vec3f { return textureSampleLevel(image,filterImage,uv,0.).rgb; }
@fragment fn grade(i: Screen) -> @location(0) vec4f {
  let p = i.uv;
  let d = p-.5;
  let scale = dot(d,d);
  let blur = g.forward.w * smoothstep(.042,.4,scale) * smoothstep(.11,.66,p.y);
  let drift = d*.032*blur;
  var color = at(p);
  if (blur > .013) { color = .4*color + .23*at(p-drift) + .21*at(p+drift) + .16*at(p-1.93*drift); }
  let vignette = 1.-.185*scale*scale;
  let grade = ((color-.41)*1.051+.414)*vignette;
  let grain = fract(52.982*fract(dot(i.clip.xy,vec2f(.0671,.00584))))-.5;
  return vec4f(grade + grain/255., 1.);
}
