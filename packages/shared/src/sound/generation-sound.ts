/** Original notification tones. The waveforms are generated in code and released as CC0. */

export const GENERATION_SOUNDS = ['off', 'tone_1', 'tone_2', 'tone_3', 'tone_4'] as const;

export type GenerationSound = (typeof GENERATION_SOUNDS)[number];

const FREQUENCIES: Record<Exclude<GenerationSound, 'off'>, number> = {
  tone_1: 523.25,
  tone_2: 659.25,
  tone_3: 783.99,
  tone_4: 392,
};

export function isGenerationSound(value: string): value is GenerationSound {
  return (GENERATION_SOUNDS as readonly string[]).includes(value);
}

export function shouldPlayGenerationSound(value: string): boolean {
  return isGenerationSound(value) && value !== 'off';
}

/** 16-bit mono WAV, 0.35 s, no third-party sample. */
export function toneWav(value: GenerationSound): Uint8Array | null {
  if (value === 'off') {
    return null;
  }
  const sampleRate = 8000;
  const seconds = 0.35;
  const count = Math.floor(sampleRate * seconds);
  const data = new Uint8Array(44 + count * 2);
  writeAscii(data, 0, 'RIFF');
  writeUint32(data, 4, 36 + count * 2);
  writeAscii(data, 8, 'WAVE');
  writeAscii(data, 12, 'fmt ');
  writeUint32(data, 16, 16);
  writeUint16(data, 20, 1);
  writeUint16(data, 22, 1);
  writeUint32(data, 24, sampleRate);
  writeUint32(data, 28, sampleRate * 2);
  writeUint16(data, 32, 2);
  writeUint16(data, 34, 16);
  writeAscii(data, 36, 'data');
  writeUint32(data, 40, count * 2);
  const frequency = FREQUENCIES[value];
  for (let index = 0; index < count; index += 1) {
    const envelope = 1 - index / count;
    const sample = Math.round(
      Math.sin((2 * Math.PI * frequency * index) / sampleRate) * 8000 * envelope,
    );
    writeUint16(data, 44 + index * 2, sample & 0xffff);
  }
  return data;
}

function writeAscii(target: Uint8Array, offset: number, value: string): void {
  for (let index = 0; index < value.length; index += 1) {
    target[offset + index] = value.charCodeAt(index);
  }
}

function writeUint16(target: Uint8Array, offset: number, value: number): void {
  target[offset] = value & 0xff;
  target[offset + 1] = (value >> 8) & 0xff;
}

function writeUint32(target: Uint8Array, offset: number, value: number): void {
  writeUint16(target, offset, value & 0xffff);
  writeUint16(target, offset + 2, (value >> 16) & 0xffff);
}
