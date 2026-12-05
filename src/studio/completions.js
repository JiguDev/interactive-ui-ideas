import { CompletionContext } from '@codemirror/autocomplete';
import { cssCompletionSource, cssLanguage } from '@codemirror/lang-css';
import { htmlCompletionSource, htmlLanguage } from '@codemirror/lang-html';
import { localCompletionSource } from '@codemirror/lang-javascript';
import { syntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';

const jsxTagNodes = ['JSXOpenTag', 'JSXSelfClosingTag', 'JSXCloseTag'];
const importNodes = ['ImportDeclaration', 'ExportDeclaration', 'DynamicImport'];
const reactAttributes = ['className', 'htmlFor', 'onClick', 'onChange', 'onInput', 'onSubmit', 'onKeyDown',
  'onPointerDown', 'ref', 'key', 'defaultValue', 'defaultChecked', 'tabIndex'];
const attributeAliases = {
  class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly', maxlength: 'maxLength',
  minlength: 'minLength', autofocus: 'autoFocus', srcset: 'srcSet', autocomplete: 'autoComplete',
};

function nearest(node, names) {
  while (node && !names.includes(node.name)) node = node.parent;
  return node;
}

function probe(source, language, doc) {
  const state = EditorState.create({ doc, extensions: language });
  return source(new CompletionContext(state, doc.length, true));
}

function camel(name) {
  return name.replace(/^-ms-/, 'ms-').replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
}

let inlineProperties;
function styleProperties() {
  inlineProperties ??= (probe(cssCompletionSource, cssLanguage, 'div { a')?.options ?? [])
    .map(({ label }) => ({ label: camel(label), type: 'property', detail: 'CSS style' }));
  return inlineProperties;
}

function cssSpelling(result, typed) {
  if (!result || !typed || !/^allign/i.test(typed.text)) return result;
  const corrected = typed.text.replace(/^allign/i, 'align').toLowerCase();
  return { from: result.from, filter: false, options: result.options.filter(({ label }) => label.toLowerCase().startsWith(corrected)) };
}

function objectStyleCompletion(context, node) {
  const { state, pos, explicit } = context;
  const property = nearest(node, ['Property', 'PatternProperty']);
  const object = nearest(node, ['ObjectExpression', 'ObjectPattern']);
  const tagAttribute = nearest(object?.parent, ['JSXAttribute']);
  const attributeName = tagAttribute?.getChild('JSXIdentifier');
  const namedStyle = object && /(?:\b[\w$]*styles?\s*(?::\s*[^=\n]+)?=|\.style\s*=)\s*$/i
    .test(state.sliceDoc(Math.max(0, object.from - 100), object.from));

  if (object && (namedStyle || (attributeName && state.sliceDoc(attributeName.from, attributeName.to) === 'style'))) {
    const value = nearest(node, ['String']);
    const key = property?.getChild('PropertyDefinition');
    if (value && key && key.to < value.from && pos > value.from) {
      const prefix = state.sliceDoc(value.from + 1, pos);
      if (!/^[\w-]*$/.test(prefix) || (!explicit && !prefix)) return null;
      const cssName = state.sliceDoc(key.from, key.to).replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());
      const result = probe(cssCompletionSource, cssLanguage, `div { ${cssName}: ${prefix}`);
      return result && { from: value.from + 1, options: result.options, validFor: /^[\w-]*$/ };
    }
    const name = context.matchBefore(/[\w-]*/);
    if (!name) return null;
    const preceding = state.sliceDoc(Math.max(object.from, name.from - 100), name.from);
    if (!/[{,]\s*$/.test(preceding) || (!name.text && !explicit)) return null;
    const result = { from: name.from, options: styleProperties(), validFor: /^[\w-]*$/ };
    return cssSpelling(result, name);
  }
  return null;
}

function tagsInMarkup(context, node) {
  const { state, pos, explicit } = context;
  const tag = nearest(node, jsxTagNodes);
  const template = nearest(node, ['TemplateString', 'Interpolation']);
  let prefix;
  if (tag) {
    prefix = state.sliceDoc(tag.from, pos);
    if (tag.name === 'JSXCloseTag') {
      const open = tag.parent?.getChild('JSXOpenTag');
      const identifier = open?.firstChild?.nextSibling;
      if (!identifier || !/^<\/[\w.$:-]*$/.test(prefix)) return null;
      const label = state.sliceDoc(identifier.from, identifier.to);
      return { from: tag.from + 2, options: [{ label, type: 'type', apply: state.sliceDoc(pos, pos + 1) === '>' ? label : label + '>' }] };
    }
  } else if (template?.name === 'TemplateString') {
    const text = state.sliceDoc(Math.max(template.from + 1, pos - 350), pos);
    const start = text.lastIndexOf('<');
    if (start >= 0 && start > text.lastIndexOf('>')) prefix = text.slice(start);
  }

  if (prefix === undefined || !/^<[\w.$:-]*(?:\s[^<>]*)?$/.test(prefix)) return null;
  const opening = /^<[\w.$:-]*$/.test(prefix);
  if (!opening && !explicit && !/[\w:-]$/.test(prefix)) return null;
  const result = probe(htmlCompletionSource, htmlLanguage, prefix);
  if (!result) return null;
  let options = result.options;
  if (tag && opening && /^<[A-Z]/.test(prefix)) {
    const locallyDefined = localCompletionSource(context)?.options ?? [];
    options = [...options, ...locallyDefined.filter(({ label }) => /^[A-Z]/.test(label))];
  }
  if (tag && !opening) {
    // The HTML parser can also complete attribute values. Leave those intact.
    const attribute = /^<[\w.$:-]+(?:\s[\s\S]*?)?\s[\w:-]*$/.test(prefix);
    if (attribute && options.every((option) => option.type === 'property' || option.type === 'keyword')) {
      const converted = new Map(reactAttributes.map((label) => [label, { label, type: 'property' }]));
      for (const option of options) {
        const label = attributeAliases[option.label] ?? option.label;
        if (!converted.has(label)) converted.set(label, { ...option, label });
      }
      options = [...converted.values()];
    }
  }
  return { from: pos - prefix.length + result.from, options, validFor: result.validFor };
}

function relativePath(from, to) {
  const source = from.split('/').slice(0, -1);
  const target = to.split('/');
  while (source.length && source[0] === target[0]) {
    source.shift();
    target.shift();
  }
  return (source.length ? '../'.repeat(source.length) : './') + target.join('/');
}

function imports(context, node, filename, files) {
  const string = nearest(node, ['String']);
  if (!string || !nearest(string.parent, importNodes)) return null;
  const from = string.from + 1;
  const typed = context.state.sliceDoc(from, context.pos);
  if (!/^[\w@./-]*$/.test(typed) || (!typed && !context.explicit)) return null;
  const paths = Object.keys(files).filter((name) => name !== filename).map((name) => ({
    label: relativePath(filename, name), type: 'namespace', detail: 'Project file',
  }));
  let packages = [];
  try {
    packages = Object.keys(JSON.parse(files['package.json'] ?? '{}').dependencies ?? {});
  } catch {
    // Keep project file suggestions available when the package manifest is being edited.
  }
  return {
    from, validFor: /^[\w@./-]*$/,
    options: [...paths, ...packages.map((label) => ({ label, type: 'namespace', detail: 'npm dependency' }))],
  };
}

export function editorCompletions(filename, getFiles) {
  return (context) => {
    const typed = context.matchBefore(/[\w-]+/);
    if (filename.endsWith('.css')) {
      if (!typed || !/^allign/i.test(typed.text)) return null;
      const result = cssCompletionSource(context);
      return result?.options.some(({ type }) => type === 'property') ? cssSpelling(result, typed) : null;
    }
    if (!/\.[jt]sx?$/.test(filename)) return null;
    const node = syntaxTree(context.state).resolveInner(context.pos, -1);
    const path = imports(context, node, filename, getFiles());
    if (path) return path;
    const inline = objectStyleCompletion(context, node);
    if (inline) return inline;
    const markup = tagsInMarkup(context, node);
    if (markup) return markup;
    if (!nearest(node, ['String', 'TemplateString', 'LineComment', 'BlockComment'])) {
      const position = context.pos;
      const line = context.state.doc.lineAt(position);
      const member = context.state.sliceDoc(line.from, position).match(/\.style\.([\w-]*)$/);
      if (member && (context.explicit || member[1])) {
        const word = { text: member[1] };
        const result = { from: position - word.text.length, options: styleProperties(), validFor: /^[\w-]*$/ };
        return cssSpelling(result, word);
      }
    }
    return null;
  };
}
