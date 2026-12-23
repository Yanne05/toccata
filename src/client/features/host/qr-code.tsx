import { useMemo } from 'react'
import { encode } from 'uqr'

/** Toujours sombre sur blanc : certains lecteurs refusent les codes inversés. */
export function QrCode({ value, className }: { value: string; className?: string }) {
  const { size, path } = useMemo(() => {
    const qr = encode(value, { ecc: 'M', border: 2 })
    let d = ''
    qr.data.forEach((row, y) => row.forEach((on, x) => on && (d += `M${x} ${y}h1v1h-1z`)))
    return { size: qr.size, path: d }
  }, [value])
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} shapeRendering="crispEdges" role="img" aria-label="QR code du lien de participation">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#14161f" />
    </svg>
  )
}
