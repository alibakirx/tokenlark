export type Source = 'codex' | 'claude'
export interface Report {
  mode: 'local' | 'demo'
  generatedAt: string
  days: 1 | 7
  sources: {id: Source; status: 'ok'|'missing'|'partial'|'error'; skipped: number}[]
  rows: {date:string; source:Source; project:string; model:string; tokens:number}[]
}
