import { makeSurface, Shader, type Surface } from './graphics'

export const SCREEN = `
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`

/** Noise that repeats, so the brush has no seam. */
const TILED = `
float chance(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x * 57.31);
}
float tiled(vec2 p, vec2 period) {
  vec2 cell = floor(p), part = fract(p);
  part = part * part * (3.0 - 2.0 * part);
  vec2 a = mod(cell, period), b = mod(cell + 1.0, period);
  return mix(
    mix(chance(a), chance(vec2(b.x, a.y)), part.x),
    mix(chance(vec2(a.x, b.y)), chance(b), part.x), part.y);
}
float cloud(vec2 p, vec2 period) {
  float sum = 0.0, weight = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += tiled(p, period) * weight;
    p *= 2.0; period *= 2.0; weight *= 0.5;
  }
  return sum / 0.97;
}`

/**
 * The studio's brush, worked out once at the start:
 * red is the bristles, green a wet wash, blue the paper, alpha fish scales.
 */
const BRUSH = `
in vec2 uv;
out vec4 color;
${TILED}
void main() {
  float clump = tiled(vec2(uv.x * 2.0, uv.y * 11.0), vec2(2.0, 11.0));
  float hair = tiled(vec2(uv.x * 3.0, uv.y * 58.0), vec2(3.0, 58.0));
  float fine = tiled(vec2(uv.x * 7.0, uv.y * 150.0), vec2(7.0, 150.0));
  float skip = tiled(vec2(uv.x * 40.0, uv.y * 180.0), vec2(40.0, 180.0));
  float bristle = clump * 0.34 + hair * 0.36 + fine * 0.2 + skip * 0.1;
  bristle = smoothstep(0.24, 0.76, bristle);

  vec2 bend = vec2(cloud(uv * 4.0, vec2(4.0)), cloud(uv * 4.0 + 7.0, vec2(4.0)));
  float wash = cloud(uv * 5.0 + bend * 1.6, vec2(5.0));
  wash = smoothstep(0.25, 0.75, wash * 0.86 + tiled(uv * 190.0, vec2(190.0)) * 0.14);

  float fibre = abs(tiled(vec2(uv.x * 46.0 + uv.y * 20.0, uv.y * 130.0), vec2(66.0, 130.0)) - 0.5);
  float tooth = cloud(uv * 120.0, vec2(120.0));
  float paper = clamp(tooth * 0.8 + (0.5 - fibre) * 0.35, 0.0, 1.0);
  paper = smoothstep(0.28, 0.78, paper);

  float scale = 0.0;
  vec2 place = uv * vec2(12.0, 12.0);
  for (int row = 0; row < 2; row++) {
    for (int step = -1; step <= 1; step++) {
      float column = floor(place.x) + float(step);
      vec2 middle = vec2(column + 0.5 * float(row), 0.0);
      float shift = mod(column + float(row) * 0.5, 1.0);
      vec2 near = vec2(place.x - column - 0.5 * float(row), fract(place.y + 0.5 * float(row)) - 0.5);
      float ring = length(near * vec2(0.92, 1.0) - vec2(0.1, 0.0));
      float arc = smoothstep(0.13, 0.0, abs(ring - 0.5)) * smoothstep(0.02, 0.2, near.x);
      scale = max(scale, arc + shift * 0.0);
    }
  }
  color = vec4(bristle, wash, paper, scale);
}`

const BRUSH_SIZE = 1024

/** The picture the brush will be painted into. Empty until `paintBrush`. */
export function brushSurface(gl: WebGL2RenderingContext): Surface {
  return makeSurface(gl, BRUSH_SIZE, BRUSH_SIZE, 'bytes', {
    levels: Math.log2(BRUSH_SIZE) + 1,
    repeat: true,
  })
}

export const brushShader = (gl: WebGL2RenderingContext) =>
  new Shader(gl, SCREEN, BRUSH)

export function paintBrush(
  gl: WebGL2RenderingContext,
  surface: Surface,
  shader: Shader
) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, surface.frame)
  gl.viewport(0, 0, BRUSH_SIZE, BRUSH_SIZE)
  gl.disable(gl.BLEND)
  shader.use({})
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  gl.deleteProgram(shader.program)
  gl.bindTexture(gl.TEXTURE_2D, surface.texture)
  gl.generateMipmap(gl.TEXTURE_2D)
}

/** All at once, for the bench. */
export function makeBrush(gl: WebGL2RenderingContext): Surface {
  const surface = brushSurface(gl)
  paintBrush(gl, surface, brushShader(gl))
  return surface
}
