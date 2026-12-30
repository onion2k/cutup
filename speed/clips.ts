/** The clips to measure with, made once by ffmpeg, as they are too large to keep: with noise, for a camera's bit rate. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync } from 'node:fs';

const film = (size: string, rate: string, seed: number) => [
  ...['-f', 'lavfi', '-i', `testsrc2=size=${size}:rate=30:duration=10,noise=alls=24:allf=t:all_seed=${seed}`],
  ...['-f', 'lavfi', '-i', `sine=frequency=${200 + seed * 50}:sample_rate=48000:duration=10`],
  ...[
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-b:v',
    rate,
    '-maxrate',
    rate,
    '-bufsize',
    rate,
    '-pix_fmt',
    'yuv420p',
  ],
  ...['-g', '30', '-c:a', 'aac', '-movflags', '+faststart'],
];
const CLIPS: Record<string, string[]> = {
  ...Object.fromEntries([1, 2, 3, 4, 5].map((seed) => [`hd${seed}.mp4`, film('1920x1080', '45M', seed)])),
  'uhd.mp4': film('3840x2160', '60M', 6),
  'long.mp4': ['-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000:duration=300', '-c:a', 'aac'],
};

export default function make(): void {
  mkdirSync('speed/clips', { recursive: true });
  for (const [name, args] of Object.entries(CLIPS)) {
    if (existsSync(`speed/clips/${name}`)) continue;
    // One that was stopped half way is not to be taken for a whole one.
    execFileSync('ffmpeg', ['-v', 'error', '-y', ...args, `speed/clips/part-${name}`]);
    renameSync(`speed/clips/part-${name}`, `speed/clips/${name}`);
  }
}
