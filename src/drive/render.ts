import * as T from 'three'

// On machines without WebGL, use the same mesh data and camera with a CPU depth buffer.
class Software {
  ctx: CanvasRenderingContext2D
  depth = new Float32Array(0)
  pixels: ImageData
  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
    this.pixels = this.ctx.createImageData(1, 1)
  }
  size(w: number, h: number) {
    this.ctx.canvas.width = w
    this.ctx.canvas.height = h
    this.pixels = this.ctx.createImageData(w, h)
    this.depth = new Float32Array(w * h)
  }
  render(scene: T.Scene, cam: T.PerspectiveCamera, depthView = false) {
    const w = this.pixels.width,
      h = this.pixels.height,
      zbuf = this.depth,
      data = this.pixels.data
    zbuf.fill(0)
    data.fill(0)
    scene.updateMatrixWorld()
    cam.updateMatrixWorld()
    const vp = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    const mvp = new T.Matrix4(),
      norm = new T.Matrix3(),
      v = new T.Vector3()
    const fog = scene.fog as T.FogExp2 | null,
      fc = fog?.color.getHex() ?? 0
    const density = fog?.density ?? 0
    const sun = new T.Vector3(-5, 9, 5).normalize()
    const rim = new T.Vector3(3, 4, -4).normalize()
    const frustum = new T.Frustum().setFromProjectionMatrix(vp)
    const shadows: T.Mesh[] = [],
      solids: T.Mesh[] = []
    function draw(mesh: T.Mesh) {
      const geo = mesh.geometry,
        mat = mesh.material as T.MeshPhongMaterial
      const e = mvp.multiplyMatrices(vp, mesh.matrixWorld).elements
      norm.getNormalMatrix(mesh.matrixWorld)
      const p = geo.attributes.position.array,
        n = geo.attributes.normal.array
      const idx = geo.index?.array,
        total = idx?.length ?? p.length / 3
      const color = mat.color.getHex(),
        red = color >> 16,
        green = (color >> 8) & 255,
        blue = color & 255
      const basic = mat.type === 'MeshBasicMaterial',
        opacity = mat.opacity
      const alpha = 1 - opacity
      const verts = new Float32Array(p.length * 2)
      for (let i = 0; i < p.length; i += 3) {
        const x = p[i],
          y = p[i + 1],
          z = p[i + 2],
          j = i * 2
        const d = e[3] * x + e[7] * y + e[11] * z + e[15]
        if (d < 0.04) continue
        const iz = 1 / d
        verts[j] = ((e[0] * x + e[4] * y + e[8] * z + e[12]) * iz + 1) * w * 0.5
        verts[j + 1] = (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) * iz) * h * 0.5
        verts[j + 2] = iz
        v.set(n[i], n[i + 1], n[i + 2])
          .applyMatrix3(norm)
          .normalize()
        const power = basic
          ? 1
          : Math.sqrt(
              0.43 + 0.068 * v.y + 0.58 * Math.max(0, v.dot(sun)) + 0.27 * Math.max(0, v.dot(rim)),
            )
        const mist = 1 - Math.exp(-density * d * density * d)
        verts[j + 3] = red * power * (1 - mist) + (fc >> 16) * mist
        verts[j + 4] = green * power * (1 - mist) + ((fc >> 8) & 255) * mist
        verts[j + 5] = blue * (power + (basic ? 0 : 0.045)) * (1 - mist) + (fc & 255) * mist
      }
      for (let i = 0; i < total; i += 3) {
        const a = (idx ? idx[i] : i) * 6,
          b = (idx ? idx[i + 1] : i + 1) * 6,
          c = (idx ? idx[i + 2] : i + 2) * 6
        if (!(verts[a + 2] && verts[b + 2] && verts[c + 2])) continue
        const x = verts[a],
          y = verts[a + 1],
          bx = verts[b],
          by = verts[b + 1],
          cx = verts[c],
          cy = verts[c + 1]
        const area = (bx - x) * (cy - y) - (cx - x) * (by - y)
        if (area >= -0.0001) continue
        const x0 = Math.max(0, Math.ceil(Math.min(x, bx, cx))),
          x1 = Math.min(w - 1, Math.max(x, bx, cx))
        const y0 = Math.max(0, Math.ceil(Math.min(y, by, cy))),
          y1 = Math.min(h - 1, Math.max(y, by, cy))
        if (x1 < x0 || y1 < y0) continue
        const du = (cy - y) / area,
          dv = (y - by) / area
        const ub = verts[b + 2] - verts[a + 2],
          vc = verts[c + 2] - verts[a + 2]
        for (let row = y0; row <= y1; row++) {
          let u = (x0 - x) * du - ((row - y) * (cx - x)) / area
          let q = (x0 - x) * dv + ((row - y) * (bx - x)) / area
          let min = 0,
            max = x1 - x0
          if (du > 0) min = Math.max(min, (-0.00001 - u) / du)
          else if (du < 0) max = Math.min(max, (-0.00001 - u) / du)
          else if (u < -0.00001) continue
          if (dv > 0) min = Math.max(min, (-0.00001 - q) / dv)
          else if (dv < 0) max = Math.min(max, (-0.00001 - q) / dv)
          else if (q < -0.00001) continue
          if (du + dv > 0) max = Math.min(max, (1.00001 - u - q) / (du + dv))
          else if (du + dv < 0) min = Math.max(min, (1.00001 - u - q) / (du + dv))
          else if (u + q > 1.00001) continue
          min = Math.ceil(min)
          u += du * min
          q += dv * min
          for (let col = min; col <= max; col++, u += du, q += dv) {
            const j = row * w + x0 + col,
              t = 1 - u - q
            const depth = verts[a + 2] + ub * u + vc * q
            if (depth <= zbuf[j]) continue
            if (opacity === 1) zbuf[j] = depth
            for (let k = 0; k < 3; k++) {
              const off = j * 4 + k
              data[off] =
                data[off] * alpha +
                opacity * (verts[a + 3 + k] * t + verts[b + 3 + k] * u + verts[c + 3 + k] * q)
            }
            data[j * 4 + 3] = 255
          }
        }
      }
    }
    scene.traverseVisible((o) => {
      if (o instanceof T.Mesh && frustum.intersectsObject(o)) {
        if (o.material.transparent) shadows.push(o)
        else {
          o.renderOrder = v.setFromMatrixPosition(o.matrixWorld).distanceToSquared(cam.position)
          solids.push(o)
        }
      }
    })
    solids.sort((a, b) => a.renderOrder - b.renderOrder).forEach(draw)
    shadows.forEach(draw)
    if (depthView) {
      for (let i = 0; i < zbuf.length; i++) {
        const k = Math.max(0, 1 - 1 / zbuf[i] / 42)
        data[i * 4] = 18 + 218 * k * k * k
        data[i * 4 + 1] = 27 + 214 * k
        data[i * 4 + 2] = 64 + 186 * Math.sqrt(k)
        data[i * 4 + 3] = 255
      }
    }
    this.ctx.putImageData(this.pixels, 0, 0)
  }
}
export function createRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', {
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  })
  const gpu = context
    ? new T.WebGLRenderer({ canvas, context, antialias: true, alpha: true })
    : null
  const cpu = gpu ? null : new Software(canvas)
  if (gpu) {
    gpu.shadowMap.enabled = true
    gpu.shadowMap.type = T.PCFShadowMap
  }
  const depthMaterial = new T.ShaderMaterial({
    vertexShader: `
      varying float distanceZ;
      void main(){
        vec4 v = vec4(position,1.);
        #ifdef USE_INSTANCING
          v = instanceMatrix * v;
        #endif
        v = modelViewMatrix * v;
        distanceZ = -v.z;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      varying float distanceZ;
      void main(){
        float k=max(0.,1.-distanceZ/42.);
        gl_FragColor = vec4((vec3(18.,27.,64.) + vec3(218.*k*k*k,214.*k,186.*sqrt(k)))/255.,1.);
      }`,
  })
  canvas.dataset.renderer = gpu ? 'webgl' : 'cpu'
  return {
    gpu: !!gpu,
    size(w: number, h: number) {
      if (gpu) gpu.setSize(w, h, false)
      else cpu!.size(w, h)
    },
    render(scene: T.Scene, camera: T.PerspectiveCamera, depthView = false) {
      if (gpu) {
        scene.overrideMaterial = depthView ? depthMaterial : null
        gpu.setClearColor(0x121b40, depthView ? 1 : 0)
        gpu.render(scene, camera)
        scene.overrideMaterial = null
      } else cpu!.render(scene, camera, depthView)
    },
    dispose() {
      depthMaterial.dispose()
      gpu?.dispose()
    },
  }
}
