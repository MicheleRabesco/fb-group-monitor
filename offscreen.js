function playChime() {
  const ctx = new AudioContext();
  const now = ctx.currentTime;

  const notes = [880, 1174.66]; // A5 -> D6
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now + idx * 0.12);

    gain.gain.setValueAtTime(0.001, now + idx * 0.12);
    gain.gain.exponentialRampToValueAtTime(0.25, now + idx * 0.12 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.35);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.12);
    osc.stop(now + idx * 0.12 + 0.36);
  });
}

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "PLAY_SOUND") {
    playChime();
  }
});
