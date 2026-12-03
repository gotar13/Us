import { useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { Minus, Plus, RotateCcw } from 'lucide-react'
import type { MemoryPlace, PlaceStatus } from '../../lib/database.types'
import { greatCircleArcPath, haversineKm, projectToMap, unprojectFromMap } from './utils'

// Clean equirectangular world landmass silhouettes (viewBox 0 0 1000 500)
// Projection: x = ((lng + 180) / 360) * 1000, y = ((90 - lat) / 180) * 500
const LAND_PATHS = [
  // North America
  'M 42 74 L 68 58 L 106 54 L 142 62 L 164 56 L 198 62 L 228 54 L 266 58 L 296 74 L 314 96 L 332 114 L 318 134 L 296 146 L 282 162 L 268 176 L 262 194 L 246 196 L 236 184 L 218 190 L 222 206 L 234 218 L 246 226 L 258 232 L 266 238 L 258 242 L 244 234 L 226 222 L 204 202 L 188 182 L 176 164 L 164 148 L 154 128 L 136 112 L 116 98 L 88 94 L 60 88 Z',
  // Greenland
  'M 340 24 L 378 18 L 418 22 L 434 38 L 420 56 L 396 72 L 374 84 L 354 78 L 344 58 L 336 40 Z',
  // Cuba / Caribbean hint
  'M 264 190 L 288 192 L 294 198 L 272 198 Z',
  // South America
  'M 278 228 L 306 226 L 336 242 L 366 254 L 398 268 L 404 286 L 392 308 L 374 334 L 352 360 L 332 384 L 316 404 L 304 408 L 298 394 L 298 366 L 294 334 L 286 302 L 274 278 L 268 256 Z',
  // Iceland
  'M 432 66 L 452 64 L 456 72 L 436 74 Z',
  // UK & Ireland
  'M 476 92 L 488 86 L 494 98 L 496 112 L 482 114 L 474 104 Z',
  // Continental Europe + Scandinavia
  'M 472 138 L 486 122 L 502 116 L 516 106 L 522 92 L 518 76 L 534 62 L 558 54 L 580 58 L 588 74 L 574 88 L 564 98 L 578 104 L 594 102 L 602 116 L 594 134 L 574 140 L 560 144 L 548 150 L 536 144 L 528 150 L 518 142 L 506 144 L 494 148 L 478 150 Z',
  // Africa
  'M 468 158 L 496 154 L 530 160 L 564 166 L 594 170 L 608 190 L 626 218 L 642 224 L 634 248 L 614 274 L 606 304 L 590 332 L 568 350 L 548 346 L 538 322 L 526 292 L 518 262 L 498 250 L 472 246 L 452 230 L 450 202 L 458 176 Z',
  // Madagascar
  'M 626 298 L 636 292 L 640 314 L 632 326 L 624 316 Z',
  // Asia + Middle East + India + SE Asia
  'M 588 72 L 626 60 L 678 52 L 742 52 L 808 58 L 872 68 L 924 76 L 954 88 L 934 106 L 902 116 L 874 132 L 856 150 L 842 174 L 826 192 L 808 206 L 792 226 L 778 232 L 770 212 L 754 202 L 736 202 L 722 226 L 708 234 L 696 208 L 680 192 L 660 184 L 642 198 L 624 204 L 608 184 L 596 164 L 580 156 L 596 140 L 604 120 L 594 100 Z',
  // Sri Lanka
  'M 720 236 L 726 238 L 724 246 L 718 244 Z',
  // Japan
  'M 880 128 L 892 120 L 898 134 L 890 150 L 878 156 L 874 146 Z',
  // Philippines
  'M 836 204 L 846 208 L 848 226 L 838 228 L 832 214 Z',
  // Indonesia (Sumatra, Java, Borneo, Sulawesi)
  'M 772 246 L 796 262 L 826 270 L 848 272 L 844 278 L 814 276 L 788 266 L 766 250 Z',
  'M 812 242 L 832 240 L 838 258 L 820 260 L 810 250 Z',
  'M 862 256 L 896 262 L 908 274 L 882 274 L 860 264 Z',
  // Australia
  'M 816 306 L 848 296 L 884 294 L 916 308 L 930 336 L 918 364 L 892 374 L 862 368 L 834 362 L 814 348 L 812 326 Z',
  // Tasmania
  'M 898 380 L 908 380 L 906 390 L 898 388 Z',
  // New Zealand
  'M 954 366 L 966 360 L 968 376 L 954 394 L 944 390 L 950 376 Z',
]

export const statusColors: Record<PlaceStatus, { fill: string; ring: string; label: string; badge: string }> = {
  visited: {
    fill: '#bd705d',
    ring: 'rgba(189, 112, 93, 0.28)',
    label: 'Visited',
    badge: 'bg-terracotta/15 text-terracotta',
  },
  home: {
    fill: '#6f9275',
    ring: 'rgba(111, 146, 117, 0.28)',
    label: 'Our cities',
    badge: 'bg-sage/20 text-sage',
  },
  dream: {
    fill: '#c77c86',
    ring: 'rgba(199, 124, 134, 0.28)',
    label: 'Someday',
    badge: 'bg-rose/25 text-terracotta dark:text-rose',
  },
}

interface WorldMapProps {
  places: MemoryPlace[]
  selectedPlaceId?: string | null
  onSelectPlace?: (place: MemoryPlace) => void
  pickerCoords?: { latitude: number; longitude: number } | null
  onPickCoords?: (coords: { latitude: number; longitude: number }) => void
  compact?: boolean
  preview?: boolean
}

export function WorldMap({
  places,
  selectedPlaceId,
  onSelectPlace,
  pickerCoords,
  onPickCoords,
  compact = false,
  preview = false,
}: WorldMapProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null)

  const homePlaces = places.filter((p) => p.status === 'home')
  const hasHomeArc = !pickerCoords && homePlaces.length >= 2
  const homeArcPath = hasHomeArc
    ? greatCircleArcPath(
        homePlaces[0].latitude,
        homePlaces[0].longitude,
        homePlaces[1].latitude,
        homePlaces[1].longitude,
      )
    : ''
  const homeDistanceKm = hasHomeArc
    ? Math.round(
        haversineKm(
          homePlaces[0].latitude,
          homePlaces[0].longitude,
          homePlaces[1].latitude,
          homePlaces[1].longitude,
        ),
      )
    : null

  const viewWidth = 1000 / zoom
  const viewHeight = 500 / zoom
  const viewX = Math.max(0, Math.min(1000 - viewWidth, (1000 - viewWidth) / 2 + pan.x))
  const viewY = Math.max(0, Math.min(500 - viewHeight, (500 - viewHeight) / 2 + pan.y))

  function updateZoom(nextZoom: number) {
    const clamped = Math.max(1, Math.min(4, nextZoom))
    setZoom(clamped)
    if (clamped === 1) {
      setPan({ x: 0, y: 0 })
    }
  }

  function handlePointerDown(event: PointerEvent<SVGSVGElement>) {
    if (zoom <= 1 && !onPickCoords) return
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      origX: pan.x,
      origY: pan.y,
      moved: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    if (!dragRef.current || zoom <= 1) return
    const svg = svgRef.current
    if (!svg) return
    const rect = svg.getBoundingClientRect()
    const dxPx = event.clientX - dragRef.current.startX
    const dyPx = event.clientY - dragRef.current.startY
    if (Math.abs(dxPx) > 4 || Math.abs(dyPx) > 4) {
      dragRef.current.moved = true
    }
    const dxSvg = (dxPx / rect.width) * viewWidth
    const dySvg = (dyPx / rect.height) * viewHeight
    const maxPanX = (1000 - viewWidth) / 2
    const maxPanY = (500 - viewHeight) / 2
    setPan({
      x: Math.max(-maxPanX, Math.min(maxPanX, dragRef.current.origX - dxSvg)),
      y: Math.max(-maxPanY, Math.min(maxPanY, dragRef.current.origY - dySvg)),
    })
  }

  function handlePointerUp() {
    dragRef.current = null
  }

  function handleSvgClick(event: MouseEvent<SVGSVGElement>) {
    if (!onPickCoords || !svgRef.current) return
    if (dragRef.current?.moved) return
    const rect = svgRef.current.getBoundingClientRect()
    const relX = (event.clientX - rect.left) / rect.width
    const relY = (event.clientY - rect.top) / rect.height
    const mapX = viewX + relX * viewWidth
    const mapY = viewY + relY * viewHeight
    onPickCoords(unprojectFromMap(mapX, mapY))
  }

  const pinScale = 1 / Math.sqrt(zoom)
  const pickedPoint = pickerCoords ? projectToMap(pickerCoords.latitude, pickerCoords.longitude) : null

  return (
    <div className="relative overflow-hidden rounded-2xl border border-black/5 bg-[#efe7da] dark:border-white/10 dark:bg-[#2c2630]">
      <svg
        aria-label={onPickCoords ? 'Tap anywhere on the map to place a pin' : 'Your shared places map'}
        className={`block w-full select-none ${compact ? 'aspect-[2/1]' : 'aspect-[16/10] sm:aspect-[2/1]'} ${
          onPickCoords ? 'cursor-crosshair' : zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
        onClick={handleSvgClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        ref={svgRef}
        viewBox={`${viewX} ${viewY} ${viewWidth} ${viewHeight}`}
      >
        {/* Subtle graticule lines */}
        <g className="stroke-ink/[0.06] dark:stroke-white/[0.06]" strokeWidth={0.8 * pinScale}>
          {[125, 250, 375].map((y) => (
            <line key={`lat-${y}`} x1={0} x2={1000} y1={y} y2={y} />
          ))}
          {[166.7, 333.3, 500, 666.7, 833.3].map((x) => (
            <line key={`lng-${x}`} x1={x} x2={x} y1={0} y2={500} />
          ))}
        </g>

        {/* Continents */}
        <g className="fill-[#d8cbb9] stroke-[#c4b49f] dark:fill-[#463d4a] dark:stroke-[#5a4f5f]" strokeLinejoin="round" strokeWidth={0.9 * pinScale}>
          {LAND_PATHS.map((d, index) => (
            <path d={d} key={index} />
          ))}
        </g>

        {/* Great-circle arc between home cities */}
        {homeArcPath && (
          <path
            d={homeArcPath}
            fill="none"
            stroke="#bd705d"
            strokeDasharray={`${5 * pinScale} ${4 * pinScale}`}
            strokeLinecap="round"
            strokeOpacity={0.75}
            strokeWidth={2 * pinScale}
          />
        )}

        {/* Saved Place Pins */}
        {places.map((place) => {
          const { x, y } = projectToMap(place.latitude, place.longitude)
          const style = statusColors[place.status] ?? statusColors.visited
          const isSelected = place.id === selectedPlaceId
          return (
            <g
              className="cursor-pointer"
              key={place.id}
              onClick={(event) => {
                if (onPickCoords) return
                event.stopPropagation()
                onSelectPlace?.(place)
              }}
              transform={`translate(${x}, ${y}) scale(${pinScale})`}
            >
              {isSelected && <circle cx={0} cy={0} fill={style.ring} r={16} />}
              <circle
                cx={0}
                cy={0}
                fill={style.fill}
                r={isSelected ? 7.5 : 5.8}
                stroke="#fffdf9"
                strokeWidth={2}
              />
              {isSelected && (
                <g transform="translate(0, -14)">
                  <rect
                    fill="#433d38"
                    height={20}
                    rx={10}
                    width={Math.min(180, Math.max(64, place.name.length * 7.2 + 20))}
                    x={-Math.min(180, Math.max(64, place.name.length * 7.2 + 20)) / 2}
                    y={-18}
                  />
                  <text
                    fill="#fffdf9"
                    fontSize={10.5}
                    fontWeight={600}
                    textAnchor="middle"
                    y={-4.5}
                  >
                    {place.name.length > 22 ? `${place.name.slice(0, 21)}…` : place.name}
                  </text>
                </g>
              )}
            </g>
          )
        })}

        {/* Picker Pin */}
        {pickedPoint && (
          <g transform={`translate(${pickedPoint.x}, ${pickedPoint.y}) scale(${pinScale})`}>
            <circle cx={0} cy={0} fill="rgba(189, 112, 93, 0.25)" r={16} />
            <circle cx={0} cy={0} fill="#bd705d" r={7} stroke="#fffdf9" strokeWidth={2.5} />
          </g>
        )}
      </svg>

      {/* Distance Badge for Home Cities */}
      {homeDistanceKm !== null && (
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 max-w-[calc(100%-1.25rem)] truncate rounded-full bg-card/90 px-3 py-1 text-[11px] font-semibold text-ink shadow-sm ring-1 ring-black/5 backdrop-blur-sm dark:text-warm-100 dark:ring-white/10">
          {homeDistanceKm.toLocaleString()} km apart — one heart ♡
        </div>
      )}

      {/* Zoom Controls */}
      {!preview && (
        <div className="absolute right-2.5 top-2.5 flex flex-col gap-1">
          <button
            aria-label="Zoom in"
            className="grid h-8 w-8 place-items-center rounded-xl bg-card/90 text-ink shadow-sm ring-1 ring-black/5 backdrop-blur-sm transition hover:bg-card dark:text-warm-100 dark:ring-white/10"
            onClick={() => updateZoom(zoom + 0.6)}
            type="button"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            aria-label="Zoom out"
            className="grid h-8 w-8 place-items-center rounded-xl bg-card/90 text-ink shadow-sm ring-1 ring-black/5 backdrop-blur-sm transition hover:bg-card disabled:opacity-40 dark:text-warm-100 dark:ring-white/10"
            disabled={zoom <= 1}
            onClick={() => updateZoom(zoom - 0.6)}
            type="button"
          >
            <Minus className="h-4 w-4" />
          </button>
          {zoom > 1 && (
            <button
              aria-label="Reset map view"
              className="grid h-8 w-8 place-items-center rounded-xl bg-card/90 text-ink shadow-sm ring-1 ring-black/5 backdrop-blur-sm transition hover:bg-card dark:text-warm-100 dark:ring-white/10"
              onClick={() => updateZoom(1)}
              type="button"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
