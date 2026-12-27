import * as THREE from 'three'
import { addTray, addLidMounts } from './mounts.js'
import { addTube } from './tube.js'
import { addChassis } from './chassis.js'
import { addReader } from './reader.js'
import { addHarness } from './harness.js'

// These two branches can be detached and reused together across openings.
// Shared rows of components and maps must be disposed just once.
function release(...roots) {
  const resources = new Set()
  for (const root of roots) {
    root.removeFromParent()
    root.traverse(part => {
      if (!part.isMesh) return
      if (part.isInstancedMesh) resources.add(part)
      if (part.isSkinnedMesh) resources.add(part.skeleton)
      resources.add(part.geometry)
      for (const mat of [part.material].flat()) {
        if (resources.has(mat)) continue
        resources.add(mat)
        for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value)
      }
    })
  }
  for (const resource of resources) resource.dispose()
}

export function buildInterior(model,lid,lidAngle) {
  const base = new THREE.Group(), upper = new THREE.Group()
  base.name = 'Base electronics'
  upper.name = 'Lid electronics'
  addTray(base)
  addChassis(base)
  addReader(base)
  addLidMounts(upper)
  addTube(upper)
  const harness = addHarness(base,upper,model.hinge.position,lidAngle)
  const cards = new Map()
  for (const root of [base,upper]) {
    root.traverse(part => {
      const card = part.userData.card
      if (card) cards.set(card.id,part)
    })
  }
  model.add(base)
  lid.add(upper)
  return { cards, base, upper, harness, dispose: () => release(base,upper) }
}
