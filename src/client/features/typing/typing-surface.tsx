import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { TypingClient, TypingChange } from './typing-client'

interface Word {
  start: number
  end: number
}

/** Balisage initial : une fois monté, il n'est plus jamais rendu par React. */
const Characters = memo(function Characters({ target }: { target: string[] }) {
  const nodes: React.ReactNode[] = []
  for (let i = 0; i < target.length; ) {
    const g = target[i]!
    if (g === '\n') {
      nodes.push(
        <span key={i} className="ch nl">
          ↵
        </span>,
        <br key={`${i}b`} />,
      )
      i++
    } else if (/\s/.test(g)) {
      nodes.push(
        <span key={i} className="ch">
          {g}
        </span>,
      )
      i++
    } else {
      const start = i
      while (i < target.length && !/\s/.test(target[i]!)) i++
      nodes.push(
        <span key={start} className="word">
          {target.slice(start, i).map((c, j) => (
            <span key={j} className="ch">
              {c}
            </span>
          ))}
        </span>,
      )
    }
  }
  return nodes
})

function findWords(target: string[]): Word[] {
  const words: Word[] = []
  for (let i = 0; i < target.length; i++) {
    if (/\s/.test(target[i]!)) continue
    const start = i
    while (i < target.length && !/\s/.test(target[i]!)) i++
    words.push({ start, end: i })
  }
  return words
}

/**
 * Texte de la course. Chaque frappe ne touche que les attributs des
 * caractères concernés, sans rendu React : la réactivité ne dépend pas de la
 * longueur du texte, même sur un appareil modeste.
 */
export function TypingSurface({ client }: { client: TypingClient }) {
  const viewport = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const caret = useRef<HTMLDivElement>(null)
  const { engine } = client
  const words = useMemo(() => findWords(engine.target), [engine])

  useLayoutEffect(() => {
    const root = content.current!
    const chars = [...root.querySelectorAll<HTMLElement>('.ch')]
    const wordNodes = [...root.querySelectorAll<HTMLElement>('.word')]
    const wordAt = new Int32Array(engine.target.length).fill(-1)
    words.forEach((w, n) => wordAt.fill(n, w.start, w.end))

    const paintChar = (i: number) => {
      const node = chars[i]
      if (!node) return
      const state = i < engine.cursor ? (engine.isErrorAt(i) ? 'ko' : 'ok') : i === engine.cursor ? 'now' : ''
      if (node.dataset.s !== state) node.dataset.s = state
    }
    const paintWord = (n: number) => {
      const word = words[n]
      const node = wordNodes[n]
      if (!word || !node) return
      let state = ''
      if (engine.cursor >= word.end) {
        state = 'ok'
        for (let i = word.start; i < word.end; i++) if (engine.isErrorAt(i)) state = 'ko'
      }
      if (node.dataset.done !== state) node.dataset.done = state
    }

    const place = () => {
      const node = chars[engine.cursor]
      const mark = caret.current!
      mark.hidden = !node
      const anchor = node ?? chars.at(-1)!
      const top = anchor.offsetTop
      if (node) {
        mark.style.width = `${node.offsetWidth}px`
        mark.style.height = `${node.offsetHeight}px`
        mark.style.transform = `translate(${node.offsetLeft}px, ${top}px)`
        mark.dataset.blocked = String(engine.blockedError)
      }
      // La ligne active reste au tiers supérieur, par pas d'une ligne entière.
      const line = parseFloat(getComputedStyle(root).lineHeight)
      const room = viewport.current!.clientHeight
      const visible = Math.max(1, Math.floor(room / line))
      // Aucune ligne coupée à moitié en bas du cadre.
      viewport.current!.style.clipPath = `inset(0 0 ${Math.max(0, room - visible * line)}px 0)`
      const above = Math.max(0, Math.round((top - (chars[0]?.offsetTop ?? 0)) / line) - Math.floor((visible - 1) / 3))
      root.style.transform = `translateY(${-above * line}px)`
    }

    const draw = ({ from, to }: Pick<TypingChange, 'from' | 'to'>) => {
      for (let i = from; i <= to; i++) paintChar(i)
      const first = wordAt[Math.max(0, from - 1)] ?? -1
      const last = wordAt[Math.min(to, engine.target.length - 1)] ?? -1
      const near = [first, wordAt[from] ?? -1, last].filter((n) => n >= 0)
      if (near.length) for (let n = Math.min(...near); n <= Math.max(...near); n++) paintWord(n)
      place()
    }

    draw({ from: 0, to: engine.target.length })
    words.forEach((_, n) => paintWord(n))
    const unsubscribe = client.subscribe(draw)
    const observer = new ResizeObserver(place)
    observer.observe(viewport.current!)
    void document.fonts.ready.then(() => content.current && place())
    return () => {
      unsubscribe()
      observer.disconnect()
    }
  }, [client, engine, words])

  // Le navigateur peut faire défiler le cadre pour montrer le champ natif : on le ramène en place.
  useEffect(() => {
    const el = viewport.current!
    const hold = () => void (el.scrollTop = 0)
    el.addEventListener('scroll', hold)
    return () => el.removeEventListener('scroll', hold)
  }, [])

  return (
    <div ref={viewport} className="relative h-full overflow-hidden" data-testid="typing-surface">
      <p className="sr-only" id="reference-text">
        {client.text}
      </p>
      <div
        ref={content}
        aria-hidden
        className="typing-content select-none px-1 text-[clamp(1.3rem,1.05rem+1.05vw,2.15rem)] leading-[1.85]"
      >
        <div ref={caret} className="caret" />
        <Characters target={engine.target} />
      </div>
    </div>
  )
}
