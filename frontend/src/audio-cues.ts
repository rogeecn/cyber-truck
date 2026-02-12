export type AudioCue =
  | 'streamStart'
  | 'thought'
  | 'action'
  | 'scan'
  | 'evidence'
  | 'alert'
  | 'success'
  | 'error'
  | 'stop';

export interface AudioPolicy {
  soundEnabled: boolean;
  emergencyMute: boolean;
  headphoneMode: boolean;
  nightShift: boolean;
}

export const cueCooldownMs: Record<AudioCue, number> = {
  streamStart: 0,
  thought: 600,
  action: 600,
  scan: 1200,
  evidence: 850,
  alert: 3000,
  success: 1200,
  error: 2000,
  stop: 0
};

let audioContext: AudioContext | null = null;

const cueShape: Record<AudioCue, { frequency: number; duration: number; gain: number }> = {
  streamStart: { frequency: 420, duration: 0.12, gain: 0.022 },
  thought: { frequency: 510, duration: 0.08, gain: 0.016 },
  action: { frequency: 620, duration: 0.08, gain: 0.017 },
  scan: { frequency: 360, duration: 0.06, gain: 0.013 },
  evidence: { frequency: 740, duration: 0.09, gain: 0.016 },
  alert: { frequency: 260, duration: 0.14, gain: 0.028 },
  success: { frequency: 880, duration: 0.15, gain: 0.02 },
  error: { frequency: 180, duration: 0.16, gain: 0.03 },
  stop: { frequency: 300, duration: 0.08, gain: 0.017 }
};

function getAudioContext(): AudioContext | null {
  const ContextClass = window.AudioContext;
  if (!ContextClass) {
    return null;
  }

  if (audioContext === null) {
    audioContext = new ContextClass();
  }

  return audioContext;
}

export function primeAudio(): void {
  const context = getAudioContext();
  if (context && context.state === 'suspended') {
    void context.resume();
  }
}

export function playAudioCue(cue: AudioCue, policy: AudioPolicy): void {
  if (!policy.soundEnabled || policy.emergencyMute) {
    return;
  }

  const context = getAudioContext();
  if (!context) {
    return;
  }

  const shape = cueShape[cue];
  let gainValue = shape.gain;

  if (policy.nightShift) {
    gainValue *= 0.45;
  }

  if (policy.headphoneMode) {
    gainValue *= 0.72;
  }

  const now = context.currentTime;

  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = cue === 'alert' || cue === 'error'
    ? (policy.headphoneMode ? 'triangle' : 'sawtooth')
    : 'sine';
  oscillator.frequency.value = policy.headphoneMode ? shape.frequency * 0.94 : shape.frequency;

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + shape.duration);

  oscillator.connect(gain);
  gain.connect(context.destination);

  oscillator.start(now);
  oscillator.stop(now + shape.duration + 0.015);
}
