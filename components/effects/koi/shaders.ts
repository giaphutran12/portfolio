/** Drawing the creatures. Every place is in page pixels, z toward the eye. */

/** Things nearer to the eye are larger. The eye looks at the screen's middle. */
const PLACE = `
uniform vec2 size;
uniform float top;
uniform vec2 eye;
out float pageY;
vec4 onCanvas(vec3 spot, float back) {
  float near = 1.0 / (1.0 - min(spot.z, 1050.0) / 1500.0);
  vec2 at = eye + (spot.xy - eye) * near;
  pageY = at.y;
  vec2 share = vec2(at.x, at.y - top) / size;
  return vec4(share.x * 2.0 - 1.0, 1.0 - share.y * 2.0, (back - spot.z) / 4096.0, 1.0);
}`

const ALONG = `
vec4 along(sampler2D sheet, int row, float share) {
  int last = textureSize(sheet, 0).x - 1;
  float place = clamp(share, 0.0, 1.0) * float(last);
  int i = min(int(place), last - 1);
  float t = place - float(i);
  vec4 b = texelFetch(sheet, ivec2(i, row), 0);
  vec4 c = texelFetch(sheet, ivec2(i + 1, row), 0);
  vec4 a = i > 0 ? texelFetch(sheet, ivec2(i - 1, row), 0) : 2.0 * b - c;
  vec4 d = i + 2 <= last ? texelFetch(sheet, ivec2(i + 2, row), 0) : 2.0 * c - b;
  return 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t
    + (3.0 * b - a - 3.0 * c + d) * t * t * t);
}
void axes(vec4 near, vec4 far, float roll, out vec3 ahead, out vec3 up, out vec3 side) {
  ahead = normalize(near.xyz - far.xyz);
  vec3 right = normalize(vec3(-ahead.y, ahead.x, 0.0));
  vec3 lift = cross(ahead, right);
  up = lift * cos(roll) + right * sin(roll);
  side = cross(ahead, up);
}`

/**
 * Bodies, legs and toes: a tube around a line of samples.
 * Two rows a tube: x y z roll, then width depth lean lost.
 */
export const TUBE_VERTEX = `
layout(location = 0) in vec2 grid;
layout(location = 1) in vec4 tube;
layout(location = 2) in vec4 more;
uniform sampler2D bones;
uniform float swell;
out vec3 normal;
out vec2 coat;
out float back;
out float lost;
out float over;
flat out vec4 kind;
flat out vec4 trait;
${PLACE}
${ALONG}
void main() {
  int row = int(tube.x);
  float share = grid.x;
  vec4 here = along(bones, row, share);
  vec4 near = along(bones, row, max(0.0, share - 0.012));
  vec4 far = along(bones, row, min(1.0, share + 0.012));
  vec4 girth = along(bones, row + 1, share);
  vec4 before = along(bones, row + 1, max(0.0, share - 0.012));
  vec4 after = along(bones, row + 1, min(1.0, share + 0.012));
  vec3 ahead, up, side;
  axes(near, far, here.w, ahead, up, side);
  float turn = grid.y * 6.2831853;
  float c = cos(turn), s = sin(turn);
  vec2 half_ = max(girth.xy, 0.2) + swell;
  vec3 spot = here.xyz + side * c * half_.x + up * s * half_.y;
  float taper = (before.x - after.x) / max(1.0, distance(near.xyz, far.xyz));
  normal = normalize(side * c * half_.y + up * s * half_.x - ahead * taper * half_.x);
  coat = vec2(share * more.x / more.y, grid.y);
  back = s;
  lost = girth.w;
  over = here.z;
  kind = tube;
  trait = more;
  gl_Position = onCanvas(spot, swell * 3.0);
}`

/** What ink does on a skin, shared by the body and the head. */
const SKIN = `
uniform sampler2D brush;
uniform int look;
uniform vec2 bands[4];
in float pageY;
const vec3 LAMP = vec3(-0.36, -0.68, 0.64);
/** 1 over a cream section, 0 over a black one. */
float paperAt(float y) {
  float paper = 0.0;
  for (int i = 0; i < 4; i++) {
    paper = max(paper, clamp(y - bands[i].x + 0.5, 0.0, 1.0) * clamp(bands[i].y - y + 0.5, 0.0, 1.0));
  }
  return paper;
}
/** White paint on black: bright where the lamp falls, a thin rim elsewhere. */
float lampLight(vec3 n, float dry, float wet) {
  float straight = dot(n, normalize(vec3(-0.30, -0.80, 0.50)));
  float lit = smoothstep(0.05, 0.95, straight + (dry - 0.5) * 0.95);
  float edge = pow(1.0 - abs(n.z), 2.2);
  float rim = edge * (0.30 + 0.70 * smoothstep(0.1, -0.7, n.y)) * smoothstep(0.2, 0.6, dry);
  return lit * lit * 0.92 + rim * 0.75 + 0.10 * wet * smoothstep(-0.6, 0.2, straight);
}
vec4 stroke(vec2 place) { return texture(brush, place); }
vec4 lay(float ink, float red, float over, float cover) {
  return vec4(smoothstep(0.10, 0.86, ink), clamp(red, 0.0, 1.0), over > 100.0 ? 1.0 : 0.0, 1.0) * cover;
}
/** Style b, light: only where the lamp grazes a ridge. */
float grazed(vec3 n, float dry) {
  float lit = smoothstep(0.78, 0.97, dot(n, normalize(vec3(-0.3, -0.92, 0.18))) + 0.12 * (dry - 0.5));
  float rim = pow(1.0 - abs(n.z), 3.0) * smoothstep(0.25, -0.6, n.y);
  return clamp(lit + rim * 0.9, 0.0, 1.0);
}
/** Style c: the same light and shade, cut into a block as lines. */
float engraved(float tone, float line) {
  float cut = abs(fract(line) - 0.5) * 2.0;
  float soft = fwidth(line) * 1.6 + 0.03;
  float plain = smoothstep(0.35, 1.2, fwidth(line));
  float lines = smoothstep(-soft, soft, tone * 1.16 - 0.08 - cut);
  return mix(lines, tone, plain);
}`

export const TUBE_FRAGMENT = `
in vec3 normal;
in vec2 coat;
in float back;
in float lost;
in float over;
flat in vec4 kind;
flat in vec4 trait;
uniform float swell;
out vec4 color;
${SKIN}
void main() {
  float seed = kind.z, dragon = kind.w;
  vec4 wide = stroke(coat * vec2(0.13, 1.0) + vec2(seed * 0.37, seed * 0.61));
  vec4 slow = stroke(coat * vec2(0.055, 0.5) + vec2(seed * 0.17, 0.3));
  float fade = 1.0 - smoothstep(-0.12, 0.16, lost - slow.g * 0.9 + (wide.r - 0.5) * 0.35);
  if (fade < 0.02) discard;
  if (swell > 0.0) { color = lay(0.0, 0.0, over, fade * 0.92); return; }
  vec3 n = normalize(normal);
  float facing = abs(n.z);
  float light = dot(n, normalize(LAMP));
  float dry = wide.r, wet = slow.g;
  float ink;

  if (kind.y < 0.5) {
    float flank = back + (dry - 0.5) * 0.62 + (wet - 0.5) * 0.5;
    float mass = smoothstep(-0.52, -0.06, flank);
    float shine = smoothstep(0.90, 1.0, light + (dry - 0.5) * 0.34) * smoothstep(0.35, 0.65, wet);
    vec4 plate = stroke(vec2(coat.x / 2.2, coat.y * 1.5));
    float shown = smoothstep(0.42, 0.62, stroke(coat * vec2(0.09, 0.5) + seed).g) * smoothstep(0.25, 0.7, facing);
    float carved = plate.a * shown * (0.55 + 0.45 * dry);
    float line = smoothstep(0.62, 0.30, facing) * smoothstep(0.25, 0.6, wet + 0.25);
    float bands = smoothstep(0.16, 0.04, abs(fract(coat.x * 3.1 + back * 0.5) - 0.5)) * smoothstep(-0.35, -0.7, back) * facing;
    float grown = mass * (1.0 - 0.85 * shine) * (1.0 - 0.9 * carved);
    grown = max(grown, max(line * 0.95, bands * 0.75));

    float patches = smoothstep(0.46, 0.54, stroke(vec2(coat.x * 0.13 + seed * 0.7, coat.y * 0.5 + seed * 0.3)).g + trait.w - 0.5);
    float net = stroke(vec2(coat.x / 1.5, coat.y * 2.0)).a * smoothstep(0.3, 0.75, facing);
    float ridge = smoothstep(0.93, 0.99, back) * smoothstep(0.35, 0.6, dry) * smoothstep(0.4, 1.2, coat.x);
    float fish = mix(0.14 + 0.32 * net * wet, 1.0 - 0.55 * net * smoothstep(0.35, 0.7, wet), patches);
    fish *= 1.0 - 0.8 * ridge;
    fish = max(fish, smoothstep(0.55, 0.2, facing) * 0.9);
    fish *= 1.0 - 0.5 * smoothstep(0.93, 1.0, light + (dry - 0.5) * 0.3);
    ink = mix(fish, grown, smoothstep(0.08, 0.5, dragon));
  } else {
    float share = coat.x * trait.y / trait.x;
    float claw = kind.y > 1.5 ? smoothstep(0.60, 0.64, share) : 0.0;
    float ring = kind.y > 1.5 ? smoothstep(0.05, 0.02, abs(share - 0.61)) : 0.0;
    float mass = smoothstep(-0.70, -0.2, dot(n, normalize(vec3(-0.25, -0.7, 0.35))) + (dry - 0.5) * 0.8);
    float shine = smoothstep(0.86, 1.0, light + (dry - 0.5) * 0.4);
    float plate = stroke(vec2(coat.x / 2.2, coat.y * 1.0)).a * smoothstep(0.45, 0.65, wet) * (1.0 - claw);
    ink = mass * (1.0 - 0.8 * shine) * (1.0 - 0.8 * plate);
    ink = max(ink, smoothstep(0.5, 0.2, facing) * 0.9);
    ink = mix(ink, 1.0 - 0.8 * smoothstep(0.75, 0.95, light), claw) * (1.0 - ring);
  }

  float paper = paperAt(pageY);
  if (paper < 0.5 && look != 1) {
    float lamp = lampLight(n, dry, wet);
    if (kind.y < 0.5) {
      vec4 plate = stroke(vec2(coat.x / 2.2, coat.y * 1.5));
      float shown = smoothstep(0.36, 0.6, stroke(coat * vec2(0.09, 0.5) + seed).g);
      float inner = stroke(vec2(coat.x / 2.2 + 0.018, coat.y * 1.5)).a;
      float spine = smoothstep(0.15, 0.95, back + (dry - 0.5) * 0.9) * 0.62;
      float grown = max(lamp, spine) * mix(1.0, 1.0 - 0.85 * plate.a, shown) + inner * shown * 0.30 * smoothstep(-0.3, 0.5, back) * facing;
      float bands = smoothstep(0.20, 0.05, abs(fract(coat.x * 3.1 + back * 0.5) - 0.5)) * smoothstep(-0.35, -0.7, back) * facing;
      grown = max(grown * smoothstep(-0.95, -0.1, back + (dry - 0.5) * 0.7), bands * 0.4 * dry);
      float dim = plate.a * smoothstep(0.30, 0.55, stroke(coat * vec2(0.07, 0.4) + seed + 0.5).g) * smoothstep(0.1, 0.45, facing);
      float bounce = pow(1.0 - facing, 2.4) * smoothstep(0.30, 0.62, dry + 0.12);
      grown = max(grown, max(dim * 0.40, bounce * 0.72));
      float patches = smoothstep(0.44, 0.52, stroke(vec2(coat.x * 0.13 + seed * 0.7, coat.y * 0.5 + seed * 0.3)).g + trait.w - 0.5);
      float net = stroke(vec2(coat.x / 1.5, coat.y * 2.0)).a;
      float round_ = smoothstep(-0.25, 0.85, dot(n, normalize(vec3(-0.25, -0.45, 0.85))) + (dry - 0.5) * 0.35);
      float fish = mix(0.16 + 0.34 * net * wet, 1.0 - 0.42 * net * smoothstep(0.35, 0.7, wet), patches) * mix(0.35, 1.0, round_);
      fish = max(fish, pow(1.0 - facing, 2.0) * 0.7);
      ink = mix(fish, grown, smoothstep(0.08, 0.5, dragon));
    } else {
      float share = coat.x * trait.y / trait.x;
      float claw = kind.y > 1.5 ? smoothstep(0.60, 0.64, share) : 0.0;
      float plate = stroke(vec2(coat.x / 2.2, coat.y)).a * smoothstep(0.45, 0.65, wet);
      ink = lamp * (1.0 - 0.8 * plate * (1.0 - claw)) * mix(0.9, 1.0, claw);
      ink = mix(ink, 0.45 + 0.55 * smoothstep(0.1, 0.7, dot(n, normalize(vec3(-0.3, -0.6, 0.6)))), claw);
      if (kind.y > 1.5) ink *= 1.0 - smoothstep(0.05, 0.02, abs(share - 0.61));
    }
  }

  float wave = coat.x * trait.y / trait.x - trait.z;
  float caught = exp(-wave * wave * 90.0) * step(-0.05, trait.z) * step(kind.y, 0.5);
  ink = mix(ink, paper < 0.5 ? 1.0 : 0.0, caught * 0.75 * smoothstep(0.35, 0.7, dry + 0.2 * back));

  if (look == 1) {
    float light1 = grazed(n, dry) * smoothstep(-0.2, 0.35, back);
    float spine = smoothstep(0.62, 0.92, back + (dry - 0.5) * 0.5);
    if (paper < 0.5) light1 = max(max(light1, spine * 0.95), 0.34 * smoothstep(0.38, 0.12, facing) * smoothstep(0.3, 0.6, dry));
    bool isNail = kind.y > 1.5 && coat.x * trait.y / trait.x > 0.62;
    if (isNail) light1 = max(light1, 0.55 * smoothstep(-0.2, 0.7, light));
    ink = paper > 0.5 ? 1.0 - light1 : 0.03 + 0.97 * light1;
  }
  if (look == 2) ink = max(engraved(ink * 0.80 + 0.10, coat.x * 11.0 + back * 1.3 * sign(n.z)), smoothstep(0.30, 0.16, facing) * 0.9);
  color = lay(ink, 0.0, over, fade);
}`

/** The sculpted head, between two of its baked stages. */
export const HEAD_VERTEX = `
layout(location = 0) in vec3 spotA;
layout(location = 1) in vec4 skinA;
layout(location = 2) in vec3 spotB;
layout(location = 3) in vec4 skinB;
layout(location = 4) in vec2 part;
layout(location = 5) in vec3 final;
uniform float stage;
uniform mat3 turn;
uniform vec3 at;
uniform float unit;
uniform vec3 jaw;
uniform float swell;
out vec3 normal;
out vec3 rest;
out float relief;
flat out float made;
${PLACE}
void main() {
  vec3 spot = mix(spotA, spotB, stage);
  vec3 n = normalize(mix(skinA.xyz, skinB.xyz, stage));
  if (part.y > 0.5) {
    float c = cos(-jaw.z), s = sin(-jaw.z);
    vec2 arm = spot.xy - jaw.xy;
    spot.xy = jaw.xy + vec2(arm.x * c - arm.y * s, arm.x * s + arm.y * c);
    n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c);
  }
  normal = turn * n;
  relief = mix(skinA.w, skinB.w, stage);
  rest = final;
  made = part.x;
  vec3 place = at + turn * spot * unit + normal * swell;
  gl_Position = onCanvas(place, swell * 3.0);
}`

export const HEAD_FRAGMENT = `
in vec3 normal;
in vec3 rest;
in float relief;
flat in float made;
uniform float dragon;
uniform float seed;
uniform float over;
uniform float fire;
uniform float swell;
uniform float mark;
out vec4 color;
${SKIN}
void main() {
  if (swell > 0.0) { color = lay(0.0, 0.0, over, 0.92); return; }
  vec3 n = normalize(normal);
  float facing = abs(n.z);
  float light = dot(n, normalize(LAMP));
  float around = atan(rest.y - 0.05, abs(rest.z) + 0.12);
  vec4 wide = stroke(vec2(rest.x * 0.22 + seed, around * 0.42 + rest.x * 0.05));
  vec4 slow = stroke(vec2(rest.x * 0.13, around * 0.2 + seed));
  float dry = wide.r, wet = slow.g;
  float ink, red = 0.0, cover = 1.0;

  if (made < 0.5) {
    float cut = smoothstep(0.27, 0.40, relief + 0.12 * (dry - 0.5));
    vec2 gaze = (rest.xy - vec2(0.79, 0.205)) * mat2(0.91, 0.41, -0.41, 0.91);
    float socket = smoothstep(1.0, 0.45, length(gaze / vec2(0.40, 0.22))) * dragon;
    float sunk = dot(n, normalize(vec3(0.1, 0.9, 0.28)));
    float wash = 1.0 - smoothstep(0.35, 0.95, sunk + 0.7 * (dry - 0.5));
    wash = max(wash, smoothstep(0.0, 0.6, socket));
    cut = max(cut, socket * smoothstep(0.55, 0.85, dry + 0.3));
    cut = max(cut, smoothstep(0.17, 0.08, relief));
    float shine = smoothstep(0.88, 1.0, light + (dry - 0.5) * 0.36) * smoothstep(0.3, 0.6, wet);
    float carved = cut * mix(0.12, 1.0, wash) * (1.0 - 0.8 * shine);
    float fish = mix(0.3, 1.0, smoothstep(0.32, 0.5, relief)) * (1.0 - 0.5 * shine);
    ink = mix(fish, carved, smoothstep(0.05, 0.45, dragon));
    ink = max(ink, smoothstep(0.42, 0.16, facing) * 0.92);
    float dab = length((rest.xz - vec2(mix(0.62, 0.42, mark), 0.0)) * vec2(0.9, 1.0));
    red = fire * 0.55 * smoothstep(1.0, 0.2, length(gaze / vec2(0.24, 0.12)));
    red = max(red, step(0.03, mark) * smoothstep(0.30 * mark, 0.22 * mark, dab + (dry - 0.5) * 0.12 * mark) * step(0.0, rest.y));
  } else if (made < 1.5) {
    float lit = dot(n, normalize(vec3(0.0, 0.95, 0.3)));
    float mass = 1.0 - smoothstep(0.25, 0.9, lit + 0.6 * (dry - 0.5));
    ink = max(mass * (1.0 - 0.8 * smoothstep(0.9, 1.0, light + (dry - 0.5) * 0.3)), smoothstep(0.5, 0.2, facing));
  } else if (made < 2.5) {
    ink = mix(1.0, 0.0, fire);
    red = fire;
  } else if (made < 3.5) {
    ink = smoothstep(0.55, 0.2, facing) * 0.9;
  } else if (made < 4.5) {
    ink = 0.25 + 0.7 * smoothstep(0.5, 0.2, facing);
  } else {
    ink = 1.0;
    cover = smoothstep(0.0, 0.05, 1.34 - rest.x + (wide.r - 0.5) * 0.16) * smoothstep(0.1, 0.4, dragon);
    if (cover < 0.05) discard;
  }

  float paper = paperAt(pageY);
  if (paper < 0.5 && look != 1) {
    float lamp = lampLight(n, dry, wet);
    if (made < 0.5) {
      float hollow = smoothstep(0.20, 0.44, relief + 0.10 * (dry - 0.5));
      float ridge = smoothstep(0.56, 0.80, relief) * smoothstep(-0.2, 0.6, dot(n, normalize(vec3(-0.3, -0.8, 0.4))));
      float grown = (lamp + ridge * 0.45) * hollow;
      vec2 gaze = (rest.xy - vec2(0.79, 0.205)) * mat2(0.91, 0.41, -0.41, 0.91);
      grown *= mix(1.0, 0.25, smoothstep(1.0, 0.5, length(gaze / vec2(0.30, 0.15))));
      float round_ = smoothstep(-0.25, 0.85, dot(n, normalize(vec3(-0.25, -0.45, 0.85))) + (dry - 0.5) * 0.35);
      float fish = mix(0.25, 1.0, smoothstep(0.30, 0.48, relief)) * mix(0.35, 1.0, round_);
      ink = mix(fish, grown, smoothstep(0.05, 0.45, dragon));
    } else if (made < 1.5) {
      float ring = 0.75 + 0.25 * sin(rest.x * 38.0 + rest.y * 21.0);
      ink = (0.30 + 0.80 * smoothstep(-0.15, 0.8, dot(n, normalize(vec3(-0.3, -0.75, 0.5))) + (dry - 0.5) * 0.7)) * mix(1.0, ring, 0.4);
    } else if (made < 2.5) {
      ink = mix(0.0, 1.0, 0.0);
    } else if (made < 3.5) {
      ink = 0.62 + 0.38 * smoothstep(-0.3, 0.6, dot(n, normalize(vec3(-0.35, -0.3, 0.85))));
    } else if (made < 4.5) {
      ink = 0.10 + 0.35 * smoothstep(0.4, 1.0, light);
    } else {
      ink = 0.0;
    }
  }

  if (look == 1) {
    float light1 = grazed(n, dry) * smoothstep(0.30, 0.42, relief + step(0.5, made));
    float crease = 1.0 - smoothstep(0.18, 0.3, relief);
    if (paper > 0.5) {
      ink = 1.0 - light1;
      if (made < 0.5) ink *= mix(1.0, 0.45, crease);
      if (made > 1.5 && made < 2.5) ink = 0.0;
      if (made > 2.5 && made < 3.5) ink = 0.08;
      if (made > 4.5) ink = 1.0;
    } else {
      float edge = 0.4 * smoothstep(0.42, 0.14, facing) * smoothstep(0.3, 0.6, dry);
      ink = 0.03 + 0.97 * max(light1, edge);
      if (made > 0.5 && made < 1.5) ink = max(ink, 0.75 * smoothstep(0.1, 0.8, light));
      if (made > 1.5 && made < 2.5) ink = 0.0;
      if (made > 2.5 && made < 3.5) ink = 0.45 + 0.5 * smoothstep(-0.2, 0.7, light);
      if (made > 3.5) ink = 0.02;
    }
  }
  if (look == 2 && (made < 1.5 || (made > 3.5 && made < 4.5))) {
    float flow = made > 0.5 ? rest.x * 12.0 + rest.y * 12.0 : around * 8.0 + rest.x * 9.0 + relief * 1.5;
    ink = max(engraved(ink * 0.72 + 0.15, flow), smoothstep(0.30, 0.16, facing) * 0.9);
  }
  color = lay(ink * (1.0 - red), red, over, cover);
}`

/** One painted hair, whisker or fin, drawn between two simulated strands. */
export const RIBBON_VERTEX = `
layout(location = 0) in vec2 grid;
layout(location = 1) in vec4 strands;
layout(location = 2) in vec4 more;
uniform sampler2D ropes;
out vec2 place;
out float over;
flat out vec4 kind;
flat out vec2 shape;
${PLACE}
${ALONG}
void main() {
  float share = grid.x * more.z;
  vec3 a = along(ropes, int(strands.x), share).xyz;
  vec3 b = along(ropes, int(strands.y), share).xyz;
  bool isFin = strands.w > 1.5 && strands.w < 2.5;
  vec3 spot;
  if (isFin) {
    spot = mix(a, b, grid.y * 0.5 + 0.5);
  } else {
    float e = 0.04;
    vec3 a0 = along(ropes, int(strands.x), max(0.0, share - e)).xyz;
    vec3 a1 = along(ropes, int(strands.x), min(1.0, share + e)).xyz;
    vec2 way = a1.xy - a0.xy;
    vec2 out_ = normalize(vec2(-way.y, way.x) + 1e-4);
    float t = grid.x;
    float full = strands.w > 0.5
      ? pow(1.0 - t, 0.72) * (0.78 + 0.34 * sin(t * 5.2 + 0.6))
      : smoothstep(0.0, 0.22, t + 0.10) * pow(1.0 - t, 0.75) * 1.25;
    spot = mix(a, b, strands.z * (1.0 - 0.82 * smoothstep(0.0, 0.75, share)));
    float wild = sin(t * 3.4 + more.y * 40.0) * 0.8 * t * (strands.w > 0.5 ? 0.0 : 1.0);
    spot.xy += out_ * (grid.y * full + wild) * more.x;
  }
  place = vec2(grid.x, grid.y);
  kind = strands;
  shape = more.yw;
  over = spot.z;
  gl_Position = onCanvas(spot, 0.0);
}`

export const RIBBON_FRAGMENT = `
in vec2 place;
in float over;
flat in vec4 kind;
flat in vec2 shape;
out vec4 color;
${SKIN}
void main() {
  float t = place.x, side = place.y, seed = shape.x;
  float ink, cover;
  if (kind.w > 1.5 && kind.w < 2.5) {
    float ray = shape.y + side * 0.5;
    vec4 web = stroke(vec2(t * 0.35 + seed, ray * 0.055 + seed));
    vec4 thin = stroke(vec2(t * 0.5, ray * 0.16 + seed * 0.3));
    float worn = smoothstep(-0.1, 0.22, 1.02 - t + (web.r - 0.62) * 0.9 - t * t * 0.35);
    float body = mix(0.92, 0.30, smoothstep(0.0, 0.55, t));
    float rib = smoothstep(0.35, 0.75, thin.r) * mix(0.9, 0.7, t);
    ink = max(body, rib);
    cover = worn * mix(1.0, 0.42 + 0.58 * smoothstep(0.38, 0.62, web.r), smoothstep(0.1, 0.7, t));
    if (paperAt(pageY) < 0.5) {
      ink = mix(0.55, 0.18, t) + 0.55 * rib * mix(1.0, 0.75, t);
      cover = worn * mix(1.0, 0.35 + 0.65 * smoothstep(0.38, 0.62, web.r), smoothstep(0.1, 0.7, t));
    }
    if (look == 1) {
      bool onPaper = paperAt(pageY) > 0.5;
      ink = onPaper ? 1.0 : 0.06 + 0.7 * smoothstep(0.62, 0.85, thin.r);
      cover = worn * mix(1.0, 0.6, t);
    }
    if (look == 2) { ink = engraved(ink, ray * 5.0); cover = worn; }
  } else {
    vec4 hair = stroke(vec2(t * 0.30 + seed * 3.1, side * 0.045 + seed));
    float rim = 1.0 - smoothstep(0.62, 1.0, abs(side) + (hair.r - 0.5) * 0.35);
    float load = kind.w > 0.5 ? 1.2 : 1.12 - 0.85 * t * t;
    float dry = smoothstep(0.0, 0.24, load - (1.0 - hair.r) * 0.9);
    cover = rim * dry;
    ink = kind.w > 0.5 ? 1.0 : 1.0 - smoothstep(0.30, 0.55, side + (hair.r - 0.5) * 0.4) * (1.0 - t) * step(0.42, fract(seed * 7.0));
    if (look == 2) cover = smoothstep(1.0, 0.86, abs(side)) * step(0.35, dry);
    if (look == 1) {
      float caught = step(0.80, fract(seed * 13.7)) * smoothstep(0.3, -0.5, side);
      ink = paperAt(pageY) > 0.5 ? max(ink, 0.92) : max(0.03, max(caught, kind.w > 0.5 ? 0.9 : 0.0));
    } else if (paperAt(pageY) < 0.5) {
      float gleam = kind.w > 0.5 ? 0.95 : mix(0.12, 1.0, smoothstep(0.30, 0.95, fract(seed * 13.7)));
      float shaded = smoothstep(0.75, -0.35, side + (hair.r - 0.5) * 0.5);
      ink = gleam * mix(0.25, 1.0, shaded) * mix(0.55, 1.0, hair.r);
    }
  }
  if (cover < 0.04) discard;
  color = lay(ink, 0.0, over, cover);
}`

/** Short strokes that grow straight out of the skin of a tube. */
export const FUR_VERTEX = `
layout(location = 0) in vec2 grid;
layout(location = 1) in vec4 root;
layout(location = 2) in vec4 more;
uniform sampler2D bones;
out vec2 place;
out float over;
flat out vec4 kind;
flat out vec2 shape;
${PLACE}
${ALONG}
void main() {
  int row = int(root.x);
  vec4 here = along(bones, row, root.y);
  vec4 near = along(bones, row, max(0.0, root.y - 0.012));
  vec4 far = along(bones, row, min(1.0, root.y + 0.012));
  vec4 girth = along(bones, row + 1, root.y);
  vec3 ahead, up, side;
  axes(near, far, here.w, ahead, up, side);
  float c = cos(root.z), s = sin(root.z);
  vec3 skin = here.xyz + (side * c * girth.x + up * s * girth.y) * 0.86;
  vec3 out3 = normalize(side * c + up * s);
  float t = grid.x;
  float sweep = more.y;
  vec3 way = normalize(out3 * (1.0 - sweep) - ahead * sweep);
  vec3 late = normalize(-ahead + out3 * 0.12);
  vec3 spot = skin + (way * t + late * t * t * 0.55) * root.w;
  vec3 right = normalize(vec3(-ahead.y, ahead.x, 0.0));
  spot += right * girth.z * t * t * root.w;
  vec2 flow = normalize((way + late * 1.1 * t).xy + 1e-4);
  float full = smoothstep(-0.12, 0.25, t) * pow(1.0 - t, 0.7) * 1.2;
  spot.xy += vec2(-flow.y, flow.x) * grid.y * full * more.x;
  place = grid;
  kind = vec4(0.0, 0.0, 0.0, 0.0);
  shape = vec2(more.z, 0.0);
  over = here.z;
  float gone = step(0.62, girth.w);
  gl_Position = gone > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : onCanvas(spot, 0.0);
}`

/** Short strokes on the head, rooted on its skin at every stage. */
export const TUFT_VERTEX = `
layout(location = 0) in vec2 grid;
layout(location = 1) in vec3 rootA;
layout(location = 2) in vec3 rootB;
layout(location = 3) in vec3 grows;
layout(location = 4) in vec4 more;
uniform float stage;
uniform mat3 turn;
uniform vec3 at;
uniform float unit;
uniform vec3 jaw;
uniform vec3 late;
uniform float amount;
out vec2 place;
out float over;
flat out vec4 kind;
flat out vec2 shape;
uniform float above;
${PLACE}
void main() {
  float t = grid.x;
  vec3 root = mix(rootA, rootB, stage);
  vec3 way = grows;
  float size_ = more.x * amount;
  vec3 spot = root + way * t * size_ + vec3(-0.5, 0.02, 0.0) * t * t * size_;
  if (more.w > 0.5) {
    float c = cos(-jaw.z), s = sin(-jaw.z);
    vec2 arm = spot.xy - jaw.xy;
    spot.xy = jaw.xy + vec2(arm.x * c - arm.y * s, arm.x * s + arm.y * c);
  }
  vec3 page = at + turn * spot * unit + late * t * t * size_ * unit;
  vec2 flow = normalize((turn * (way + vec3(-1.0, 0.04, 0.0) * t)).xy + 1e-4);
  float full = smoothstep(-0.10, 0.3, t) * pow(1.0 - t, 0.7) * 1.2;
  page.xy += vec2(-flow.y, flow.x) * grid.y * full * more.y * unit * smoothstep(0.0, 0.3, amount);
  place = grid;
  kind = vec4(0.0);
  shape = vec2(more.z, 0.0);
  over = above;
  gl_Position = onCanvas(page, 0.0);
}`
