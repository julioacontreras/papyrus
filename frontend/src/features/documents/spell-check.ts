import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { EditorState } from '@tiptap/pm/state'
import type { Node as PmNode } from '@tiptap/pm/model'

/**
 * English spell checking for the document body.
 *
 * The browser's native `spellcheck` attribute is not enough here: Chrome only
 * checks text the user is actively editing, so words typed earlier in the
 * session — and the entire document after a reload — are never flagged. This
 * plugin runs a real Hunspell dictionary over the whole document instead, and
 * paints its own decorations.
 */

/** Pause after the last keystroke before re-checking the document. */
const DEBOUNCE_MS = 600

/** Below this length the dictionary produces more noise than signal. */
const MIN_WORD_LENGTH = 3

/** The design calls for a compact popover, not a full corrections list. */
const MAX_SUGGESTIONS = 2

const WORD = /[A-Za-z][A-Za-z'’]*/g

/** Words the user chose to ignore live per document, under this key prefix. */
const IGNORED_KEY_PREFIX = 'papyrus:ignored-words:'

/** A misspelling the user clicked, with the corrections offered for it. */
export interface ActiveMisspelling {
  from: number
  to: number
  word: string
  suggestions: string[]
}

interface SpellCheckState {
  decorations: DecorationSet
  active: ActiveMisspelling | null
}

export const spellCheckKey = new PluginKey<SpellCheckState>('spellCheck')

export interface SpellCheckOptions {
  /**
   * Scopes the ignored-word list. Ignoring "Papyrus" in one document should not
   * silence it everywhere, so the list is stored per document; without an id
   * (a scratch editor, tests) ignoring is simply unavailable.
   */
  documentId: string | null
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    spellCheck: {
      /** Stops flagging `word` in this document, now and after a reload. */
      ignoreSpelling: (word: string) => ReturnType
    }
  }
}

/** Reads the clicked misspelling, if any, out of the editor state. */
export function activeMisspelling(state: EditorState): ActiveMisspelling | null {
  return spellCheckKey.getState(state)?.active ?? null
}

// Ignoring is per word, not per occurrence or per casing: flagging "Wrods"
// again after the user ignored "wrods" would read as the feature not working.
function ignoreKey(word: string) {
  return normalize(word).toLowerCase()
}

/** The words ignored in a document. Empty when storage is unavailable. */
export function ignoredWords(documentId: string | null): Set<string> {
  if (!documentId) return new Set()
  try {
    const raw = localStorage.getItem(IGNORED_KEY_PREFIX + documentId)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((entry): entry is string => typeof entry === 'string'))
  } catch {
    // Corrupt JSON, or storage blocked (private mode, disabled cookies) —
    // spell checking still works, it just can't remember the exclusions.
    return new Set()
  }
}

function rememberIgnoredWord(documentId: string, word: string) {
  const words = ignoredWords(documentId)
  words.add(ignoreKey(word))
  try {
    localStorage.setItem(IGNORED_KEY_PREFIX + documentId, JSON.stringify([...words]))
  } catch {
    // Nothing to recover from a full or blocked quota; the in-session removal
    // below still takes effect.
  }
}

type Checker = { correct(word: string): boolean; suggest(word: string): string[] }

// The dictionary is ~540KB, so it is code-split into its own chunk and fetched
// once per session on the first check rather than shipped in the main bundle.
let checkerPromise: Promise<Checker> | null = null
// Kept alongside the promise so click handling, which has to answer
// synchronously, can reach the dictionary without awaiting it.
let loadedChecker: Checker | null = null

function loadChecker(): Promise<Checker> {
  checkerPromise ??= (async () => {
    const [{ default: nspell }, aff, dic] = await Promise.all([
      import('nspell'),
      import('dictionary-en-files/index.aff?raw'),
      import('dictionary-en-files/index.dic?raw'),
    ])
    loadedChecker = nspell(aff.default, dic.default)
    return loadedChecker
  })()
  return checkerPromise
}

// Hunspell dictionaries store straight apostrophes, but editors produce
// typographic ones — otherwise every "don't" would come back misspelled.
function normalize(word: string) {
  return word.replace(/’/g, "'")
}

function findMisspellings(
  doc: PmNode,
  checker: Checker,
  ignored: Set<string>,
): DecorationSet {
  const decorations: Decoration[] = []

  doc.descendants((node, pos) => {
    // Code blocks are not prose — identifiers would be flagged wholesale.
    if (node.type.spec.code) return false
    if (!node.isText || !node.text) return undefined
    if (node.marks.some((mark) => mark.type.spec.code)) return undefined

    for (const match of node.text.matchAll(WORD)) {
      const word = normalize(match[0])
      if (word.length < MIN_WORD_LENGTH) continue
      if (ignored.has(word.toLowerCase())) continue
      if (checker.correct(word)) continue
      // A sentence-opening capital is not itself an error.
      if (checker.correct(word.toLowerCase())) continue

      const from = pos + match.index
      decorations.push(
        Decoration.inline(from, from + match[0].length, { class: 'spell-error' }),
      )
    }
    return undefined
  })

  return DecorationSet.create(doc, decorations)
}

export const SpellCheck = Extension.create<SpellCheckOptions>({
  name: 'spellCheck',

  addOptions() {
    return { documentId: null }
  },

  addCommands() {
    return {
      ignoreSpelling:
        (word: string) =>
        ({ state, dispatch }) => {
          const { documentId } = this.options
          if (!documentId) return false

          // Guarded so a `can()` probe stays free of side effects.
          if (dispatch) {
            rememberIgnoredWord(documentId, word)
            // Drop the word's marks now rather than waiting for the next
            // debounced pass, which would leave it underlined for a beat.
            const key = ignoreKey(word)
            const kept = spellCheckKey
              .getState(state)!
              .decorations.find()
              .filter(({ from, to }) => ignoreKey(state.doc.textBetween(from, to)) !== key)
              .map(({ from, to }) =>
                Decoration.inline(from, to, { class: 'spell-error' }),
              )
            dispatch(
              state.tr
                .setMeta(spellCheckKey, {
                  decorations: DecorationSet.create(state.doc, kept),
                  active: null,
                })
                .setMeta('addToHistory', false),
            )
          }
          return true
        },
    }
  },

  addProseMirrorPlugins() {
    const { documentId } = this.options

    return [
      new Plugin<SpellCheckState>({
        key: spellCheckKey,
        state: {
          init: () => ({ decorations: DecorationSet.empty, active: null }),
          apply(tr, value) {
            const meta = tr.getMeta(spellCheckKey) as Partial<SpellCheckState> | undefined
            if (meta) return { ...value, ...meta }
            if (!tr.docChanged) return value
            return {
              // Between checks, keep the existing marks pinned to their words
              // as the user types ahead of them.
              decorations: value.decorations.map(tr.mapping, tr.doc),
              // Any edit invalidates the popover: the word under it has either
              // been corrected or moved.
              active: null,
            }
          },
        },
        props: {
          decorations: (state) => spellCheckKey.getState(state)?.decorations,

          handleClick(view, pos) {
            const { decorations } = spellCheckKey.getState(view.state)!
            const [hit] = decorations.find(pos, pos)
            const checker = loadedChecker

            if (!hit || !checker) {
              // Clicking anywhere else dismisses an open popover.
              if (spellCheckKey.getState(view.state)!.active) {
                view.dispatch(view.state.tr.setMeta(spellCheckKey, { active: null }))
              }
              return false
            }

            const word = view.state.doc.textBetween(hit.from, hit.to)
            const active: ActiveMisspelling = {
              from: hit.from,
              to: hit.to,
              word,
              suggestions: checker.suggest(normalize(word)).slice(0, MAX_SUGGESTIONS),
            }
            view.dispatch(view.state.tr.setMeta(spellCheckKey, { active }))
            // Let ProseMirror place the caret as usual.
            return false
          },
        },
        view(view) {
          let timer: ReturnType<typeof setTimeout> | undefined
          let destroyed = false
          // Guards against a slow dictionary load resolving after a newer run
          // has already been scheduled.
          let runId = 0

          async function check() {
            const id = ++runId
            const checker = await loadChecker().catch(() => null)
            if (!checker || destroyed || id !== runId) return
            view.dispatch(
              view.state.tr
                .setMeta(spellCheckKey, {
                  // Re-read on every pass so a word ignored since the last one
                  // stays gone.
                  decorations: findMisspellings(
                    view.state.doc,
                    checker,
                    ignoredWords(documentId),
                  ),
                })
                // Decorations are not an edit: they must not land in the undo
                // stack, and must not look like a change worth autosaving.
                .setMeta('addToHistory', false),
            )
          }

          function schedule() {
            clearTimeout(timer)
            timer = setTimeout(check, DEBOUNCE_MS)
          }

          // Checks the content loaded from the server, not just what is typed.
          schedule()

          return {
            update(_view, prevState) {
              if (!prevState.doc.eq(view.state.doc)) schedule()
            },
            destroy() {
              destroyed = true
              clearTimeout(timer)
            },
          }
        },
      }),
    ]
  },
})
