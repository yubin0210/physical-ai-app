import { useEffect, useRef } from 'react'
import { EditorView, basicSetup } from 'codemirror'
import { Decoration, keymap } from '@codemirror/view'
import { indentWithTab } from '@codemirror/commands'
import { python, pythonLanguage } from '@codemirror/lang-python'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { StateEffect, StateField } from '@codemirror/state'
import { api } from './programs'
import type { CompletionContext } from '@codemirror/autocomplete'

const style = HighlightStyle.define([
  { tag: tags.keyword, color: '#d49eff' },
  { tag: [tags.string, tags.special(tags.string)], color: '#b1e79b' },
  { tag: tags.number, color: '#ffc17b' },
  { tag: tags.comment, color: '#8795a2', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.propertyName], color: '#76d7ff' },
  { tag: [tags.className, tags.typeName], color: '#70e7c1' },
])
const mark = StateEffect.define<number>()
const errors = StateField.define({
  create: () => Decoration.none,
  update: (prev, tr) => {
    for (const effect of tr.effects)
      if (effect.is(mark)) {
        const line = effect.value
        if (!line || line > tr.state.doc.lines) return Decoration.none
        return Decoration.set([
          Decoration.line({ class: 'fault8' }).range(tr.state.doc.line(line).from),
        ])
      }
    return tr.docChanged ? Decoration.none : prev
  },
  provide: (f) => EditorView.decorations.from(f),
})
const rewardApi = [
  ['progress()', '목표 접근량'],
  ['duration()', '이동 시간'],
  ['collided()', '충돌 여부'],
  ['picked_up()', '상자 수령'],
  ['reached_goal()', '배송 완료'],
  ['action()', '이동 방향'],
  ['front()', '센서 거리'],
]
function complete(context: CompletionContext, reward = false, policy = false, control = false) {
  if (control) {
    const ref = context.matchBefore(/obs\.\w*/)
    if (!ref) return null
    return {
      from: ref.from,
      options: [
        'error',
        'distance',
        'cross',
        'vector',
        'speed',
        'angle',
        'x',
        'z',
        'time',
        'tick',
        'dt',
        'cargo',
        'rays',
        'left',
        'front',
        'right',
        'goal',
        'index',
        'waypoints',
        'body',
      ].map((k) => ({ label: 'obs.' + k, type: 'property' })),
    }
  }
  if (policy) {
    const ref = context.matchBefore(/(?:obs|s\.state|s\.next)\.\w*/)
    if (!ref) return null
    const prefix = ref.text.slice(0, ref.text.lastIndexOf('.') + 1)
    return {
      from: ref.from,
      options: [
        'cell',
        'x',
        'z',
        'dx',
        'dz',
        'cargo',
        'dir',
        'ranges',
        'left',
        'front',
        'right',
      ].map((k) => ({ label: prefix + k, type: 'property' })),
    }
  }
  const token = context.matchBefore(/robot\.[\w.]*/)
  if (!token) return null
  return {
    from: token.from,
    options: (reward ? rewardApi : api).map(([name, detail]) => ({
      label: 'robot.' + name,
      detail,
      type: 'method',
    })),
  }
}
type Props = {
  text: string
  line: number
  change: (text: string) => void
  run: () => void
  reward?: boolean
  policy?: boolean
  control?: boolean
}
export function Editor(props: Props) {
  const parent = useRef<HTMLDivElement>(null),
    editor = useRef<EditorView | null>(null)
  const latest = useRef(props)
  latest.current = props
  useEffect(() => {
    const view = new EditorView({
      parent: parent.current!,
      doc: latest.current.text,
      extensions: [
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              latest.current.run()
              return true
            },
          },
          indentWithTab,
        ]),
        basicSetup,
        python(),
        pythonLanguage.data.of({
          autocomplete: (ctx: CompletionContext) =>
            complete(ctx, latest.current.reward, latest.current.policy, latest.current.control),
        }),
        errors,
        EditorView.contentAttributes.of({ 'aria-label': 'Python 코드', spellcheck: 'false' }),
        EditorView.theme({}, { dark: true }),
        syntaxHighlighting(style),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) latest.current.change(u.state.doc.toString())
        }),
      ],
    })
    editor.current = view
    return () => view.destroy()
  }, [])
  useEffect(() => {
    const v = editor.current!
    if (props.text !== v.state.doc.toString())
      v.dispatch({
        changes: { from: 0, to: v.state.doc.length, insert: props.text },
        selection: { anchor: 0 },
        scrollIntoView: true,
      })
  }, [props.text])
  useEffect(() => {
    const v = editor.current!
    const line = props.line > 0 && props.line <= v.state.doc.lines ? props.line : 0
    v.dispatch({
      effects: line
        ? [mark.of(line), EditorView.scrollIntoView(v.state.doc.line(line).from)]
        : mark.of(0),
    })
  }, [props.line])
  return <div className="editor8" ref={parent} />
}
