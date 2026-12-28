import * as THREE from 'three'
import { addCase } from './case.js'
import { addBase } from './base.js'
import { addKeyboard, digitAngle } from './keyboard.js'
import { addDisplay } from './display.js'
import { group } from './parts.js'
import { canRetain } from './memory-policy.js'

const lidAngle = -THREE.MathUtils.degToRad(86)
const lidSeconds = 1.05
const ease = t => t*t*(3-2*t)
export const keyDownSeconds = .020
export const keyUpSeconds = .085
const strike = t => t*t

// Neither the geometry nor the key travel depends on emulator state or a
// particular renderer. Public dimensions are in metres, like the GLB.
export class HP9100B extends THREE.Group {
  constructor(prepareInterior) {
    super()
    this.name = 'HP 9100B'
    this.scale.setScalar(.001)
    this.controls = new Map()
    this.settings = {angle:false, format:false, power:true, mode:true, digits:2}
    this.rows = ['','','']
    addBase(this)
    addKeyboard(this)

    // Keep all fabrication coordinates in the closed position, relative
    // to a pivot through the centreline of the rear piano hinge.
    this.hinge = group(this,'Lid hinge',0,34,-243.05)
    const lid = this.lid = group(this.hinge,'Upper assembly',0,-34,243.05)
    this.interior = null
    this.cachedInterior = null
    this.prepareInterior = prepareInterior
    this.loading = null
    this.lidOpen = false
    this.lidProgress = 0
    addCase(lid)
    const {crt,lamp} = addDisplay(this,lid)
    this.crt = crt
    this.lamp = lamp
    this.errorLamp = false
    this.setDisplay(...this.rows)
  }

  setLidOpen(open) {
    open = Boolean(open)
    if (!open) this.loading = null
    else if (this.loading) return this.loading
    if (this.lidOpen === open) return Promise.resolve()
    // Operate the same switch used by the front panel so the CRT and
    // attached controller see the power change before the hood rises.
    if (open) {
      // Opening interlocks the display even during residual afterglow.
      this.crt.power(false,this.rows,true)
      if (this.settings.power) this.setControl('power',false)
      else this.dispatchEvent({type:'display'})
      if (this.cachedInterior) {
        this.interior = this.cachedInterior
        this.cachedInterior = null
        this.add(this.interior.base)
        this.lid.add(this.interior.upper)
      }
    }
    if (open && !this.interior) {
      // Keep the hinge seated until the viewer has also finished uploading
      // the new meshes. A superseded request cannot open or retain its parts.
      const task = import('./interior.js').then(async ({buildInterior}) => {
        if (this.loading !== task) return
        const interior = buildInterior(this,this.lid,lidAngle)
        try {
          await this.prepareInterior?.(interior)
          if (this.loading !== task) return
          this.interior = interior
          this.moveLid(true)
        } finally {
          if (this.interior !== interior) interior.dispose()
        }
      }).finally(() => {
        if (this.loading === task) this.loading = null
      })
      this.loading = task
      return task
    }
    this.moveLid(open)
    return Promise.resolve()
  }

  moveLid(open) {
    this.lidOpen = open
    if (!open && this.lidProgress === 0) this.unloadInterior()
    this.dispatchEvent({type:'lid',open:this.lidOpen})
  }

  unloadInterior() {
    if (!this.interior) return
    // Detached branches keep their GPU buffers but cost no closed-case
    // draws, ray intersections or extra nodes in a closed GLB export.
    if (canRetain()) {
      this.interior.base.removeFromParent()
      this.interior.upper.removeFromParent()
      this.cachedInterior = this.interior
    } else this.interior.dispose()
    this.interior = null
  }

  releaseCachedInterior() {
    this.cachedInterior?.dispose()
    this.cachedInterior = null
  }

  animationClips() {
    const samples = Array.from({length:31},(_,i) => i/30)
    const axis = new THREE.Vector3(1,0,0)
    const times = samples.map(t => t*lidSeconds)
    const power = this.controls.get('power').part
    const off = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),-.47)
    const screen = this.getObjectByName('Phosphor')
    const clip = (name,opening) => {
      const progress = samples.map(t => ease(opening ? t : 1-t))
      const rotations = progress.flatMap(t =>
        new THREE.Quaternion().setFromAxisAngle(axis,lidAngle*t).toArray())
      // GLB has no switch handler. Hide the phosphor plane behind the black
      // backing plate and animate the paddle as part of the lid action.
      const start = opening && this.settings.power
      return new THREE.AnimationClip(name,lidSeconds,[
        new THREE.QuaternionKeyframeTrack(this.hinge.uuid+'.quaternion',times,rotations),
        ...(this.interior?.harness.tracks(times,progress) ?? []),
        new THREE.QuaternionKeyframeTrack(power.uuid+'.quaternion',[0,.08],
          [...(start ? power.quaternion : off).toArray(),...off.toArray()]),
        new THREE.VectorKeyframeTrack(screen.uuid+'.scale',[0,.04],
          [start ? 1 : 0,start ? 1 : 0,1, 0,0,1],THREE.InterpolateDiscrete)
      ])
    }
    return [...this.keyClips(),clip('Open lid',true),clip('Close lid',false)]
  }

  register(part, id, kind, legend, stroke = 5) {
    part.name = id === '/' ? 'Divide' : id
    part.userData = {id, kind, legend}
    const rest = part.position.z
    this.controls.set(id, {part, rest, stroke, held:false, down:false, travel:0})
    if (kind !== 'button') this.setControl(id,this.settings[id],false)
  }

  setDisplay(z,y,x) {
    this.rows = [z,y,x]
    if (this.crt.write(this.rows)) this.dispatchEvent({type:'display'})
  }

  setErrorLamp(value) {
    const lit = Boolean(value && this.settings.power)
    if (lit === this.errorLamp) return
    this.errorLamp = lit
    this.lamp.setScalar(lit ? 1 : 0)
    this.dispatchEvent({type:'display'})
  }

  // The shaft turns continuously, but the contact wafer selects the
  // nearest digit. Count clicks before wrapping so 9 to 0 is one click.
  positionWheel(value, {snap = false, emit = true, sound = emit} = {}) {
    const wheel = this.controls.get('digits')
    const detent = Math.round(value)
    const digit = THREE.MathUtils.euclideanModulo(detent,10)
    const count = Math.abs(detent - (wheel.detent ?? detent))
    wheel.detent = snap ? digit : detent
    wheel.part.rotation.x = -(snap ? digit : value)*digitAngle
    if (sound && count) this.dispatchEvent({type:'detent',count})
    if (digit !== this.settings.digits) {
      this.settings.digits = digit
      if (emit) this.dispatchEvent({type:'change',id:'digits',value:digit})
    }
    return digit
  }

  setControl(id, value, emit = true) {
    const {part} = this.controls.get(id)
    if (part.userData.kind === 'wheel') {
      return this.positionWheel(value,{snap:true,emit})
    } else if (part.userData.kind === 'switch') {
      value = Boolean(value)
      part.rotation.y = value ? .47 : -.47
    } else {
      throw new Error('Use press/release for momentary keys')
    }
    this.settings[id] = value
    if (id === 'mode' && this.crt) this.crt.write(this.rows)
    if (id === 'power' && this.crt) {
      if (!value) this.setErrorLamp(false)
      const instant = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      this.crt.power(value,this.rows,instant)
      this.dispatchEvent({type:'display'})
    }
    if (emit) this.dispatchEvent({type:'change', id, value})
  }

  press(id) {
    const control = this.controls.get(id)
    if (!control || control.held) return
    const {kind} = control.part.userData
    if (kind === 'switch') return this.setControl(id,!this.settings[id])
    if (kind === 'wheel') return this.setControl(id,this.settings[id]+1)
    control.held = true
    control.down = true
    this.dispatchEvent({type:'press',id})
  }

  release(id) {
    const control = this.controls.get(id)
    if (!control?.held) return
    control.held = false
    this.dispatchEvent({type:'release',id})
  }

  // GLB animation tracks target the same local axes and travel as the viewer.
  keyClips() {
    const clips = []
    const down = [0,.25,.5,.75,1]
    const times = [...down.map(t => t*keyDownSeconds),.13,.13+keyUpSeconds]
    const depths = [...down.map(strike),1,0]
    for (const {part, rest, stroke} of this.controls.values()) {
      if (part.userData.kind !== 'button') continue
      const {x,y} = part.position
      const track = new THREE.VectorKeyframeTrack(part.uuid+'.position',times,
        depths.flatMap(depth => [x,y,rest-depth*stroke]))
      clips.push(new THREE.AnimationClip('Press '+part.name,-1,[track]))
    }
    return clips
  }

  // Finish the downstroke even if the entire click happened between frames.
  update(seconds) {
    const goal = this.lidOpen ? 1 : 0
    const delta = seconds/lidSeconds
    this.lidProgress += THREE.MathUtils.clamp(goal-this.lidProgress,-delta,delta)
    this.hinge.rotation.x = lidAngle*ease(this.lidProgress)
    this.interior?.harness.bend(ease(this.lidProgress))
    if (!goal && this.lidProgress === 0 && this.interior) this.unloadInterior()
    let moving = this.crt.update(seconds) || this.lidProgress !== goal
    for (const control of this.controls.values()) {
      const {part, held, rest, stroke} = control
      if (part.userData.kind !== 'button') continue
      if (control.down) {
        // Accelerate into the stop. Recover the phase from actual depth
        // so a second strike during the linear return starts in place.
        const phase = Math.sqrt(control.travel) + seconds/keyDownSeconds
        control.travel = strike(Math.min(1,phase))
        control.down = control.travel < 1
      } else if (!held) {
        control.travel = Math.max(0,control.travel-seconds/keyUpSeconds)
      }
      part.position.z = rest-control.travel*stroke
      moving ||= control.down || (!held && control.travel > 0)
    }
    return moving
  }
}
