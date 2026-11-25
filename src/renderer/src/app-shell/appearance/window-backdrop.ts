import { activeWindowMaterial } from './window-material-runtime'

export function windowBackdropActive(): boolean {
  return activeWindowMaterial() !== 'off'
}

export function useWindowBackdropActive(): boolean {
  return windowBackdropActive()
}
