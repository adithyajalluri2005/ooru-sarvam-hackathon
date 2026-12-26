// The one place that records. It listens until the learner stops talking and hands back that one line.
import { mic as micTimes } from './settings.ts';

export type Heard = { kind: 'sound'; sound: Blob } | { kind: 'silence' } | { kind: 'blocked' } | { kind: 'stopped' };
export type Recording = { result: Promise<Heard>; stop: () => void };

type OpenMic = { stream: MediaStream; context: AudioContext; analyser: AnalyserNode; noise: number };
let openMic: Promise<OpenMic> | null = null;

const checkEveryMs = 50;
const quietestSpeech = 0.015;
const loudestNoise = 0.06;
const soundTypes = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];

export const canRecord = () => typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

async function open(): Promise<OpenMic> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);
  return { stream, context, analyser, noise: 0.005 };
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

/** The steady background sound: the quietest moments of the last three seconds. */
const noiseIn = (levels: number[]) => Math.min(loudestNoise, [...levels].sort((a, b) => a - b).slice(0, 4).reduce((sum, level) => sum + level / 4, 0));

async function listen(isStopped: () => boolean, onReady: (recorder: MediaRecorder) => void): Promise<Heard> {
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

  const samples = new Float32Array(1024);
  const levels: number[] = [];
  const startedAt = Date.now();
  let loudInARow = 0;
  let loudest = 0;
  let lastLoudAt = 0;
  const timer = setInterval(() => {
    const now = Date.now();
    const level = loudnessOf(mic, samples);
    levels.push(level);
    if (levels.length > 60) levels.shift();
    if (levels.length >= 20) mic.noise = noiseIn(levels);
    const isLoud = level > Math.max(quietestSpeech, mic.noise * 2.5, loudest * 0.12);
    loudInARow = isLoud ? loudInARow + 1 : 0;
    if (loudInARow > 2) {
      lastLoudAt = now;
      loudest = Math.max(loudest, level);
    }
    const hasFinished = lastLoudAt > 0 && now - lastLoudAt > micTimes.quietMs;
    const isSilent = !lastLoudAt && now - startedAt > micTimes.silenceMs;
    if ((hasFinished || isSilent || now - startedAt > micTimes.longestMs) && recorder.state !== 'inactive') recorder.stop();
  }, checkEveryMs);
  await ended;
  clearInterval(timer);
  if (isStopped()) return { kind: 'stopped' };
  if (!lastLoudAt) return { kind: 'silence' };
  return { kind: 'sound', sound: new Blob(parts, { type: recorder.mimeType }) };
}

export function recordLine(): Recording {
  let isStopped = false;
  let recorder: MediaRecorder | null = null;
  return {
    result: listen(() => isStopped, (made) => { recorder = made; }),
    stop() {
      isStopped = true;
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    },
  };
}
