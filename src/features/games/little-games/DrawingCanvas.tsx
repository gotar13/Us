import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Eraser, Trash2, Undo2 } from 'lucide-react'
import { Button } from '../../../components/ui/Button'

interface Stroke {
  color: string
  width: number
  points: Array<[number, number]>
}

const PALETTE = [
  '#433d38', // warm ink
  '#bd705d', // terracotta
  '#6f9275', // sage
  '#d99b9c', // dusty rose
  '#d97706', // honey amber
  '#3b82f6', // sky blue
]

interface DrawingCanvasProps {
  topSeamDataUrl?: string
  submitLabel: string
  busy?: boolean
  height?: number
  onSubmitDrawing: (dataUrl: string) => void
}

export function DrawingCanvas({
  topSeamDataUrl,
  submitLabel,
  busy = false,
  height = 280,
  onSubmitDrawing,
}: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [color, setColor] = useState(PALETTE[0])
  const [brushWidth, setBrushWidth] = useState(5)
  const [erasing, setErasing] = useState(false)
  const activeStrokeRef = useRef<Stroke | null>(null)

  const width = 320

  function redrawAll(list: Stroke[]) {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.fillStyle = '#fffdf9'
    ctx.fillRect(0, 0, width, height)

    for (const stroke of list) {
      if (stroke.points.length === 0) continue
      ctx.strokeStyle = stroke.color
      ctx.lineWidth = stroke.width
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.beginPath()
      const [firstX, firstY] = stroke.points[0]
      ctx.moveTo(firstX, firstY)
      for (let i = 1; i < stroke.points.length; i += 1) {
        ctx.lineTo(stroke.points[i][0], stroke.points[i][1])
      }
      if (stroke.points.length === 1) {
        ctx.lineTo(firstX + 0.1, firstY + 0.1)
      }
      ctx.stroke()
    }
  }

  useEffect(() => {
    redrawAll(strokes)
  }, [strokes, height])

  function getCoords(event: PointerEvent<HTMLCanvasElement>): [number, number] {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * width
    const y = ((event.clientY - rect.top) / rect.height) * height
    return [Number(x.toFixed(1)), Number(y.toFixed(1))]
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const pt = getCoords(event)
    const nextStroke: Stroke = {
      color: erasing ? '#fffdf9' : color,
      width: erasing ? 18 : brushWidth,
      points: [pt],
    }
    activeStrokeRef.current = nextStroke
    setStrokes((prev) => [...prev, nextStroke])
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!activeStrokeRef.current) return
    event.preventDefault()
    const pt = getCoords(event)
    activeStrokeRef.current.points.push(pt)
    redrawAll(strokes)
  }

  function handlePointerUp() {
    activeStrokeRef.current = null
  }

  function exportAndSubmit() {
    const canvas = canvasRef.current
    if (!canvas) return
    onSubmitDrawing(canvas.toDataURL('image/png'))
  }

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {PALETTE.map((swatch) => (
            <button
              aria-label={`Brush color ${swatch}`}
              className={`h-7 w-7 rounded-full ring-2 transition ${
                !erasing && color === swatch ? 'scale-110 ring-accent' : 'ring-black/10'
              }`}
              key={swatch}
              onClick={() => {
                setErasing(false)
                setColor(swatch)
              }}
              style={{ backgroundColor: swatch }}
              type="button"
            />
          ))}
          <button
            aria-label="Eraser"
            className={`grid h-7 w-7 place-items-center rounded-full ring-1 ${
              erasing ? 'bg-accent text-white ring-accent' : 'bg-card text-muted ring-black/10'
            }`}
            onClick={() => setErasing((e) => !e)}
            type="button"
          >
            <Eraser className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          {[3, 6, 11].map((sz) => (
            <button
              aria-label={`Brush width ${sz}`}
              className={`grid h-7 w-7 place-items-center rounded-full ${
                !erasing && brushWidth === sz ? 'bg-accent/15 ring-1 ring-accent' : 'bg-black/[0.04] dark:bg-white/10'
              }`}
              key={sz}
              onClick={() => {
                setErasing(false)
                setBrushWidth(sz)
              }}
              type="button"
            >
              <span className="rounded-full bg-ink dark:bg-warm-100" style={{ width: sz + 2, height: sz + 2 }} />
            </button>
          ))}
          <button
            aria-label="Undo stroke"
            className="grid h-7 w-7 place-items-center rounded-full bg-black/[0.04] text-muted hover:text-ink dark:bg-white/10"
            disabled={strokes.length === 0}
            onClick={() => setStrokes((prev) => prev.slice(0, -1))}
            type="button"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            aria-label="Clear canvas"
            className="grid h-7 w-7 place-items-center rounded-full bg-black/[0.04] text-muted hover:text-red-600 dark:bg-white/10"
            disabled={strokes.length === 0}
            onClick={() => setStrokes([])}
            type="button"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Optional top connection seam from partner's panel (Exquisite Corpse) */}
      <div className="mx-auto max-w-[320px] overflow-hidden rounded-2xl border border-stone-300 bg-[#fffdf9] shadow-inner dark:border-white/15">
        {topSeamDataUrl && (
          <div className="relative h-5 w-full overflow-hidden border-b border-dashed border-terracotta/50">
            <img
              alt="Connect your lines to this seam"
              className="absolute bottom-0 left-0 w-full"
              src={topSeamDataUrl}
            />
          </div>
        )}
        <canvas
          className="block w-full touch-none"
          height={height}
          onPointerCancel={handlePointerUp}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          ref={canvasRef}
          width={width}
        />
      </div>

      <Button
        busy={busy}
        className="w-full"
        disabled={strokes.length === 0}
        onClick={exportAndSubmit}
        type="button"
      >
        {submitLabel}
      </Button>
    </div>
  )
}
