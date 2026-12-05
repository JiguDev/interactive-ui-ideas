import { useLayoutEffect, useRef } from 'react';
import { basicSetup, EditorView } from 'codemirror';
import { autocompletion, acceptCompletion, startCompletion } from '@codemirror/autocomplete';
import { selectGroupLeft, selectGroupRight } from '@codemirror/commands';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { lintGutter, setDiagnostics } from '@codemirror/lint';
import { EditorState, Prec } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import { keymap } from '@codemirror/view';
import { editorCompletions } from './completions.js';

function languageFor(name) {
  if (name.endsWith('.css')) return css();
  if (name.endsWith('.json')) return json();
  return javascript({ jsx: /\.[jt]sx$/.test(name), typescript: /\.tsx?$/.test(name) });
}

function problemRange(doc, problem) {
  const line = doc.line(Math.min(problem.line, doc.lines));
  const column = Math.min(problem.column, line.length);
  const from = line.from + column;
  return { from, to: Math.min(line.to, from + Math.max(1, problem.length)) };
}

export default function CodeEditor({ name, source, files, onChange, onPreview, diagnostics, problemToOpen }) {
  const container = useRef(null);
  const viewRef = useRef(null);
  const opened = useRef(null);
  const states = useRef(new Map());
  const latest = useRef({ files, onChange, onPreview });

  useLayoutEffect(() => {
    const view = new EditorView({ parent: container.current });
    viewRef.current = view;
    return () => {
      opened.current = null;
      viewRef.current = null;
      view.destroy();
    };
  }, []);

  useLayoutEffect(() => {
    latest.current = { files, onChange, onPreview };
    const view = viewRef.current;
    if (opened.current === name) return;

    if (opened.current && Object.hasOwn(files, opened.current)) {
      states.current.set(opened.current, {
        state: view.state,
        scrollTop: view.scrollDOM.scrollTop,
        scrollLeft: view.scrollDOM.scrollLeft,
      });
    }
    for (const filename of states.current.keys()) {
      if (!Object.hasOwn(files, filename)) states.current.delete(filename);
    }

    const cached = states.current.get(name);
    const restore = cached?.state.doc.toString() === source ? cached : null;
    const completion = editorCompletions(name, () => latest.current.files);
    const state = restore?.state ?? EditorState.create({
      doc: source,
      extensions: [
        basicSetup,
        languageFor(name),
        oneDark,
        lintGutter(),
        autocompletion({ maxRenderedOptions: 12, interactionDelay: 0 }),
        EditorState.languageData.of(() => [{ autocomplete: completion }]),
        Prec.highest(keymap.of([
          { key: 'Ctrl-Shift-ArrowLeft', run: selectGroupLeft, preventDefault: true },
          { key: 'Ctrl-Shift-ArrowRight', run: selectGroupRight, preventDefault: true },
          { key: 'Alt-/', run: startCompletion },
          { key: 'Tab', run: acceptCompletion },
          { key: 'Mod-s', preventDefault: true, run: () => { latest.current.onPreview(); return true; } },
        ])),
        EditorView.contentAttributes.of({
          'aria-label': `Edit ${name}`,
          spellcheck: 'false',
          autocapitalize: 'off',
          autocorrect: 'off',
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) latest.current.onChange(name, update.state.doc.toString());
        }),
      ],
    });
    opened.current = name;
    view.setState(state);
    view.scrollDOM.scrollTop = restore?.scrollTop ?? 0;
    view.scrollDOM.scrollLeft = restore?.scrollLeft ?? 0;
  }, [files, name, source, onChange, onPreview]);

  useLayoutEffect(() => {
    const view = viewRef.current;
    view.dispatch(setDiagnostics(view.state, diagnostics.filter(({ file }) => file === name).map((problem) => ({
      ...problemRange(view.state.doc, problem), severity: 'error', message: problem.message,
    }))));
  }, [diagnostics, name]);

  useLayoutEffect(() => {
    if (problemToOpen?.file !== name) return;
    const view = viewRef.current;
    const { from } = problemRange(view.state.doc, problemToOpen);
    view.dispatch({ selection: { anchor: from }, scrollIntoView: true });
    view.focus();
  }, [name, problemToOpen]);

  return <div ref={container} className="studio-code" />;
}
