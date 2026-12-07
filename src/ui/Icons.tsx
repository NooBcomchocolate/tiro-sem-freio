export type Glyph =
  | 'expand'
  | 'volume'
  | 'muted'
  | 'arrow'
  | 'sliders'
  | 'play'
  | 'pin'
  | 'keys'
  | 'chevron'
  | 'close'
  | 'mouse'
  | 'pause'
  | 'reset'
  | 'back'
  | 'jump'
const paths: Record<Glyph, React.ReactNode> = {
  expand: <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" />,
  volume: (
    <>
      <path d="M3 9h4l5-4v14l-5-4H3z" />
      <path d="M15.5 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
    </>
  ),
  muted: (
    <>
      <path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6" />
    </>
  ),
  arrow: <path d="M3 12h17m-7-7 7 7-7 7" />,
  sliders: (
    <>
      <path d="M3 6h7m4 0h7M3 12h12m4 0h2M3 18h2m4 0h12" />
      <path d="M10 3v6m5 0v6M7 15v6" />
    </>
  ),
  play: <path d="m7 4 13 8-13 8z" fill="currentColor" stroke="none" />,
  pin: (
    <>
      <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z" />
      <circle cx="12" cy="10" r="2" />
    </>
  ),
  keys: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="1" />
      <path d="M5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M7 15h10" />
    </>
  ),
  chevron: <path d="m8 4 8 8-8 8" />,
  close: <path d="m5 5 14 14m0-14L5 19" />,
  mouse: (
    <>
      <rect x="6" y="2" width="12" height="20" rx="6" />
      <path d="M12 3v6" />
    </>
  ),
  pause: <path d="M8 4v16m8-16v16" strokeWidth="3" />,
  reset: (
    <>
      <path d="M4 10a8 8 0 1 1 0 5m0-11v6h6" />
    </>
  ),
  back: <path d="M21 12H4m7-7-7 7 7 7" />,
  jump: <path d="m4 13 8-8 8 8m-16 6 8-8 8 8" />,
}
export function Icon({ name, size = 20 }: { name: Glyph; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  )
}
export function Brand() {
  return (
    <div className="brand" aria-label="TIRO SEM FREIO">
      <svg
        width="41"
        height="31"
        viewBox="0 0 44 32"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M0 28 15 3h8L8 28zm13 0L28 3h8L21 28zm13 0 11-18 4 7-7 11z" />
      </svg>
      <b>TSF</b>
      <i />
      <span>FPS ROGUELIKE</span>
    </div>
  )
}
