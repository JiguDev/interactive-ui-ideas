import { useEffect, useRef, useState } from 'react';
import CodeEditor from '../studio/CodeEditor.jsx';
import DesignFrame from '../studio/DesignFrame.jsx';
import { studioRequest } from '../studio/api.js';
import { designRevision } from '../studio/designIds.js';
import { loadEditableDesign } from '../studio/designSource.js';
import { FILE_LIMIT, FILE_PATH, newProject } from '../studio/project.js';
import './Studio.css';

const DRAFT_KEY = 'living-ui:studio:v1';
const NO_DIAGNOSTICS = [];

function openFile(project) {
  return Object.hasOwn(project.files, project.preferredFile) ? project.preferredFile : project.entry;
}

function loadDraft(draftKey, initialProject) {
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey));
    if (draft?.files && Object.hasOwn(draft.files, draft.entry)) return draft;
  } catch {
    // Local storage is optional for the editor.
  }
  return initialProject;
}

export default function Studio({ design, onPublished }) {
  const [initialProject, setInitialProject] = useState(design ? null : newProject);
  const [loadError, setLoadError] = useState('');
  const revision = design && designRevision(design);
  useEffect(() => {
    if (!design) return;
    const request = new AbortController();
    loadEditableDesign(design, request.signal).then((project) => {
      if (!request.signal.aborted) {
        setInitialProject(project);
        setLoadError('');
      }
    }).catch((error) => {
      if (!request.signal.aborted) setLoadError(error.message);
    });
    return () => request.abort();
  }, [design?.id, revision]);

  if (!initialProject) return <main className="studio-shell">
    <a className="nav-back-pill" href="#/">← Collection</a>
    {loadError ? <p role="alert">{loadError}</p> : <p role="status">Loading design source…</p>}
  </main>;

  return <StudioEditor onPublished={onPublished} design={design} initialProject={initialProject} />;
}

function StudioEditor({ onPublished, design, initialProject }) {
  const draftKey = design ? `${DRAFT_KEY}:${design.id}` : DRAFT_KEY;
  const [project, setProject] = useState(() => loadDraft(draftKey, initialProject));
  const [selected, setSelected] = useState(() => openFile(project));
  const [newFile, setNewFile] = useState('');
  const [key, setKey] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(null);
  const [problemToOpen, setProblemToOpen] = useState(null);
  const [published, setPublished] = useState(null);
  const [stored, setStored] = useState(true);
  const [requestId, setRequestId] = useState(0);
  const [editorReset, setEditorReset] = useState(0);
  const requestRef = useRef(null);
  const previewPanel = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(draftKey, JSON.stringify(project));
      setStored(true);
    } catch {
      setStored(false);
    }
  }, [draftKey, project]);

  useEffect(() => () => requestRef.current?.abort(), []);

  const source = project.files[selected] ?? '';
  const isStale = preview && preview.files !== project.files;
  const latestRevision = published ? designRevision(published.design) : initialProject.baseRevision;
  const outdated = design && project.baseRevision !== latestRevision;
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
    setProblemToOpen(null);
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
        body: JSON.stringify({
          ...project,
          ...(publishing && design ? { edit: { id: design.id, revision: project.baseRevision } } : {}),
        }),
        signal: request.signal,
      });
      if (publishing) {
        if (design) setProject((draft) => ({ ...draft, baseRevision: designRevision(data.design) }));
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
      if (!request.signal.aborted) setNotice({
        error: true, text: error.message, diagnostics: error.diagnostics, files: project.files,
      });
    } finally {
      requestRef.current = null;
      if (!request.signal.aborted) setBusy('');
    }
  }

  const diagnostics = notice?.files === project.files ? notice.diagnostics ?? NO_DIAGNOSTICS : NO_DIAGNOSTICS;

  return (
    <main className="studio-shell">
      <header className="studio-top">
        <a className="nav-back-pill" href="#/">← Collection</a>
        <span className="studio-draft">{stored ? 'Draft saved on this device' : 'Draft is stored in this tab only'}</span>
      </header>
      <div className="studio-intro">
        <div>
          <h1>Design Studio</h1>
          <p>{design ? `Editing ${design.title}` : 'Build an interactive page, preview your changes, and publish it to the collection.'}</p>
        </div>
        <div className="studio-actions">
          <button className="studio-button" onClick={() => run('preview')} disabled={Boolean(busy)}>
            {busy === 'preview' ? 'Compiling…' : 'Save & preview'}
          </button>
          <button className="studio-button studio-primary" onClick={() => run('publish')} disabled={Boolean(busy) || outdated}>
            {busy === 'publish' ? 'Testing & publishing…' : design ? 'Save update' : 'Save & submit'}
          </button>
        </div>
      </div>

      {outdated && <div className="studio-feedback">
        <p className="studio-error">A newer version was published. Your local draft is still available.</p>
        <button className="studio-button" type="button" onClick={() => {
          setProject(initialProject);
          setSelected(openFile(initialProject));
          setEditorReset((value) => value + 1);
          setPreview(null);
          setNotice(null);
          setProblemToOpen(null);
        }}>Discard draft and load published version</button>
      </div>}
      <div className="studio-feedback" aria-live="polite">
        {notice && <pre className={notice.error ? 'studio-error' : 'studio-success'}>{notice.text}</pre>}
        {diagnostics.length > 0 && <div className="studio-problems" aria-label="Compiler error locations">
          {diagnostics.map((problem, index) => (
            <button key={index} className="studio-button" type="button"
              onClick={() => { setSelected(problem.file); setProblemToOpen({ ...problem }); }}>
              {problem.file}:{problem.line}:{problem.column + 1}
            </button>
          ))}
        </div>}
        {published && <p className="studio-success">
          {published.duplicate ? 'This version is already published.' : design ? 'Design updated in the collection.' : 'Published to the collection.'}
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
          <CodeEditor key={editorReset} name={selected} source={source} files={project.files}
            diagnostics={diagnostics} problemToOpen={problemToOpen}
            onPreview={() => run('preview')}
            onChange={(filename, content) => {
              setProblemToOpen(null);
              setProject((previous) => ({ ...previous, files: { ...previous.files, [filename]: content } }));
            }} />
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
