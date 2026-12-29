import type { Face } from '@/lib/course';

const looks: Record<Face, { shirt: string; hair: string; moustache: string; hasLongHair: boolean }> = {
  auto: { shirt: '#d9c38a', hair: '#33102d', moustache: 'M20 33q6-5 12 0', hasLongHair: false },
  chai: { shirt: '#0b6fa8', hair: '#eee', moustache: 'M20 33q6-5 12 0', hasLongHair: false },
  market: { shirt: '#d81b60', hair: '#33102d', moustache: '', hasLongHair: true },
  anu: { shirt: '#0b6fa8', hair: '#33102d', moustache: '', hasLongHair: true },
  rahul: { shirt: '#d81b60', hair: '#33102d', moustache: '', hasLongHair: false },
};

export function FaceArt({ face }: { face: Face }) {
  const look = looks[face];
  return (
    <svg className="face" viewBox="0 0 52 52" aria-hidden="true">
      <path d="M6 52q2-14 20-14t20 14z" fill={look.shirt} />
      {look.hasLongHair ? <path d="M12 26q0-18 14-18t14 18v12H12z" fill={look.hair} /> : null}
      <circle cx="26" cy="26" r="12" fill="#8a4b2d" />
      <path d="M13 24q0-15 13-15t13 15q-5-7-13-7t-13 7z" fill={look.hair} />
      <circle cx="22" cy="26" r="1.6" />
      <circle cx="30" cy="26" r="1.6" />
      {look.moustache ? <path d={look.moustache} fill="none" stroke={look.hair} strokeWidth="3" /> : null}
      <path d="M22 34q4 3 8 0" fill="none" stroke="#fff" strokeWidth="1.6" />
    </svg>
  );
}
