import { splitGraphemes } from '@shared/text'

export interface KeyboardActions {
  insert: (grapheme: string) => void
  backspace: (count: number) => void
  /** Remplace les derniers caractères : correction automatique ou accent composé. */
  replace: (count: number, graphemes: string[]) => void
  deleteWord: () => void
}

/**
 * Le champ natif contient en permanence ce repère : les claviers mobiles
 * n'émettent « effacer » que s'il reste quelque chose à effacer.
 */
const SENTINEL = '--------'
const BLOCKED = new Set(['insertFromPaste', 'insertFromDrop', 'insertFromYank', 'insertFromPasteAsQuotation', 'historyUndo', 'historyRedo'])
/** Les claviers Android composent chaque mot : il faut lire la composition au fil de l'eau. */
const LIVE_COMPOSITION = /Android/i.test(navigator.userAgent)

/**
 * Traduit les événements d'un <textarea> en opérations de frappe.
 *
 * - Clavier physique : `beforeinput` donne le caractère produit, quelle que
 *   soit la disposition (AZERTY, QWERTY...). Aucun code de touche n'est lu.
 * - Touches mortes et méthodes de saisie : le résultat est lu à la fin de la
 *   composition, « ^ » puis « e » ne compte donc que pour « ê ».
 * - Clavier Android : la différence entre deux états du champ donne les
 *   caractères ajoutés ou effacés.
 */
export function attachKeyboard(area: HTMLTextAreaElement, actions: KeyboardActions): () => void {
  let known = SENTINEL
  let composing = false
  const abort = new AbortController()
  const { signal } = abort

  const reset = () => {
    known = SENTINEL
    area.value = SENTINEL
    area.setSelectionRange(SENTINEL.length, SENTINEL.length)
  }

  const readDifference = () => {
    const before = splitGraphemes(known)
    const after = splitGraphemes(area.value.normalize('NFC'))
    let same = 0
    while (same < before.length && same < after.length && before[same] === after[same]) same++
    if (before.length > same) actions.replace(before.length - same, after.slice(same))
    else after.slice(same).forEach(actions.insert)
    known = area.value.normalize('NFC')
  }

  area.addEventListener(
    'beforeinput',
    (e) => {
      if (BLOCKED.has(e.inputType)) return e.preventDefault()
      if (composing || e.isComposing || !e.cancelable) return
      switch (e.inputType) {
        case 'insertText':
          if (e.data === null) return
          e.preventDefault()
          return splitGraphemes(e.data.normalize('NFC')).forEach(actions.insert)
        case 'insertLineBreak':
        case 'insertParagraph':
          e.preventDefault()
          return actions.insert('\n')
        case 'deleteContentBackward':
          e.preventDefault()
          return actions.backspace(1)
        case 'deleteWordBackward':
        case 'deleteSoftLineBackward':
        case 'deleteHardLineBackward':
          e.preventDefault()
          return actions.deleteWord()
        case 'deleteContentForward':
        case 'deleteWordForward':
          return e.preventDefault()
      }
    },
    { signal },
  )
  area.addEventListener(
    'input',
    () => {
      if (composing && !LIVE_COMPOSITION) return
      readDifference()
      if (!composing) reset()
    },
    { signal },
  )
  area.addEventListener('compositionstart', () => void (composing = true), { signal })
  area.addEventListener(
    'compositionend',
    () => {
      composing = false
      readDifference()
      reset()
    },
    { signal },
  )
  for (const type of ['paste', 'copy', 'cut', 'drop', 'dragstart', 'contextmenu'])
    area.addEventListener(type, (e) => e.preventDefault(), { signal })
  area.addEventListener(
    'keydown',
    (e) => {
      // Tabulation et flèches ne servent à rien ici et feraient perdre le fil. Échap rend la main.
      if (e.key === 'Tab' || e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') e.preventDefault()
      else if (e.key === 'Escape') area.blur()
    },
    { signal },
  )
  area.addEventListener('focus', reset, { signal })
  reset()
  return () => abort.abort()
}
