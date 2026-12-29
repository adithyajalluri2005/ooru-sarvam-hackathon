const paths = {
  back: 'M15 5l-7 7 7 7',
  x: 'M6 6l12 12M18 6L6 18',
  play: 'M4 10v4h4l5 4V6L8 10zM17 9q2 3 0 6',
  mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  ok: 'M5 13l4 4L19 7',
  learn: 'M4 5h7v14H4zM13 5h7v14h-7z',
  talk: 'M4 5h16v11H10l-5 4v-4H4z',
  words: 'M5 4h14v16l-7-4-7 4z',
  me: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21q0-7 8-7t8 7',
  go: 'M9 5l7 7-7 7',
};

export type IconName = keyof typeof paths;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
