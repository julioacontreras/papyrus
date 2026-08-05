// nspell ships no type definitions. Only the surface the spell checker uses is
// declared here.
declare module 'nspell' {
  interface NSpell {
    correct(word: string): boolean
    suggest(word: string): string[]
    add(word: string): NSpell
  }
  export default function nspell(aff: string, dic: string): NSpell
}
