/**
 * One camera for the whole visit. Telegram on Android asks for permission at every request for the camera and never
 * remembers the answer, so between two scans the camera is kept, not asked for again. It is given back after a few
 * idle minutes, or at once when the cashier leaves the app.
 */
const KEEP_MS = 5 * 60_000

let camera: MediaStream | null = null
let asking: Promise<MediaStream> | null = null
let inUse = false
let timer = 0

/** The system may have taken the camera away meanwhile (a call, another app). */
const works = (s: MediaStream) => s.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted)

const setLooking = (on: boolean) => camera?.getVideoTracks().forEach((t) => (t.enabled = on))

function turnOff() {
  window.clearTimeout(timer)
  camera?.getTracks().forEach((t) => t.stop())
  camera = null
}

const onHidden = () => {
  if (document.visibilityState === 'hidden' && !inUse) turnOff()
}

async function ask(): Promise<MediaStream> {
  try {
    camera = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    })
    if (!inUse) restCamera() // the scanner was closed before the answer: the permission still serves the next scan
    return camera
  } finally {
    asking = null
  }
}

export async function takeCamera(): Promise<MediaStream> {
  inUse = true
  window.clearTimeout(timer)
  if (asking) return asking
  if (camera && works(camera)) {
    setLooking(true)
    return camera
  }
  turnOff()
  asking = ask()
  return asking
}

/** The scanner is closed: the camera sees nothing, but stays ours for the next scan. */
export function restCamera() {
  inUse = false
  setLooking(false)
  window.clearTimeout(timer)
  timer = window.setTimeout(turnOff, KEEP_MS)
  document.addEventListener('visibilitychange', onHidden) // the same listener again is not added twice
}
