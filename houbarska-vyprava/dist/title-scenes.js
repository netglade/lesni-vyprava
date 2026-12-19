// Fixed camera coordinates for the title shots, with the brightest gap in
// each canopy (bottom-left UV origin) and the horizontal crop on tall screens.
export const scenes = [
  {id:'pesina', name:'Po červené', pose:[0,25,1.3,-.08,-.112,1.22], sun:[.706,.886], crop:69, light:1},
  {id:'brizy', name:'V březovém háji', pose:[-22.3,9.3,1.4,.22,.355,1.32], sun:[.635,.52], crop:65, light:.58},
  {id:'hrib', name:'Hřib v mechu', pose:[-47.2772,-13.27499,.5472,.45,-.079,1.67], focus:[.716,.39], sun:[.55,.91], crop:78, light:.48},
  {id:'paseka', name:'Na pasece', pose:[3,-7,1.22,.13,-.11,1.34], sun:[.717,.865], crop:66, light:.48}
]

export function titleAsset(id,part){
  if(part==='poster')return id+'.jpg'
  return id==='pesina'?part:id+'-'+part
}

// Draw without replacement. At the boundary, only exclude the last shot
// from the first draw so all four still appear in the next round.
export function nextScene(state,rand=Math.random){
  const ids=scenes.map(s=>s.id)
  const last=state?.last
  const unseen=Array.isArray(state?.remaining)?ids.filter(id=>id!==last&&state.remaining.includes(id)):[]
  const pool=unseen.length?unseen:ids
  const choices=pool.filter(id=>id!==last)
  const pick=choices[Math.floor(rand()*choices.length)]
  return {last:pick,remaining:pool.filter(id=>id!==pick)}
}
