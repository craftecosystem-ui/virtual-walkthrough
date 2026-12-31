/**
 * For a page without a graphics chip, where what arrives is looked at and not the picture: the shaders are empty and nothing is
 * drawn, for either takes minutes there. Handed to `page.evaluateOnNewDocument`. A canvas made while `window.__see` is true is drawn as always.
 */
export const blind = () => {
  const gl = WebGL2RenderingContext.prototype
  const seen = new WeakSet()
  const made = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (...a) {
    const c = made.apply(this, a)
    if (c && window.__see) seen.add(c)
    return c
  }
  for (const f of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) {
    const draw = gl[f]
    gl[f] = function (...a) { if (seen.has(this)) draw.apply(this, a) }
  }
  const real = gl.shaderSource
  gl.shaderSource = function (shader, text) {
    if (seen.has(this)) return real.call(this, shader, text)
    const vertex = this.getShaderParameter(shader, this.SHADER_TYPE) === this.VERTEX_SHADER
    real.call(this, shader, `#version 300 es\nprecision highp float;\n${vertex ? 'void main() { gl_Position = vec4(0.0); }' : 'out vec4 c;\nvoid main() { c = vec4(1.0); }'}`)
  }
}
