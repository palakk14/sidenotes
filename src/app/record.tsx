"use client";

import { useEffect, useRef, useState } from "react";

export default function RecordPlayer() {
  const audio = useRef<AudioContext | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => () => { void audio.current?.close(); }, []);

  async function toggle() {
    if (!audio.current) {
      // A short, locally synthesized loop until the owner's music library exists.
      const context = new AudioContext();
      audio.current = context;
      const rate = context.sampleRate;
      const buffer = context.createBuffer(1, rate * 12, rate);
      const samples = buffer.getChannelData(0);
      const chords = [[48,55,64,71], [45,52,60,67], [41,48,57,64], [43,50,59,65]];
      chords.forEach((chord, bar) => {
        [0,1,2,3,2,1].forEach((note, beat) => {
          const frequency = 440 * 2 ** ((chord[note] - 69) / 12);
          const start = Math.round((bar * 3 + beat / 2) * rate);
          for (let i = 0; i < rate * 3; i++) {
            const t = i / rate;
            const phase = 2 * Math.PI * frequency * t;
            const volume = Math.min(1, t * 40) * Math.exp(-2.8 * t);
            samples[(start + i) % samples.length] +=
              0.13 * volume * (Math.sin(phase) + 0.22 * Math.sin(2 * phase));
          }
        });
      });
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(context.destination);
      source.start();
    }
    if (playing) await audio.current.suspend();
    else await audio.current.resume();
    setPlaying(audio.current.state === "running");
  }

  const label = playing ? "Pause music" : "Play music";
  return (
    <button className="record" onClick={toggle} aria-label={label} title={label} data-playing={playing}>
      <span aria-hidden="true">{playing ? "Ⅱ" : "♫"}</span>
    </button>
  );
}
