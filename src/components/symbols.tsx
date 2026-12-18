const paths = {
  off: 'M2 10v4m4-7v10m4-14v18m4-14v10m4-8v6m4-5v4',
  on: 'M2 9v6m4-11v16m4-12v8m4-13v18m4-15v12m4-9v6',
  play: 'M6.8 4.7a.8.8 0 0 1 1.2-.7l12 7.3a.8.8 0 0 1 0 1.4L8 20a.8.8 0 0 1-1.2-.7Z',
  pause: 'M8 5v14m8-14v14',
  down: 'M12 3v17m-7-7 7 7 7-7',
  back: 'M20 12H4m7-7-7 7 7 7',
  next: 'M4 12h16m-7-7 7 7-7 7',
  close: 'M5 5l14 14M5 19 19 5',
  chevron: 'm6 9 6 6 6-6',
  check: 'm4 13 5 5 11-12',
  minus: 'M5 12h14',
  plus: 'M5 12h14m-7-7v14',
  settings:
    'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  shrink: 'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5',
  cube: 'm12 2 9 5v10l-9 5-9-5V7Zm0 20V12m9-5-9 5-9-5m4.5-2.5 9 5',
  sun: 'M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.6 1.6M20 20l-1.6-1.6M4 20l1.6-1.6M20 4l-1.6 1.6M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  orbit: 'M6 7C0 9 0 14 7 16c9 3 21-4 11-9M6 4v5H1m11-7c-5 0-6 20 0 20s5-20 0-20Z',
  recycle: 'M3 11a9 9 0 0 1 16-4l1 2m0-5v5h-5m6 4a9 9 0 0 1-16 4l-1-2m0 5v-5h5',
}
export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg className="symbol" aria-hidden width={size} height={size} viewBox="0 0 24 24">
      <path d={paths[name]} />
    </svg>
  )
}
export function Rosette() {
  return (
    <svg
      className="rosette"
      aria-hidden
      viewBox="-52 -52 104 104"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.27"
    >
      {Array.from({ length: 18 }, (_, i) => (
        <path key={i} d="M0-9C-7-14-10-31 0-49C10-31 7-14 0-9Z" transform={'rotate(' + i * 20 + ')'} />
      ))}
    </svg>
  )
}
