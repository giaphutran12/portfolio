import type { Tile } from './mesh'
import { Mesh, stride } from './mesh'
import { pitch } from './scales'

const vertex = `#version 300 es
in vec2 position;
in vec2 texel;
in vec3 tone;
uniform vec4 view;
out vec2 uv;
out vec3 ink;
void main(){
 gl_Position=vec4((position-view.xy)*view.zw,0.,1.);
 uv=texel;
 ink=tone;
}`
const fragment = `#version 300 es
precision highp float;
in vec2 uv;
in vec3 ink;
uniform sampler2D atlas;
uniform vec2 sheet;
uniform vec2 bed;
uniform vec2 shell;
uniform vec2 bands;

uniform float growth;
uniform float airborne;
out vec4 color;
void main(){
 vec4 c;
 float alpha=ink.y;
 if(uv.x<0.){
   vec2 root=vec2(-uv.x,1.);
   vec2 a=(bed+(root+vec2(0.,mod(uv.y,10.)))*${pitch}.)/sheet;
   alpha=1.;
   vec2 d=vec2(-uv.x,uv.y)*${pitch}./sheet;
   vec2 dx=dFdx(d),dy=dFdy(d);
   float row=clamp(uv.y/32.,0.,1.);
   float split=smoothstep(.05+.39*row,.53+.46*row,growth);
   if(split<1.) c=textureGrad(atlas,a,dx,dy);
   if(split>0.) {
     float v=(-uv.x-1.)*.1;
     // New scales bud between existing rows. Each material address
     // stays fixed; the bright lacquer advances from the gills aft.
     float division=2.*smoothstep(.19,.96,growth);
     float level=exp2(floor(division))*1.975;
     float z=uv.y*level;
     vec2 tile=vec2(1.+v*9.4,1.+mod(z,10.));
     vec4 scales=textureGrad(atlas,(shell+tile*56.)/sheet,dx*vec2(.94,level),dy*vec2(.94,level));
     if(division<2.){
       vec2 next=vec2(tile.x,1.+mod(z*2.,10.));
       vec4 child=textureGrad(atlas,(shell+next*56.)/sheet,dx*vec2(.94,2.*level),dy*vec2(.94,2.*level));
       scales=mix(scales,child,smoothstep(.28,.91,fract(division)));
     }
     // Keep the scale addresses independent of roll. Two silhouettes
     // of the banded underside share a longitudinal material coordinate.
     float old=(v-ink.y)*1.99+.5;
     float down=(v-.5)*sign(ink.z);
     float bank=clamp(abs(ink.z)*1.17,0.,1.);
     float belly=(down-.855+.452*bank)*1.99+.5;
     float plateY=78.*(1.+mod(uv.y*5.372,6.));
     float enamel=smoothstep(.47,.93,growth);
     vec4 skin=scales;
     if(airborne<1. && old>0. && old<1.){
       vec2 lining=vec2(6.+276.*old,plateY);
       vec4 ivory=textureGrad(atlas,(bands+lining)/sheet,dx*vec2(.96,7.5),dy*vec2(.96,7.5));
       scales=mix(skin,ivory,smoothstep(0.,.02,min(old,1.-old))*enamel);
     }
     if(airborne>0.){
       vec4 turn=skin;
       if(belly>0. && belly<1.){
         vec2 lining=vec2(6.+276.*belly,plateY);
         vec4 ivory=textureGrad(atlas,(bands+lining)/sheet,dx*vec2(.96,7.5),dy*vec2(.96,7.5));
         turn=mix(skin,ivory,smoothstep(0.,.026,min(belly,1.-belly))*enamel);
       }
       scales=mix(scales,turn,airborne);
     }
     c=split>=1.?scales:mix(c,scales,split);
   }
 }else{c=texture(atlas,uv/sheet);}
 // A fine dry grain where the ink catches the paper.
 float tooth=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))))-.5;

 vec3 paper=vec3(.976,.911,.835);
 vec3 pigment=c.rgb+(tooth*.056+growth*.031)*c.a;
 if(uv.x<0.)pigment*=1.+.04*sin(uv.y*97.+uv.x*10.);
 color=vec4(max(vec3(0.),pigment)*ink.x*paper,c.a)*alpha;
}`
export function batch(
  gl: WebGL2RenderingContext,
  sheet: OffscreenCanvas,
  bed: Tile,
  shell: Tile,
  bands: Tile
) {
  const program = gl.createProgram()!
  function compile(type: number, code: string) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  compile(gl.VERTEX_SHADER, vertex)
  compile(gl.FRAGMENT_SHADER, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? 'Ink shader')
  gl.useProgram(program)
  const mesh = new Mesh()
  const vbo = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
  gl.bufferData(gl.ARRAY_BUFFER, mesh.data.byteLength, gl.DYNAMIC_DRAW)
  for (const [offset, name] of ['position', 'texel', 'tone'].entries()) {
    const loc = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(
      loc,
      offset === 2 ? 3 : 2,
      gl.FLOAT,
      false,
      stride * 4,
      offset * 8
    )
  }
  const ibo = gl.createBuffer()
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo)
  gl.bufferData(
    gl.ELEMENT_ARRAY_BUFFER,
    mesh.indices.byteLength,
    gl.DYNAMIC_DRAW
  )
  const atlas = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, atlas)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR
  )
  gl.uniform2f(
    gl.getUniformLocation(program, 'sheet'),
    sheet.width,
    sheet.height
  )
  const view = gl.getUniformLocation(program, 'view')
  gl.uniform2f(gl.getUniformLocation(program, 'bed'), bed.x, bed.y)

  gl.uniform2f(gl.getUniformLocation(program, 'shell'), shell.x, shell.y)
  gl.uniform2f(gl.getUniformLocation(program, 'bands'), bands.x, bands.y)
  const growth = gl.getUniformLocation(program, 'growth')
  const airborne = gl.getUniformLocation(program, 'airborne')
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.clearColor(10 / 255, 10 / 255, 8 / 255, 1)
  return {
    mesh,
    draw(
      cx: number,
      cy: number,
      w: number,
      h: number,
      length: number,
      air = 0
    ) {
      gl.uniform1f(airborne, air)
      gl.uniform1f(growth, length)
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      gl.uniform4f(view, cx, cy, 2 / w, -2 / h)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.data, 0, mesh.used * stride)
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, mesh.indices, 0, mesh.count)
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0)
    },
    drop() {
      gl.deleteBuffer(vbo)
      gl.deleteBuffer(ibo)
      gl.deleteTexture(atlas)
      gl.deleteProgram(program)
    },
  }
}
