import * as THREE from 'three'

// Draw the selected board, including its components, into a silhouette.
// A single-channel mask keeps the outline independent of camera distance
// without changing the materials shared by multiple boards.
export function makeGlow() {
  const mask = new THREE.WebGLRenderTarget(1,1,{format:THREE.RedFormat,depthBuffer:false})
  const white = new THREE.MeshBasicMaterial({side:THREE.DoubleSide,depthTest:false})
  const shader = new THREE.ShaderMaterial({
    transparent:true, depthTest:false, depthWrite:false,
    uniforms:{mask:{value:mask.texture},pixel:{value:new THREE.Vector2()}},
    vertexShader:`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader:`
      uniform sampler2D mask;
      uniform vec2 pixel;
      varying vec2 vUv;
      void main() {
        float center = texture2D(mask,vUv).r;
        float edge = 0.0, halo = 0.0;
        for (int i = 0; i < 12; ++i) {
          float a = 6.2831853 * float(i) / 12.0;
          vec2 d = vec2(cos(a),sin(a))*pixel;
          edge = max(edge,abs(center-texture2D(mask,vUv+d*1.6).r));
          halo += texture2D(mask,vUv+d*3.0).r
                + texture2D(mask,vUv+d*6.0).r * .6
                + texture2D(mask,vUv+d*10.0).r * .25;
        }
        float opacity = max(.16*center, min(.78,halo*.073)*(1.0-center));
        vec3 color = mix(vec3(.0,.73,.95), vec3(.64,1.,1.),edge);
        gl_FragColor = vec4(color,max(edge,opacity));
      }`
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2),shader)
  quad.frustumCulled = false
  return {
    render(renderer,scene,camera,board) {
      const {clientWidth:w,clientHeight:h} = renderer.domElement
      mask.setSize(w,h)
      shader.uniforms.pixel.value.set(1/w,1/h)
      const layers = camera.layers.mask
      const shadows = renderer.shadowMap.autoUpdate
      board.traverse(o => o.layers.enable(1))
      camera.layers.set(1)
      renderer.shadowMap.autoUpdate = false
      scene.overrideMaterial = white
      renderer.setRenderTarget(mask)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
      scene.overrideMaterial = null
      renderer.shadowMap.autoUpdate = shadows
      camera.layers.mask = layers
      board.traverse(o => o.layers.disable(1))
      renderer.autoClear = false
      renderer.render(quad,camera)
      renderer.autoClear = true
    },
    dispose() {
      mask.dispose()
      quad.geometry.dispose()
      shader.dispose()
      white.dispose()
    }
  }
}
