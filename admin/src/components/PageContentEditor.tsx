import { useId, useRef, useState, type CSSProperties } from 'react';
import { createEditor, Editor, Element, Range, Transforms, type BaseEditor, type Descendant } from 'slate';
import { withHistory, type HistoryEditor } from 'slate-history';
import { Editable, ReactEditor, Slate, useSlate, withReact, type RenderElementProps, type RenderLeafProps } from 'slate-react';
import { Bold, Italic, Underline, Strikethrough, Link, List, ListOrdered, Undo2, Redo2, Image as ImageIcon, CodeXml } from 'lucide-react';
import { uploadImages } from '../api';
import { resolveImage } from './resourceUtils';
import { blocksToHtml, htmlToBlocks, looksLikeHtml, textToBlocks } from './blogContent';
import './pageContentEditor.css';

// Accepte un tableau de blocs, ou une ancienne description sous forme de chaîne (HTML / texte,
// éventuellement encodée en JSON une ou deux fois) et la convertit toujours en liste de blocs.
function toBlocks(value: string): Descendant[] {
  let parsed: unknown = value || '[]';
  for (let i = 0; i < 3 && typeof parsed === 'string'; i += 1) {
    try { parsed = JSON.parse(parsed); } catch { break; }
  }
  if (Array.isArray(parsed)) return parsed as Descendant[];
  if (typeof parsed === 'string' && parsed.trim()) {
    return (looksLikeHtml(parsed) ? htmlToBlocks(parsed) : textToBlocks(parsed)) as Descendant[];
  }
  return [];
}

type Mark = 'bold' | 'italic' | 'underline' | 'strikethrough' | 'code';
type RichText = { text: string; type?: 'text' } & Partial<Record<Mark, boolean>>;
type RichElement = {
  type: string;
  children: Descendant[];
  level?: number;
  format?: string;
  url?: string;
  image?: { url?: string; alternativeText?: string; [key: string]: unknown };
};

declare module 'slate' {
  interface CustomTypes {
    Editor: BaseEditor & ReactEditor & HistoryEditor;
    Element: RichElement;
    Text: RichText;
  }
}

const emptyContent = (): RichElement[] => [{ type: 'paragraph', children: [{ type: 'text', text: '' }] }];

function toggleMark(editor: Editor, mark: Mark) {
  if (Editor.marks(editor)?.[mark]) Editor.removeMark(editor, mark);
  else Editor.addMark(editor, mark, true);
}

function setBlock(editor: Editor, type: string, level?: number) {
  Editor.withoutNormalizing(editor, () => {
    Transforms.unwrapNodes(editor, { match: node => Element.isElement(node) && node.type === 'list', split: true });
    const list = type === 'ordered' || type === 'unordered';
    Transforms.setNodes<RichElement>(editor, {
      type: list ? 'list-item' : type, level: type === 'heading' ? level : undefined,
    }, { match: node => Element.isElement(node) && Editor.isBlock(editor, node) && node.type !== 'image' });
    if (list) Transforms.wrapNodes(editor, { type: 'list', format: type, children: [] });
  });
}

function Toolbar({ disabled: locked, sourceMode, onToggleSource }: { disabled: boolean; sourceMode: boolean; onToggleSource: () => void }) {
  const disabled = locked || sourceMode;
  const editor = useSlate();
  const fileInput = useRef<HTMLInputElement>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState('');
  const [linkSelection, setLinkSelection] = useState<Range | null>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState('');
  const marks = Editor.marks(editor);
  const [block] = Editor.nodes(editor, { match: node => Element.isElement(node) && Editor.isBlock(editor, node) });
  const selected = block && Element.isElement(block[0]) ? block[0] : undefined;

  async function insertImage(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      setImageError('Choisissez une image (les fichiers SVG ne sont pas autorisés).');
      return;
    }
    setImageBusy(true);
    setImageError('');
    try {
      const [url] = await uploadImages([file], 'page');
      if (!editor.selection) Transforms.select(editor, Editor.end(editor, []));
      Transforms.insertNodes(editor, {
        type: 'image', image: { url, alternativeText: file.name.replace(/\.[^.]+$/, '') }, children: [{ type: 'text', text: '' }],
      });
    } catch (error) {
      setImageError(error instanceof Error ? error.message : 'Envoi de l’image impossible.');
    } finally {
      setImageBusy(false);
    }
  }

  function editLink() {
    if (!editor.selection) return;
    const [existing] = Editor.nodes(editor, { match: node => Element.isElement(node) && node.type === 'link' });
    if (existing) {
      Transforms.unwrapNodes(editor, { match: node => Element.isElement(node) && node.type === 'link' });
      return;
    }
    setLinkSelection(editor.selection);
    setLinkUrl('');
    setLinkError('');
  }

  function insertLink() {
    if (!/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(linkUrl.trim())) {
      setLinkError('Saisissez un lien http, https, e-mail, téléphone ou une adresse relative.');
      return;
    }
    if (!linkSelection) throw new Error('La sélection du lien est manquante.');
    Transforms.select(editor, linkSelection);
    const link = { type: 'link', url: linkUrl.trim(), children: [] };
    if (Range.isCollapsed(linkSelection)) {
      Transforms.insertNodes(editor, { ...link, children: [{ type: 'text', text: linkUrl.trim() }] });
    } else {
      Transforms.wrapNodes(editor, link, { split: true });
      Transforms.collapse(editor, { edge: 'end' });
    }
    setLinkSelection(null);
    ReactEditor.focus(editor);
  }

  return <><div className="page-rich-toolbar" role="toolbar" aria-label="Mise en forme du contenu">
    <select aria-label="Style du bloc" disabled={disabled}
      value={selected?.type === 'heading' ? `heading-${selected.level}` : ['quote', 'code'].includes(selected?.type ?? '') ? selected?.type : 'paragraph'}
      onChange={event => {
        const [type, level] = event.target.value.split('-');
        setBlock(editor, type, level ? Number(level) : undefined);
      }}>
      <option value="paragraph">Paragraphe</option>
      {[1, 2, 3, 4, 5, 6].map(level => <option key={level} value={`heading-${level}`}>Titre {level}</option>)}
      <option value="quote">Citation</option>
      <option value="code">Code</option>
    </select>
    {([
      ['bold', 'Gras', Bold], ['italic', 'Italique', Italic],
      ['underline', 'Souligné', Underline], ['strikethrough', 'Barré', Strikethrough],
    ] as const).map(([mark, label, Icon]) =>
      <button key={mark} type="button" aria-label={label} title={label} aria-pressed={Boolean(marks?.[mark])}
        disabled={disabled} onMouseDown={event => event.preventDefault()} onClick={() => toggleMark(editor, mark)}>
        <Icon size={17} />
      </button>)}
    <button type="button" aria-label="Ajouter ou retirer un lien" title="Ajouter ou retirer un lien" disabled={disabled}
      onMouseDown={event => event.preventDefault()} onClick={editLink}><Link size={17} /></button>
    {([['unordered', 'Liste à puces', List], ['ordered', 'Liste numérotée', ListOrdered]] as const).map(([format, label, Icon]) =>
      <button key={format} type="button" aria-label={label} title={label}
        aria-pressed={selected?.type === 'list' && selected.format === format} disabled={disabled}
        onMouseDown={event => event.preventDefault()} onClick={() => setBlock(editor, selected?.type === 'list' && selected.format === format ? 'paragraph' : format)}>
        <Icon size={17} />
      </button>)}
    <button type="button" aria-label="Insérer une image" title="Insérer une image" disabled={disabled || imageBusy}
      onMouseDown={event => event.preventDefault()} onClick={() => fileInput.current?.click()}><ImageIcon size={17} /></button>
    <input ref={fileInput} type="file" accept="image/*" hidden onChange={event => {
      const file = event.target.files?.[0];
      event.target.value = '';
      void insertImage(file);
    }} />
    <button type="button" aria-label="Code HTML" title="Afficher / modifier le code HTML" aria-pressed={sourceMode} disabled={locked}
      onMouseDown={event => event.preventDefault()} onClick={onToggleSource}><CodeXml size={17} /></button>
    <button type="button" aria-label="Annuler" title="Annuler" disabled={disabled || !editor.history.undos.length}
      onMouseDown={event => event.preventDefault()} onClick={() => editor.undo()}><Undo2 size={17} /></button>
    <button type="button" aria-label="Rétablir" title="Rétablir" disabled={disabled || !editor.history.redos.length}
      onMouseDown={event => event.preventDefault()} onClick={() => editor.redo()}><Redo2 size={17} /></button>
  </div>
    {imageError && <p className="form-error" role="alert">{imageError}</p>}
    {linkSelection && <div className="page-rich-link" role="group" aria-label="Insérer un lien">
      <label>Adresse du lien
        <input autoFocus value={linkUrl} disabled={disabled} placeholder="https://..."
          aria-invalid={Boolean(linkError)} aria-describedby={linkError ? 'page-link-error' : undefined}
          onChange={event => setLinkUrl(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter') { event.preventDefault(); insertLink(); }
            if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setLinkSelection(null); ReactEditor.focus(editor); }
          }} />
      </label>
      <button type="button" className="primary-button" disabled={disabled} onClick={insertLink}>Insérer</button>
      <button type="button" className="secondary-button" disabled={disabled} onClick={() => { setLinkSelection(null); ReactEditor.focus(editor); }}>Fermer le lien</button>
      {linkError && <p id="page-link-error" className="form-error" role="alert">{linkError}</p>}
    </div>}
  </>;
}

function Block({ attributes, children, element }: RenderElementProps) {
  switch (element.type) {
    case 'heading': {
      const Tag = (`h${Math.min(6, Math.max(1, element.level ?? 2))}`) as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
      return <Tag {...attributes}>{children}</Tag>;
    }
    case 'list': return element.format === 'ordered' ? <ol {...attributes}>{children}</ol> : <ul {...attributes}>{children}</ul>;
    case 'list-item': return <li {...attributes}>{children}</li>;
    case 'quote': return <blockquote {...attributes}>{children}</blockquote>;
    case 'code': return <pre {...attributes}><code>{children}</code></pre>;
    case 'link': return <a {...attributes} href={/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(element.url ?? '') ? element.url : undefined}>{children}</a>;
    case 'image': return <div {...attributes}>
      <div contentEditable={false}><img src={resolveImage(element.image?.url ?? '')} alt={element.image?.alternativeText ?? ''} /></div>
      {children}
    </div>;
    default: return <p {...attributes}>{children}</p>;
  }
}

function Leaf({ attributes, children, leaf }: RenderLeafProps) {
  const style: CSSProperties = {
    fontWeight: leaf.bold ? 700 : undefined,
    fontStyle: leaf.italic ? 'italic' : undefined,
    textDecoration: [leaf.underline && 'underline', leaf.strikethrough && 'line-through'].filter(Boolean).join(' ') || undefined,
  };
  return <span {...attributes} style={style}>{leaf.code ? <code>{children}</code> : children}</span>;
}

export default function PageContentEditor({ value, onChange, disabled = false, label = 'Contenu', placeholder = 'Rédigez le contenu de la page…' }: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
}) {
  const labelId = useId();
  const [editor] = useState(() => {
    const instance = withHistory(withReact(createEditor()));
    const { isInline, isVoid } = instance;
    instance.isInline = element => element.type === 'link' || isInline(element);
    instance.isVoid = element => element.type === 'image' || isVoid(element);
    return instance;
  });
  const [initialValue, setInitialValue] = useState<Descendant[]>(() => {
    const blocks = toBlocks(value);
    return blocks.length ? blocks : emptyContent();
  });
  const [sourceMode, setSourceMode] = useState(false);
  const [source, setSource] = useState('');
  const [version, setVersion] = useState(0);

  function toggleSource() {
    if (!sourceMode) {
      setSource(blocksToHtml(editor.children));
      setSourceMode(true);
      return;
    }
    // Retour à l'éditeur visuel : le HTML saisi est converti en blocs (les balises non prises en charge sont aplaties).
    setInitialValue(htmlToBlocks(source) as Descendant[]);
    editor.selection = null;
    editor.history = { undos: [], redos: [] };
    setVersion(current => current + 1);
    setSourceMode(false);
  }

  function editSource(html: string) {
    setSource(html);
    onChange(JSON.stringify(htmlToBlocks(html)));
  }

  return <div className="form-field field-wide">
    <span id={labelId}>{label}</span>
    <div className={`page-rich-editor${disabled ? ' is-disabled' : ''}`}>
      <Slate key={version} editor={editor} initialValue={initialValue} onChange={nodes => {
        if (editor.operations.some(operation => operation.type !== 'set_selection')) {
          // Slate inserts untyped text leaves; Strapi requires an explicit text type.
          onChange(JSON.stringify(nodes, (_key, node) =>
            node && typeof node === 'object' && typeof node.text === 'string' ? { ...node, type: 'text' } : node));
        }
      }}>
        <Toolbar disabled={disabled} sourceMode={sourceMode} onToggleSource={toggleSource} />
        {sourceMode
          ? <textarea className="page-rich-source" aria-labelledby={labelId} spellCheck={false} readOnly={disabled}
            value={source} onChange={event => editSource(event.target.value)} />
          : <Editable className="page-rich-body" aria-labelledby={labelId} aria-multiline readOnly={disabled}
          placeholder={placeholder} renderElement={Block} renderLeaf={Leaf}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && editor.selection && Range.isCollapsed(editor.selection)) {
              const entry = Editor.above(editor, { match: node => Element.isElement(node) && Editor.isBlock(editor, node), mode: 'lowest' });
              if (entry && Element.isElement(entry[0])) {
                if (entry[0].type === 'list-item' && !Editor.string(editor, entry[1])) {
                  event.preventDefault();
                  setBlock(editor, 'paragraph');
                  return;
                }
                if (entry[0].type === 'heading' && Editor.isEnd(editor, editor.selection.anchor, entry[1])) {
                  event.preventDefault();
                  editor.insertBreak();
                  setBlock(editor, 'paragraph');
                  return;
                }
              }
            }
            if ((event.ctrlKey || event.metaKey) && ['b', 'i', 'u'].includes(event.key.toLowerCase())) {
              event.preventDefault();
              toggleMark(editor, ({ b: 'bold', i: 'italic', u: 'underline' } as const)[event.key.toLowerCase() as 'b' | 'i' | 'u']);
            }
          }} />}
      </Slate>
    </div>
  </div>;
}
