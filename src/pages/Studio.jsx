import { useEffect, useRef, useState } from 'react';
import CodeEditor from '../studio/CodeEditor.jsx';
import DesignFrame from '../studio/DesignFrame.jsx';
import { studioRequest } from '../studio/api.js';
import { FILE_LIMIT, FILE_PATH, newProject } from '../studio/project.js';
import './Studio.css';

const DRAFT_KEY = 'living-ui:studio:v1';

function loadDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
    if (Object.hasOwn(draft?.files ?? {}, 'package.json')) return draft;
  } catch {
    // Local storage is optional for the editor.
  }
  return newProject;
}

export default function Studio({ onPublished }) {
  const [project, setProject] = useState(loadDraft);
  const [selected, setSelected] = useState(project.entry);
  const [newFile, setNewFile] = useState('');
  const [key, setKey] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);
  const [published, setPublished] = useState(null);
  const [stored, setStored] = useState(true);
  const [requestId, setRequestId] = useState(0);
  const requestRef = useRef(null);
  const previewPanel = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(project));
      setStored(true);
    } catch {
      setStored(false);
    }
  }, [project]);

  useEffect(() => () => requestRef.current?.abort(), []);

  const source = project.files[selected] ?? '';
  const isStale = preview && preview.files !== project.files;
  const update = (field, value) => setProject((previous) => ({ ...previous, [field]: value }));

  function addFile(event) {
    event.preventDefault();
    const name = newFile.trim();
    if (!FILE_PATH.test(name) || name.length > 120) {
      setNotice({ error: true, text: 'Use a relative path such as components/Card.jsx, helpers.ts, style.css or data.json.' });
      return;
    }
    if (Object.hasOwn(project.files, name)) {
      setNotice({ error: true, text: 'That file already exists.' });
      return;
    }
    if (Object.keys(project.files).length >= FILE_LIMIT) {
      setNotice({ error: true, text: 'This project already has 24 files.' });
      return;
    }
    update('files', { ...project.files, [name]: '' });
    setSelected(name);
    setNewFile('');
    setNotice(null);
  }

  function removeFile() {
    const files = { ...project.files };
    delete files[selected];
    update('files', files);
    setSelected(project.entry);
  }

  async function run(intent) {
    if (requestRef.current) return;
    const publishing = intent === 'publish';
    const request = new AbortController();
    requestRef.current = request;
    setBusy(intent);
    setNotice(null);
    setPublished(null);
    try {
      const data = await studioRequest({ action: intent }, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(publishing && key.trim() ? { Authorization: `Bearer ${key.trim()}` } : {}),
        },
        body: JSON.stringify(project),
        signal: request.signal,
      });
      if (publishing) {
        onPublished(data.design);
        setPublished(data);
        setKey('');
      } else {
        setRequestId((id) => id + 1);
        setPreview({ bundle: data, files: project.files, entry: project.entry });
        setNotice({ text: 'Preview compiled.' });
        if (window.matchMedia('(max-width: 960px)').matches) {
          previewPanel.current?.scrollIntoView({ block: 'start' });
        }
      }
    } catch (error) {
      if (!request.signal.aborted) setNotice({ error: true, text: error.message });
    } finally {
      requestRef.current = null;
      if (!request.signal.aborted) setBusy('');
    }
  }

  return (
    <main className="studio-shell">
      <header className="studio-top">
        <a className="nav-back-pill" href="#/">← Collection</a>
        <span className="studio-draft">{stored ? 'Draft saved on this device' : 'Draft is stored in this tab only'}</span>
      </header>
      <div className="studio-intro">
        <div>
          <h1>Design Studio</h1>
          <p>Build an interactive page, preview your changes, and publish it to the collection.</p>
        </div>
        <div className="studio-actions">
          <button className="studio-button" onClick={() => run('preview')} disabled={Boolean(busy)}>
            {busy === 'preview' ? 'Compiling…' : 'Save & preview'}
          </button>
          <button className="studio-button studio-primary" onClick={() => run('publish')} disabled={Boolean(busy)}>
            {busy === 'publish' ? 'Testing & publishing…' : 'Save & submit'}
          </button>
        </div>
      </div>

      <div className="studio-feedback" aria-live="polite">
        {notice && <pre className={notice.error ? 'studio-error' : 'studio-success'}>{notice.text}</pre>}
        {published && <p className="studio-success">
          {published.duplicate ? 'This version is already published.' : 'Published to the collection.'}
          {' '}<a href={`#/design/${published.design.id}`}>Open design</a>
          {published.commitUrl && <> · <a href={published.commitUrl} target="_blank" rel="noreferrer">View commit</a></>}
        </p>}
      </div>

      <div className="studio-workspace">
        <aside className="studio-files" aria-label="Project files">
          <h2>Files</h2>
          <ul>
            {Object.keys(project.files).map((file) => (
              <li key={file}>
                <button type="button" className={selected === file ? 'is-selected' : ''}
                  aria-current={selected === file ? 'true' : undefined} onClick={() => setSelected(file)}>
                  <span aria-hidden="true">{file.endsWith('.css') ? '#' : file.endsWith('.json') ? '{}' : '›'}</span>
                  {file}
                </button>
              </li>
            ))}
          </ul>
          <form className="studio-new-file" onSubmit={addFile}>
            <label htmlFor="new-file">New file</label>
            <div>
              <input id="new-file" placeholder="helpers.js" value={newFile} maxLength={120} onChange={(e) => setNewFile(e.target.value)} />
              <button type="submit" className="studio-button" aria-label="Add file">+</button>
            </div>
          </form>
          <label className="studio-entry">
            Entry point
            <select value={project.entry} onChange={(e) => update('entry', e.target.value)}>
              {Object.keys(project.files).filter((file) => /\.(?:jsx?|tsx?)$/.test(file)).map((file) => <option key={file}>{file}</option>)}
            </select>
          </label>
        </aside>

        <section className="studio-editor" aria-label="Code editor">
          <div className="studio-panel-bar">
            <h2>{selected}</h2>
            {selected !== project.entry && selected !== 'package.json' &&
              <button className="studio-text-button" onClick={removeFile}>Delete file</button>}
          </div>
          <CodeEditor key={selected} name={selected} source={source}
            onChange={(content) => setProject((previous) => ({
              ...previous, files: { ...previous.files, [selected]: content },
            }))} />
          {selected === 'package.json' && <p className="studio-inline-help">
            Add browser-compatible npm packages to <code>dependencies</code> with exact versions, for example <code>"canvas-confetti": "1.9.3"</code>.
          </p>}
        </section>

        <section ref={previewPanel} className="studio-preview" aria-label="Design preview">
          <div className="studio-panel-bar">
            <h2>Preview</h2>
            <span>{(isStale || (preview && preview.entry !== project.entry)) ? 'Changes pending' : preview ? 'Sandboxed' : 'Ready to compile'}</span>
          </div>
          {preview ? <DesignFrame key={requestId} bundle={preview.bundle} title="Studio preview" />
            : <div className="studio-preview-empty">
              <div aria-hidden="true">▷</div>
              <p>Compile your project to try it here.</p>
              <button className="studio-button" onClick={() => run('preview')} disabled={Boolean(busy)}>Run preview</button>
            </div>}
        </section>
      </div>

      <section className="studio-settings" aria-label="Publishing settings">
        <div>
          <h2>Gallery card</h2>
          <div className="studio-fields">
            <label>Title <input value={project.title} maxLength={80} onChange={(e) => update('title', e.target.value)} /></label>
            <label>Category <input value={project.category} maxLength={32} onChange={(e) => update('category', e.target.value)} /></label>
            <label className="studio-wide">Description <textarea rows={2} value={project.description} maxLength={240} onChange={(e) => update('description', e.target.value)} /></label>
            <label className="studio-wide">Tags, comma-separated <input value={project.tags} maxLength={180} onChange={(e) => update('tags', e.target.value)} /></label>
          </div>
        </div>
        <div>
          <h2>Publish checks</h2>
          <p>The test opens your page, checks for visible content, and clicks the first visible button or the selector you enter.</p>
          <div className="studio-fields">
            <label>Click selector <input placeholder="button" value={project.action} maxLength={180} onChange={(e) => update('action', e.target.value)} /></label>
            <label>Text revealed after click <input placeholder="Optional" value={project.expected} maxLength={180} onChange={(e) => update('expected', e.target.value)} /></label>
            <label className="studio-wide">Contributor key <input type="password" value={key} autoComplete="off" onChange={(e) => setKey(e.target.value)} /></label>
          </div>
        </div>
      </section>
    </main>
  );
}
