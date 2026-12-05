export interface DeviceInfo { isIOS: boolean; isAndroid: boolean; isMobile: boolean; isStandalone: boolean }
/** Detect phones and tablets. iPadOS reports itself as a Mac, so it is recognised by multi-touch. */
export function detectDevice(nav: { userAgent: string; platform?: string; maxTouchPoints?: number; standalone?: boolean }, coarse: boolean, width: number, displayStandalone = false): DeviceInfo {
  const ua = nav.userAgent || ''; const isIOS = /iPhone|iPad|iPod/.test(ua) || (nav.platform === 'MacIntel' && (nav.maxTouchPoints ?? 0) > 1);
  const isAndroid = /Android/.test(ua); const isMobile = isIOS || isAndroid || /Mobile/.test(ua) || (coarse && width < 1100);
  return { isIOS, isAndroid, isMobile, isStandalone: !!nav.standalone || displayStandalone };
}
/** How many bulbs to refresh per frame: phones refresh fewer bulbs per frame to keep the frame rate steady. */
export function bulbStride(count: number, perFrame: number) { return Math.max(1, Math.ceil(count / perFrame)); }
export const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
