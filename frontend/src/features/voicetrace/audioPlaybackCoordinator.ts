/**
 * Single active audio-evidence playback coordinator so only one requirement
 * audio segment plays at a time anywhere in the workspace.
 */

type StopCallback = () => void

let currentStop: StopCallback | null = null
let currentKey: string | null = null

export function claimAudioPlayback(key: string, onStop: StopCallback): void {
  if (currentStop && currentKey !== key) {
    const prevStop = currentStop
    currentStop = null
    currentKey = null
    prevStop()
  }
  currentKey = key
  currentStop = onStop
}

export function releaseAudioPlayback(key: string): void {
  if (currentKey === key) {
    currentKey = null
    currentStop = null
  }
}

export function stopAllAudioPlayback(): void {
  if (currentStop) {
    const fn = currentStop
    currentStop = null
    currentKey = null
    fn()
  }
}
