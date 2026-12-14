import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, PointerEvent as ReactPointerEvent } from 'react'
import './App.css'

type CalendarEvent = {
  id: string
  title: string
  start: number
  end: number
  createdAt: number
}

type EventDraft = Omit<CalendarEvent, 'id' | 'createdAt'> & { id?: string }
type StoredCalendar = Record<string, CalendarEvent[]>
type ColorSelection = number | 'white'
type AppStyle = CSSProperties & {
  '--panel-opacity': number
  '--font-scale': number
  '--theme-ink': string
  '--theme-line': string
  '--theme-grid': string
  '--theme-subgrid': string
}

const STORAGE_KEY = 'dayline-events'
const OPACITY_KEY = 'dayline-background-opacity'
const LEGACY_OPACITY_KEY = 'dayline-opacity'
const FONT_SCALE_KEY = 'dayline-font-scale'
const COLOR_KEY = 'dayline-color-selection'
const POSITION_LOCK_KEY = 'dayline-position-locked'
const HOUR_HEIGHT = 56
const DAY_MINUTES = 24 * 60
const MIN_FONT_SCALE = 80
const MAX_FONT_SCALE = 140
const EVENT_COLORS = ['coral', 'blue', 'green', 'violet', 'amber']

function todayKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function readCalendar(): { calendar: StoredCalendar; error: string | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { calendar: {}, error: null }
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('日程数据格式不正确')
    }

    const calendar: StoredCalendar = {}
    for (const [date, value] of Object.entries(parsed)) {
      if (!Array.isArray(value)) continue
      calendar[date] = value.filter(
        (item): item is CalendarEvent =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          Number.isFinite(item.start) &&
          Number.isFinite(item.end) &&
          item.start >= 0 &&
          item.end <= DAY_MINUTES &&
          item.end > item.start &&
          Number.isFinite(item.createdAt),
      )
    }
    return { calendar, error: null }
  } catch (error) {
    console.error('无法读取本地日程：', error)
    return { calendar: {}, error: '读取本地日程失败，当前更改可能无法保存。' }
  }
}

function formatTime(minutes: number) {
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function parseTime(value: string) {
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

function formatDateHeading(dateKey: string) {
  const date = new Date(`${dateKey}T12:00:00`)
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(date)
}

function formatInputDate(dateKey: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(`${dateKey}T12:00:00`))
}

function shiftDate(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T12:00:00`)
  date.setDate(date.getDate() + days)
  return todayKey(date)
}

function eventColor(id: string) {
  const hash = [...id].reduce((value, char) => value + char.charCodeAt(0), 0)
  return EVENT_COLORS[hash % EVENT_COLORS.length]
}

function Icon({
  name,
  size = 16,
}: {
  name: 'left' | 'right' | 'pin' | 'opacity' | 'close' | 'minus' | 'plus' | 'trash' | 'calendar' | 'palette' | 'lock' | 'unlock'
  size?: number
}) {
  const paths = {
    left: <path d="m15 18-6-6 6-6" />,
    right: <path d="m9 18 6-6-6-6" />,
    pin: <><path d="m16 3 5 5-4 1-4 4-1 5-2-2-4 4" /><path d="m8 8 8 8" /></>,
    opacity: <><path d="M12 3.5a8.5 8.5 0 0 0 0 17Z" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="8.5" /></>,
    close: <path d="m18 6-12 12M6 6l12 12" />,
    minus: <path d="M5 12h14" />,
    plus: <path d="M12 5v14m-7-7h14" />,
    trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6" /><path d="M10 11v5m4-5v5" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></>,
    palette: <><path d="M12 3a9 9 0 1 0 0 18h1.2a1.8 1.8 0 0 0 1.3-3.1 1.7 1.7 0 0 1 1.2-2.9H18a3 3 0 0 0 3-3c0-5-4-9-9-9Z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10" cy="7.5" r="1" /><circle cx="15" cy="8" r="1" /><circle cx="17" cy="11.5" r="1" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    unlock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0" /></>,
  }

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

function EventDialog({
  draft,
  onClose,
  onSave,
  onDelete,
}: {
  draft: EventDraft
  onClose: () => void
  onSave: (event: EventDraft) => void
  onDelete: (id: string) => void
}) {
  const [title, setTitle] = useState(draft.title)
  const [start, setStart] = useState(formatTime(draft.start))
  const [end, setEnd] = useState(formatTime(draft.end))
  const [error, setError] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const startMinutes = parseTime(start)
    const endMinutes = parseTime(end)
    if (!title.trim()) {
      setError('请填写日程标题。')
      return
    }
    if (
      !Number.isFinite(startMinutes) ||
      !Number.isFinite(endMinutes) ||
      startMinutes < 0 ||
      endMinutes > DAY_MINUTES ||
      endMinutes <= startMinutes
    ) {
      setError('结束时间需要晚于开始时间，并且在当天范围内。')
      return
    }
    onSave({ ...draft, title: title.trim(), start: startMinutes, end: endMinutes })
  }

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <form className="event-dialog" onSubmit={submit}>
        <div className="dialog-heading">
          <div>
            <span className="eyebrow">{draft.id ? 'EDIT EVENT' : 'NEW EVENT'}</span>
            <h2>{draft.id ? '编辑日程' : '安排一段时间'}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="关闭" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <label className="field-label" htmlFor="event-title">日程内容</label>
        <input
          autoFocus
          id="event-title"
          className="text-input"
          placeholder="例如：专注工作、午餐、散步"
          value={title}
          maxLength={60}
          onChange={(event) => setTitle(event.target.value)}
        />
        <div className="time-fields">
          <label>
            <span className="field-label">开始</span>
            <input className="text-input time-input" type="time" step={900} value={start} onChange={(event) => setStart(event.target.value)} />
          </label>
          <span className="time-separator">—</span>
          <label>
            <span className="field-label">结束</span>
            <input className="text-input time-input" type="time" step={900} value={end} onChange={(event) => setEnd(event.target.value)} />
          </label>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          {draft.id && (
            <button className="delete-button" type="button" onClick={() => onDelete(draft.id!)}>
              <Icon name="trash" size={15} /> 删除
            </button>
          )}
          <div className="dialog-actions-right">
            <button className="secondary-button" type="button" onClick={onClose}>取消</button>
            <button className="primary-button" type="submit">保存日程</button>
          </div>
        </div>
      </form>
    </div>
  )
}

function App() {
  const initialStorage = useMemo(() => readCalendar(), [])
  const [calendar, setCalendar] = useState(initialStorage.calendar)
  const [storageError, setStorageError] = useState(initialStorage.error)
  const [selectedDate, setSelectedDate] = useState(todayKey)
  const [now, setNow] = useState(() => new Date())
  const [opacity, setOpacity] = useState(() => {
    const saved = localStorage.getItem(OPACITY_KEY)
    if (saved !== null) {
      const value = Number(saved)
      if (Number.isFinite(value) && value >= 0 && value <= 100) return value
    }
    const legacy = Number(localStorage.getItem(LEGACY_OPACITY_KEY))
    return Number.isFinite(legacy) && legacy >= 0.65 && legacy <= 1
      ? Math.round(legacy * 100)
      : 94
  })
  const [fontScale, setFontScale] = useState(() => {
    const saved = Number(localStorage.getItem(FONT_SCALE_KEY))
    return Number.isFinite(saved) && saved >= MIN_FONT_SCALE && saved <= MAX_FONT_SCALE
      ? saved
      : 100
  })
  const [colorSelection, setColorSelection] = useState<ColorSelection>(() => {
    const saved = localStorage.getItem(COLOR_KEY)
    if (saved === 'white') return 'white'
    const hue = Number(saved)
    return saved !== null && Number.isInteger(hue) && hue >= 0 && hue < 360 ? hue : 135
  })
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false)
  const [isPositionLocked, setIsPositionLocked] = useState(
    () => localStorage.getItem(POSITION_LOCK_KEY) === 'true',
  )
  const [isPinned, setIsPinned] = useState(false)
  const [dialog, setDialog] = useState<EventDraft | null>(null)
  const [selection, setSelection] = useState<{ start: number; end: number } | null>(null)
  const timelineRef = useRef<HTMLDivElement>(null)
  const dateActionsRef = useRef<HTMLDivElement>(null)
  const colorWheelRef = useRef<HTMLDivElement>(null)
  const dragStartRef = useRef<number | null>(null)
  const eventDragRef = useRef<{ startY: number; didDrag: boolean } | null>(null)
  const suppressEventClickRef = useRef(false)
  const hasInitialScroll = useRef(false)
  const events = calendar[selectedDate] ?? []
  const isToday = selectedDate === todayKey(now)
  const currentMinute = now.getHours() * 60 + now.getMinutes()

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!isToday || hasInitialScroll.current) return
    const scrollContainer = timelineRef.current?.parentElement?.parentElement
    if (scrollContainer) {
      scrollContainer.scrollTop = Math.max(0, now.getHours() - 3) * HOUR_HEIGHT
      hasInitialScroll.current = true
    }
  }, [isToday, now])

  useEffect(() => {
    try {
      localStorage.setItem(OPACITY_KEY, String(opacity))
    } catch (error) {
      console.error('无法保存透明度设置：', error)
    }
  }, [opacity])

  useEffect(() => {
    try {
      localStorage.setItem(FONT_SCALE_KEY, String(fontScale))
    } catch (error) {
      console.error('无法保存字体大小设置：', error)
    }
  }, [fontScale])

  useEffect(() => {
    try {
      localStorage.setItem(COLOR_KEY, String(colorSelection))
    } catch (error) {
      console.error('无法保存文字颜色设置：', error)
    }
  }, [colorSelection])

  useEffect(() => {
    try {
      localStorage.setItem(POSITION_LOCK_KEY, String(isPositionLocked))
    } catch (error) {
      console.error('无法保存窗口固定设置：', error)
    }
  }, [isPositionLocked])

  useEffect(() => {
    if (!isColorPickerOpen) return
    function closePickerOnOutsidePointer(event: PointerEvent) {
      if (event.target instanceof Node && !dateActionsRef.current?.contains(event.target)) {
        setIsColorPickerOpen(false)
      }
    }
    document.addEventListener('pointerdown', closePickerOnOutsidePointer)
    return () => document.removeEventListener('pointerdown', closePickerOnOutsidePointer)
  }, [isColorPickerOpen])

  function adjustFontScale(amount: number) {
    setFontScale((current) => Math.max(
      MIN_FONT_SCALE,
      Math.min(MAX_FONT_SCALE, current + amount),
    ))
  }

  function eventClassName(event: CalendarEvent) {
    const compact = event.end - event.start <= 45 ? ' schedule-event-compact' : ''
    return `schedule-event event-${eventColor(event.id)}${compact}`
  }

  function selectColorFromPointer(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left - rect.width / 2
    const y = event.clientY - rect.top - rect.height / 2
    const radius = Math.hypot(x, y)
    if (radius < rect.width * 0.3) {
      setColorSelection('white')
      return
    }
    if (radius > rect.width / 2) return
    const hue = Math.round((Math.atan2(y, x) * 180 / Math.PI + 90 + 360) % 360)
    setColorSelection(hue)
  }

  function appStyle(): AppStyle {
    const theme = colorSelection === 'white'
      ? {
          ink: '#fff',
          line: '#fff',
          grid: 'rgba(255, 255, 255, 0.2)',
          subgrid: 'rgba(255, 255, 255, 0.08)',
        }
      : {
          ink: `hsl(${colorSelection}, 36%, 23%)`,
          line: `hsl(${colorSelection}, 34%, 40%)`,
          grid: `hsla(${colorSelection}, 28%, 35%, 0.17)`,
          subgrid: `hsla(${colorSelection}, 28%, 35%, 0.07)`,
        }
    return {
      '--panel-opacity': opacity / 100,
      '--font-scale': fontScale / 100,
      '--theme-ink': theme.ink,
      '--theme-line': theme.line,
      '--theme-grid': theme.grid,
      '--theme-subgrid': theme.subgrid,
    }
  }

  function colorWheelMarkerStyle(): CSSProperties {
    if (colorSelection === 'white') return { left: '50%', top: '50%' }
    const angle = colorSelection * Math.PI / 180
    return {
      left: `${50 + Math.sin(angle) * 40.5}%`,
      top: `${50 - Math.cos(angle) * 40.5}%`,
    }
  }

  function updateEvents(nextEvents: CalendarEvent[]) {
    const nextCalendar = { ...calendar, [selectedDate]: nextEvents }
    setCalendar(nextCalendar)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextCalendar))
      setStorageError(null)
    } catch (error) {
      console.error('无法保存本地日程：', error)
      setStorageError('保存日程失败，请检查设备存储空间。')
    }
  }

  function minuteAt(clientY: number) {
    const rect = timelineRef.current?.getBoundingClientRect()
    if (!rect) return 0
    const raw = Math.max(0, Math.min(DAY_MINUTES, ((clientY - rect.top) / rect.height) * DAY_MINUTES))
    return Math.max(0, Math.min(DAY_MINUTES, Math.round(raw / 15) * 15))
  }

  function finishSelection(clientY: number) {
    if (dragStartRef.current === null) return
    const eventDrag = eventDragRef.current
    if (eventDrag && !eventDrag.didDrag) {
      dragStartRef.current = null
      eventDragRef.current = null
      setSelection(null)
      return
    }
    const startAt = dragStartRef.current
    const endAt = minuteAt(clientY)
    const start = Math.min(startAt, endAt)
    const end = Math.max(startAt, endAt)
    const normalizedStart = start === end ? Math.min(start, DAY_MINUTES - 15) : start
    const normalizedEnd = start === end ? normalizedStart + 15 : end
    dragStartRef.current = null
    eventDragRef.current = null
    suppressEventClickRef.current = Boolean(eventDrag)
    setSelection(null)
    setDialog({ start: normalizedStart, end: normalizedEnd, title: '' })
  }

  function saveEvent(draft: EventDraft) {
    const updated: CalendarEvent = draft.id
      ? { ...draft, id: draft.id, createdAt: events.find((item) => item.id === draft.id)?.createdAt ?? Date.now() }
      : { ...draft, id: crypto.randomUUID(), createdAt: Date.now() }
    updateEvents(draft.id
      ? events.map((item) => item.id === draft.id ? updated : item)
      : [...events, updated])
    setDialog(null)
  }

  function deleteEvent(id: string) {
    updateEvents(events.filter((event) => event.id !== id))
    setDialog(null)
  }

  async function togglePin() {
    const next = !isPinned
    try {
      await window.desktop?.setAlwaysOnTop(next)
      setIsPinned(next)
    } catch (error) {
      console.error('无法切换窗口置顶状态：', error)
    }
  }

  const currentTimeLabel = useMemo(
    () => new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(now),
    [now],
  )

  return (
    <main
      className={`app-shell${isPositionLocked ? ' is-position-locked' : ''}`}
      style={appStyle()}
    >
      <header className="window-bar">
        <div className="brand-lockup">
          <span className="brand-mark"><span /></span>
          <span>DAYLINE <span className="brand-separator">/</span> 今日时间</span>
        </div>
        <div className="window-controls">
          <button className="window-control" type="button" aria-label="最小化" onClick={() => window.desktop?.minimize()}><Icon name="minus" size={14} /></button>
          <button
            className="window-control position-lock-control"
            type="button"
            aria-label={isPositionLocked ? '解除窗口位置固定' : '固定窗口位置'}
            aria-pressed={isPositionLocked}
            title={isPositionLocked ? '解除窗口位置固定' : '固定窗口位置'}
            onClick={() => setIsPositionLocked((locked) => !locked)}
          >
            <Icon name={isPositionLocked ? 'lock' : 'unlock'} size={14} />
          </button>
          <button className="window-control close-control" type="button" aria-label="关闭" onClick={() => window.desktop?.close()}><Icon name="close" size={14} /></button>
        </div>
      </header>

      <section className="top-panel">
        <div className="date-row">
          <div className="date-display">
            <div className="date-controls">
              <button className="icon-button date-arrow" type="button" aria-label="前一天" onClick={() => setSelectedDate((date) => shiftDate(date, -1))}><Icon name="left" /></button>
              <button className="icon-button date-arrow" type="button" aria-label="后一天" onClick={() => setSelectedDate((date) => shiftDate(date, 1))}><Icon name="right" /></button>
            </div>
            <span className="date-label">
              {formatDateHeading(selectedDate)}<span className="date-separator">·</span>{formatInputDate(selectedDate)}
            </span>
          </div>
          <div className="date-actions" ref={dateActionsRef}>
            <button
              className="pin-icon-button"
              type="button"
              aria-label={isPinned ? '取消窗口置顶' : '窗口置顶'}
              aria-pressed={isPinned}
              title={isPinned ? '取消窗口置顶' : '窗口置顶'}
              onClick={togglePin}
            >
              <Icon name="pin" size={15} />
            </button>
            <button
              className="palette-icon-button"
              type="button"
              aria-label="选择文字和时间轴颜色"
              aria-expanded={isColorPickerOpen}
              title="选择文字和时间轴颜色"
              onClick={() => setIsColorPickerOpen((open) => !open)}
            >
              <Icon name="palette" size={15} />
            </button>
            <div className="font-size-control" role="group" aria-label="字体大小">
              <button
                className="font-size-button"
                type="button"
                aria-label="减小字体"
                title="减小字体"
                disabled={fontScale <= MIN_FONT_SCALE}
                onClick={() => adjustFontScale(-10)}
              >
                A−
              </button>
              <button
                className="font-size-button"
                type="button"
                aria-label="增大字体"
                title="增大字体"
                disabled={fontScale >= MAX_FONT_SCALE}
                onClick={() => adjustFontScale(10)}
              >
                A+
              </button>
            </div>
            <div className="opacity-control" title="窗口透明度">
              <span className="opacity-icon"><Icon name="opacity" size={14} /></span>
              <input
                aria-label="窗口底色透明度"
                type="range"
                min="0"
                max="100"
                value={opacity}
                style={{ '--range-progress': `${opacity}%` } as CSSProperties}
                onChange={(event) => setOpacity(Number(event.target.value))}
              />
              <span className="opacity-value">{opacity}%</span>
            </div>
            <div className="color-picker-popover" hidden={!isColorPickerOpen}>
              <p className="color-picker-title">文字与时间轴颜色</p>
              <div
                ref={colorWheelRef}
                className="color-wheel"
                role="slider"
                aria-label="色环选择颜色"
                aria-valuemin={0}
                aria-valuemax={359}
                aria-valuenow={colorSelection === 'white' ? 0 : colorSelection}
                aria-valuetext={colorSelection === 'white' ? '白色' : `色相 ${colorSelection} 度`}
                tabIndex={0}
                onPointerDown={(event) => {
                  if (event.button !== 0) return
                  event.currentTarget.setPointerCapture(event.pointerId)
                  selectColorFromPointer(event)
                }}
                onPointerMove={(event) => {
                  if (event.buttons & 1) selectColorFromPointer(event)
                }}
                onKeyDown={(event) => {
                  if (!['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'].includes(event.key)) return
                  event.preventDefault()
                  const currentHue = colorSelection === 'white' ? 135 : colorSelection
                  const direction = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : -1
                  setColorSelection((currentHue + direction + 360) % 360)
                }}
              >
                <span
                  className={`color-wheel-marker${colorSelection === 'white' ? ' is-center' : ''}`}
                  style={colorWheelMarkerStyle()}
                />
              </div>
              <p className="selected-color">
                {colorSelection === 'white' ? '白色' : `色相 ${colorSelection}°`}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="timeline-section">
        <div className="timeline-heading">
          <div className="timeline-title">
            <span className="section-index">01</span>
            <div>
              <h2>今天的时间</h2>
              <p>拖动时间轴，快速安排一段日程</p>
            </div>
          </div>
          {isToday ? (
            <div className="now-chip"><span className="live-dot" /> 现在 {currentTimeLabel}</div>
          ) : (
            <button className="today-button" type="button" onClick={() => setSelectedDate(todayKey())}>回到今天</button>
          )}
        </div>

        <div className="timeline-scroll">
          <div className="timeline-layout">
            <div className="hour-labels" aria-hidden="true">
              {Array.from({ length: 25 }, (_, hour) => (
                <span key={hour} className="hour-label" style={{ top: `${hour * HOUR_HEIGHT}px` }}>
                  {String(hour).padStart(2, '0')}<span>:00</span>
                </span>
              ))}
            </div>
            <div
              ref={timelineRef}
              className="timeline-track"
              onPointerDown={(event) => {
                if (event.button !== 0) return
                const startedOnEvent = Boolean((event.target as HTMLElement).closest('.schedule-event'))
                const start = Math.min(minuteAt(event.clientY), DAY_MINUTES - 15)
                dragStartRef.current = start
                eventDragRef.current = startedOnEvent ? { startY: event.clientY, didDrag: false } : null
                setSelection({ start, end: start + 15 })
                if (!startedOnEvent) event.currentTarget.setPointerCapture(event.pointerId)
              }}
              onPointerMove={(event) => {
                if (dragStartRef.current === null) return
                if (eventDragRef.current && !eventDragRef.current.didDrag && Math.abs(event.clientY - eventDragRef.current.startY) > 4) {
                  eventDragRef.current.didDrag = true
                }
                const current = minuteAt(event.clientY)
                const start = Math.min(dragStartRef.current, current)
                const end = Math.max(dragStartRef.current, current)
                setSelection({ start, end: start === end ? start + 15 : end })
              }}
              onPointerUp={(event) => finishSelection(event.clientY)}
              onPointerCancel={() => {
                dragStartRef.current = null
                eventDragRef.current = null
                setSelection(null)
              }}
            >
              <div className="timeline-grid" />
              {events.map((event, index) => (
                <button
                  type="button"
                  key={event.id}
                  data-event-id={event.id}
                  className={eventClassName(event)}
                  style={{
                    top: `${(event.start / DAY_MINUTES) * 100}%`,
                    height: `${((event.end - event.start) / DAY_MINUTES) * 100}%`,
                    zIndex: 2 + index,
                  }}
                  onPointerDown={(pointerEvent) => {
                    if (pointerEvent.button === 0) pointerEvent.currentTarget.setPointerCapture(pointerEvent.pointerId)
                  }}
                  onClick={(clickEvent) => {
                    if (suppressEventClickRef.current) {
                      suppressEventClickRef.current = false
                      clickEvent.preventDefault()
                      return
                    }
                    setDialog({ ...event })
                  }}
                  title={`${formatTime(event.start)}–${formatTime(event.end)} ${event.title}`}
                >
                  <span className="event-time">{formatTime(event.start)} — {formatTime(event.end)}</span>
                  <span className="event-title">{event.title}</span>
                </button>
              ))}
              {selection && (
                <div
                  className="selection-block"
                  style={{
                    top: `${(selection.start / DAY_MINUTES) * 100}%`,
                    height: `${((selection.end - selection.start) / DAY_MINUTES) * 100}%`,
                  }}
                >
                  <span>{formatTime(selection.start)} — {formatTime(selection.end)}</span>
                </div>
              )}
              {isToday && (
                <div className="current-time-marker" style={{ top: `${(currentMinute / DAY_MINUTES) * 100}%` }}>
                  <span className="current-time-dot" />
                  <span className="current-time-line" />
                  <span className="current-time-label">{currentTimeLabel}</span>
                </div>
              )}
            </div>
          </div>
          <div className="timeline-footnote"><span>+</span> 在空白处按住并拖动，选择时间</div>
        </div>
      </section>

      <footer className="app-footer">
        <span><Icon name="calendar" size={14} /> 日程仅保存在这台设备</span>
        <span>{events.length} 项安排</span>
      </footer>
      {storageError && <p className="storage-warning" role="alert">{storageError}</p>}
      {dialog && (
        <EventDialog
          key={dialog.id ?? 'new'}
          draft={dialog}
          onClose={() => setDialog(null)}
          onSave={saveEvent}
          onDelete={deleteEvent}
        />
      )}
    </main>
  )
}

export default App
