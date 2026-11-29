// Sound + vibration when a storefront order arrives. Phones only allow sound after a tap,
// so the audio context is unlocked on the first touch in the app.
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  return ctx;
}

if (typeof window !== 'undefined') {
  const unlock = () => {
    const c = audio();
    if (c && c.state === 'suspended') c.resume().catch(() => undefined);
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

export function playOrderAlert() {
  try {
    const c = audio();
    if (c) {
      if (c.state === 'suspended') c.resume().catch(() => undefined);
      [0, 0.25, 0.5].forEach((delay, i) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        osc.frequency.value = i === 2 ? 1320 : 880;
        const t = c.currentTime + delay;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        osc.connect(gain).connect(c.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    }
    navigator.vibrate?.([200, 100, 200]);
  } catch { /* sound is best effort */ }
}

export const NEW_ORDER_EVENT = 'kabrak:new-order';
