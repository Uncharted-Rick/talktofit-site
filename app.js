import { ExercisePlayer } from './player/index.js'

const DATA = './data'
const ALIASES = { rdl: 'romaniandeadlift', db: 'dumbbell', bb: 'barbell', kb: 'kettlebell', ohp: 'overheadpress' }
const $ = (id) => document.getElementById(id)
const all = (s) => [...document.querySelectorAll(s)]
const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

let exercises = [], shown = [], current, player
let sex = 'male', muscle = 0, mistake = null, wrong = false, ready = false, ticket = 0

const say = (text) => { $('message').textContent = text; $('message').hidden = !text }

try {
  player = new ExercisePlayer($('stage'), {
    data: DATA,
    onFrame(frame) {
      $('time').value = frame
      $('frame').textContent = `${frame + 1} / ${player.frames}`
    },
    onMuscle: (hit) => pickMuscle(hit === muscle ? 0 : hit),
  })
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) player.pause()
} catch (error) {
  console.error(error)
  say('3D is not available in this browser. Turn on hardware acceleration or try another browser. You can still browse the list.')
}

function chip(text, onclick) {
  const button = document.createElement('button')
  button.textContent = text
  button.onclick = onclick
  return button
}

function press() {
  all('#muscles button').forEach((b, i) => b.setAttribute('aria-pressed', muscle === i + 1))
  all('#mistakes button').forEach((b, i) => {
    b.setAttribute('aria-pressed', mistake?.id === current.mistakes[i].id)
    b.classList.toggle('good', !wrong)
  })
  all('[data-form]').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.form === 'wrong') === wrong))
  all('[data-sex]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.sex === sex))
  all('#muscles button, #forms button, #play, #reset, #time').forEach((el) => (el.disabled = !ready))
  $('play').textContent = player?.playing ? 'Pause' : 'Play'
}

function pickMuscle(index) {
  if (!ready) return
  // A mistake mark hides the muscle colors, so leave the mistake first.
  if (mistake) show(null, false)
  muscle = index
  player.select(index)
  press()
}

function show(next, bad) {
  mistake = next
  wrong = Boolean(next) && bad
  player.compare(mistake, wrong)
  press()
}

async function open() {
  if (!exercises.length) return
  const [id, body] = location.hash.slice(1).split('/')
  const found = exercises.find((e) => e.id === id)
  const next = found ?? exercises[0]
  const same = next === current
  sex = body === 'female' ? 'female' : 'male'
  if (id && !found) history.replaceState(null, '', `#${next.id}/${sex}`)
  current = next
  muscle = 0
  if (!same) { mistake = null; wrong = false }
  ready = false
  const mine = ++ticket
  document.title = `${next.name} | TalktoFit 3D Exercises`
  $('name').textContent = next.name
  $('forms').hidden = !next.mistakes.length
  $('muscles').replaceChildren(...next.muscles.map((m, i) => chip(m.name, () => pickMuscle(muscle === i + 1 ? 0 : i + 1))))
  $('mistakes').replaceChildren(...next.mistakes.map((m) => chip(m.label, () => (mistake?.id === m.id && wrong ? show(null, false) : show(m, true)))))
  $('frame').textContent = ''
  list()
  press()
  if (!player) return
  say('Loading…')
  try {
    await player.load(next.id, sex, next.muscles.map((m) => m.share))
    if (mine !== ticket) return
    ready = true
    $('time').max = player.frames - 1
    $('time').value = player.frame
    say('')
    // Keeps the chosen mistake when only the body changes.
    if (mistake) player.compare(mistake, wrong)
    press()
  } catch (error) {
    if (mine !== ticket) return
    console.error(error)
    say('This exercise could not be loaded. Check your connection, then select it again.')
    current = undefined
  }
}

function list() {
  const words = $('search').value.toLowerCase().split(/\s+/).map(plain)
  const filter = $('muscle').value
  shown = exercises.filter((e) => {
    const name = plain(e.name)
    return words.every((w) => name.includes(w) || (ALIASES[w] && name.includes(ALIASES[w]))) && (!filter || e.muscles.some((m) => m.name === filter))
  })
  $('count').textContent = shown.length ? `${shown.length} exercise${shown.length > 1 ? 's' : ''}` : 'No matches. Try a shorter word or All muscles.'
  $('list').replaceChildren(...shown.map((e) => {
    const item = document.createElement('li')
    const link = document.createElement('a')
    link.href = `#${e.id}/${sex}`
    link.textContent = e.name
    link.onclick = () => {
      drawer(false)
      if (link.hash === location.hash) open()
    }
    if (e === current) link.setAttribute('aria-current', 'true')
    item.append(link)
    return item
  }))
  $('list').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
}

function drawer(isOpen) {
  $('library').classList.toggle('open', isOpen)
  $('browse').setAttribute('aria-expanded', isOpen)
  if (isOpen) $('search').focus()
}

function step(by) {
  if (!shown.length) return
  const at = shown.indexOf(current)
  location.hash = `${shown[at < 0 ? 0 : (at + by + shown.length) % shown.length].id}/${sex}`
}

function toggle() {
  if (!ready) return
  player.playing ? player.pause() : player.play()
  press()
}

$('previous').onclick = () => step(-1)
$('next').onclick = () => step(1)
$('play').onclick = toggle
$('reset').onclick = () => player.resetView()
$('browse').onclick = () => drawer(true)
$('close').onclick = () => drawer(false)
$('time').oninput = () => { player.pause(); player.seek(Number($('time').value)); press() }
$('time').max = 0
$('speed').onchange = () => { if (player) player.speed = Number($('speed').value) }
$('search').oninput = $('muscle').onchange = list
all('[data-sex]').forEach((b) => (b.onclick = () => current && (location.hash = `${current.id}/${b.dataset.sex}`)))
all('[data-form]').forEach((b) => (b.onclick = () => (b.dataset.form === 'wrong' ? show(mistake ?? current.mistakes[0], true) : show(wrong ? mistake : null, false))))
addEventListener('hashchange', open)
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return drawer(false)
  if (e.target !== document.body || !ready) return
  if (e.key === ' ') { e.preventDefault(); toggle() }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    player.pause()
    player.seek(player.frame + (e.key === 'ArrowLeft' ? -1 : 1))
    press()
  }
})

fetch(`${DATA}/catalog.json`)
  .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
  .then((data) => {
    exercises = data
    for (const name of [...new Set(data.flatMap((e) => e.muscles.map((m) => m.name)))].sort()) $('muscle').add(new Option(name))
    list()
    return open()
  })
  .catch((error) => {
    console.error(error)
    say('The exercise list could not be loaded. Check that the data folder is next to index.html.')
  })
