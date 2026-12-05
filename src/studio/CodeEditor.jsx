import { useEffect, useRef } from 'react';
import { basicSetup, EditorView } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { oneDark } from '@codemirror/theme-one-dark';

function languageFor(name) {
  if (name.endsWith('.css')) return css();
  if (name.endsWith('.json')) return json();
  return javascript({ jsx: /\.[jt]sx$/.test(name), typescript: /\.tsx?$/.test(name) });
}

export default function CodeEditor({ name, source, onChange }) {
  const container = useRef(null);
  const initialText = useRef(source);
  const change = useRef(onChange);

  useEffect(() => { change.current = onChange; }, [onChange]);
  useEffect(() => {
    const editor = new EditorView({
      doc: initialText.current,
      parent: container.current,
      extensions: [
        basicSetup,
        languageFor(name),
        oneDark,
        EditorView.contentAttributes.of({
          'aria-label': `Edit ${name}`,
          spellcheck: 'false',
          autocapitalize: 'off',
          autocorrect: 'off',
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) change.current(update.state.doc.toString());
        }),
      ],
    });
    return () => editor.destroy();
  }, [name]);

  return <div ref={container} className="studio-code" />;
}
