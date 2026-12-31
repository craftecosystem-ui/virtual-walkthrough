/**
 * For a page without a graphics chip, where what arrives is looked at and not the picture: the shaders are empty and nothing is
 * drawn, for either takes minutes there. Handed to `page.evaluateOnNewDocument`.
 */
export const blind = () => {
  const gl = WebGL2RenderingContext.prototype
  for (const f of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) gl[f] = () => {}
  const real = gl.shaderSource
  gl.shaderSource = function (shader) {
    const vertex = this.getShaderParameter(shader, this.SHADER_TYPE) === this.VERTEX_SHADER
    real.call(this, shader, `#version 300 es\nprecision highp float;\n${vertex ? 'void main() { gl_Position = vec4(0.0); }' : 'out vec4 c;\nvoid main() { c = vec4(1.0); }'}`)
  }
}
