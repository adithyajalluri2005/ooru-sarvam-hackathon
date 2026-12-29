// The one place that records. It listens until the learner stops talking and hands back that one line.
import { mic as micTimes } from './settings.ts';

export type Heard = { kind: 'sound'; sound: Blob } | { kind: 'silence' } | { kind: 'blocked' } | { kind: 'stopped' };
export type Recording = {
  result: Promise<Heard>;
  /** Throws the recording away. */
  stop: () => void;
  /** The learner says they've finished, so it doesn't wait for quiet. Helps in a noisy place. */
  done: () => void;
};

type OpenMic = { stream: MediaStream; context: AudioContext; analyser: AnalyserNode };
let openMic: Promise<OpenMic> | null = null;

const soundTypes = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

export const canRecord = () => typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

async function open(): Promise<OpenMic> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);
  return { stream, context, analyser };
}

/** Switches the mic off, so the browser's red dot goes away. */
export function releaseMic() {
  const closing = openMic;
  openMic = null;
  closing?.then(({ stream, context }) => {
    stream.getTracks().forEach((track) => track.stop());
    return context.close();
  }).catch((error: unknown) => console.warn('The mic was not open', error));
}

function loudnessOf({ analyser }: OpenMic, samples: Float32Array<ArrayBuffer>) {
  analyser.getFloatTimeDomainData(samples);
  return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
}

/** Keep the first word while learning the room volume. After that, check only the latest syllable. */
export function speechLevel(levels: number[], loudest = 0): number {
  if (levels.length < micTimes.calibrationSamples) return 0;
  const quiet = [...levels].sort((a, b) => a - b).slice(0, 4);
  const noise = quiet.reduce((sum, level) => sum + level, 0) / quiet.length;
  const threshold = Math.max(micTimes.quietestSpeech, noise * micTimes.noiseRatio, loudest * micTimes.peakRatio);
  const firstEnd = loudest ? levels.length : micTimes.speechWindow;
  for (let end = firstEnd; end <= levels.length; end++) {
    const window = levels.slice(end - micTimes.speechWindow, end);
    const speech = window.sort((a, b) => b - a)[micTimes.speechSamples - 1] ?? 0;
    if (speech > threshold) return speech;
  }
  return 0;
}

async function listen(isStopped: () => boolean, isDone: () => boolean, onReady: (recorder: MediaRecorder) => void): Promise<Heard> {
  let mic: OpenMic;
  try {
    openMic ??= open();
    mic = await openMic;
    await mic.context.resume();
  } catch (error) {
    console.warn('No mic', error);
    openMic = null;
    return { kind: 'blocked' };
  }
  if (isStopped()) return { kind: 'stopped' };
  if (mic.stream.getAudioTracks().every((track) => track.readyState === 'ended')) {
    openMic = null;
    return { kind: 'blocked' };
  }

  const type = soundTypes.find((one) => MediaRecorder.isTypeSupported(one));
  const recorder = new MediaRecorder(mic.stream, type ? { mimeType: type } : {});
  const parts: Blob[] = [];
  recorder.ondataavailable = ({ data }) => { if (data.size) parts.push(data); };
  const ended = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
  onReady(recorder);
  recorder.start();

  const samples = new Float32Array(mic.analyser.fftSize);
  const levels: number[] = [];
  const startedAt = Date.now();
  let loudest = 0;
  let lastLoudAt = 0;
  const timer = setInterval(() => {
    const now = Date.now();
    const level = loudnessOf(mic, samples);
    levels.push(level);
    if (levels.length > micTimes.backgroundSamples) levels.shift();
    const speech = speechLevel(levels, loudest);
    if (speech > 0) {
      lastLoudAt = now;
      loudest = Math.max(loudest, speech);
    }
    const hasFinished = lastLoudAt > 0 && now - lastLoudAt > micTimes.quietMs;
    const isSilent = !lastLoudAt && now - startedAt > micTimes.silenceMs;
    if ((isDone() || hasFinished || isSilent || now - startedAt > micTimes.longestMs) && recorder.state !== 'inactive') recorder.stop();
  }, micTimes.checkEveryMs);
  await ended;
  clearInterval(timer);
  if (isStopped()) return { kind: 'stopped' };
  if (!lastLoudAt && !isDone()) return { kind: 'silence' };
  return { kind: 'sound', sound: new Blob(parts, { type: recorder.mimeType }) };
}

export function recordLine(): Recording {
  let isStopped = false;
  let isDone = false;
  let recorder: MediaRecorder | null = null;
  return {
    result: listen(() => isStopped, () => isDone, (made) => { recorder = made; }),
    done() { isDone = true; },
    stop() {
      isStopped = true;
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    },
  };
}
