import {gameOrigin,testMode} from './events.js'
import {nextScene} from './title-scenes.js'
import {setTitlePoster} from './mobile.js'

// A production smoke test must never add play time to a real player's save.
const savePrefix=location.origin===gameOrigin&&testMode()?'vyprava3-test-':'vyprava3-'
export function load(k,def){try{return JSON.parse(localStorage.getItem(savePrefix+k))??def}catch{return def}}
export function store(k,value){try{localStorage.setItem(savePrefix+k,JSON.stringify(value))}catch{}}

// This small module can run before Three.js. The app consumes the same
// selection once it is ready, including when storage is disabled.
export const opening=nextScene(load('title'))
if(location.protocol!=='file:')setTitlePoster(document.querySelector('#poster'),opening.last)
