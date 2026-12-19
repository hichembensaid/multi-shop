type BlockNode = { type?: string; text?: string; level?: number; format?: string; children?: BlockNode[] };

function plainText(node: BlockNode): string {
  if (typeof node.text === 'string') return node.text;
  return (node.children ?? []).map(plainText).join('');
}

const textNode = (text: string) => ({ type: 'text', text });

// Conversion simplifiée entre les blocs Strapi et un texte de type Markdown (## titre, - liste, > citation).
export function blocksToText(value: unknown): string {
  if (!Array.isArray(value)) return '';
  return (value as BlockNode[]).map((block) => {
    if (block.type === 'heading') return `${'#'.repeat(Math.min(Math.max(block.level ?? 2, 1), 6))} ${plainText(block)}`;
    if (block.type === 'quote') return `> ${plainText(block)}`;
    if (block.type === 'list') {
      return (block.children ?? [])
        .map((item, index) => `${block.format === 'ordered' ? `${index + 1}.` : '-'} ${plainText(item)}`)
        .join('\n');
    }
    return plainText(block);
  }).join('\n\n');
}

export function textToBlocks(text: string) {
  return text.split(/\r?\n\s*\n/).map((chunk) => chunk.trim()).filter(Boolean).map((chunk) => {
    const lines = chunk.split(/\r?\n/).map((line) => line.trim());
    const heading = lines.length === 1 ? /^(#{1,6})\s+(.+)$/.exec(lines[0]) : null;
    if (heading) return { type: 'heading', level: heading[1].length, children: [textNode(heading[2])] };
    if (lines.every((line) => /^[-*]\s+/.test(line))) {
      return { type: 'list', format: 'unordered', children: lines.map((line) => ({ type: 'list-item', children: [textNode(line.replace(/^[-*]\s+/, ''))] })) };
    }
    if (lines.every((line) => /^\d+\.\s+/.test(line))) {
      return { type: 'list', format: 'ordered', children: lines.map((line) => ({ type: 'list-item', children: [textNode(line.replace(/^\d+\.\s+/, ''))] })) };
    }
    if (lines.every((line) => /^>\s?/.test(line))) {
      return { type: 'quote', children: [textNode(lines.map((line) => line.replace(/^>\s?/, '')).join('\n'))] };
    }
    return { type: 'paragraph', children: [textNode(lines.join('\n'))] };
  });
}

type Marks = { bold?: boolean; italic?: boolean; underline?: boolean; strikethrough?: boolean; code?: boolean };
type Inline = Record<string, unknown>;

const markByTag: Record<string, keyof Marks> = {
  STRONG: 'bold', B: 'bold', EM: 'italic', I: 'italic', U: 'underline',
  S: 'strikethrough', DEL: 'strikethrough', STRIKE: 'strikethrough', CODE: 'code',
};

function inlineNodes(parent: Node, marks: Marks = {}): Inline[] {
  const out: Inline[] = [];
  parent.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = (node.textContent ?? '').replace(/\s+/g, ' ');
      if (value) out.push({ type: 'text', text: value, ...marks });
    } else if (node instanceof HTMLElement) {
      if (node.tagName === 'BR') out.push({ type: 'text', text: '\n', ...marks });
      else if (node.tagName === 'A') {
        const url = node.getAttribute('href') ?? '';
        const children = inlineNodes(node, marks);
        if (/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(url) && children.length) out.push({ type: 'link', url, children });
        else out.push(...children);
      } else out.push(...inlineNodes(node, markByTag[node.tagName] ? { ...marks, [markByTag[node.tagName]]: true } : marks));
    }
  });
  return out;
}

const withText = (nodes: Inline[]) => (nodes.length ? nodes : [textNode('')]);
const isBlank = (nodes: Inline[]) => nodes.every((n) => n.type === 'text' && !String(n.text).trim());

const SAFE_IMAGE = /^(https?:\/\/|\/(?!\/))/i;

function imageBlock(el: HTMLElement) {
  const url = el.getAttribute('src') ?? '';
  return SAFE_IMAGE.test(url) ? { type: 'image', image: { url, alternativeText: el.getAttribute('alt') ?? '' }, children: [textNode('')] } : null;
}

export function htmlToBlocks(html: string): unknown[] {
  const root = new DOMParser().parseFromString(html, 'text/html').body;
  const blocks: unknown[] = [];
  let loose: Inline[] = [];
  const flush = () => {
    if (!isBlank(loose)) blocks.push({ type: 'paragraph', children: loose });
    loose = [];
  };
  const list = (el: HTMLElement) => ({
    type: 'list', format: el.tagName === 'OL' ? 'ordered' : 'unordered',
    children: Array.from(el.children).filter((li) => li.tagName === 'LI')
      .map((li) => ({ type: 'list-item', children: withText(inlineNodes(li)) })),
  });
  const walk = (parent: Node) => parent.childNodes.forEach((node) => {
    if (!(node instanceof HTMLElement)) {
      if (node.nodeType === Node.TEXT_NODE) loose.push(...inlineNodes({ childNodes: [node] } as unknown as Node));
      return;
    }
    const tag = node.tagName;
    if (/^H[1-6]$/.test(tag)) { flush(); blocks.push({ type: 'heading', level: Number(tag[1]), children: withText(inlineNodes(node)) }); }
    else if (tag === 'P') {
      flush();
      const c = inlineNodes(node);
      if (!isBlank(c)) blocks.push({ type: 'paragraph', children: c });
      node.querySelectorAll('img').forEach((img) => { const block = imageBlock(img); if (block) blocks.push(block); });
    }
    else if (tag === 'UL' || tag === 'OL') { flush(); blocks.push(list(node)); }
    else if (tag === 'BLOCKQUOTE') { flush(); blocks.push({ type: 'quote', children: withText(inlineNodes(node)) }); }
    else if (tag === 'PRE') { flush(); blocks.push({ type: 'code', children: [textNode(node.textContent ?? '')] }); }
    else if (tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE' || tag === 'FIGURE') { flush(); walk(node); flush(); }
    else if (tag === 'IMG') { flush(); const block = imageBlock(node); if (block) blocks.push(block); }
    else if (tag === 'SCRIPT' || tag === 'STYLE') { /* ignoré */ }
    else loose.push(...inlineNodes({ childNodes: [node] } as unknown as Node));
  });
  walk(root);
  flush();
  return blocks.length ? blocks : [{ type: 'paragraph', children: [textNode('')] }];
}

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttribute = (value: string) => escapeHtml(value).replace(/"/g, '&quot;');

function inlineHtml(node: BlockNode & Marks & { url?: string }): string {
  if (node.type === 'link') {
    const children = (node.children ?? []).map(inlineHtml).join('');
    return SAFE_LINK.test(node.url ?? '') ? `<a href="${escapeAttribute(node.url ?? '')}">${children}</a>` : children;
  }
  let out = escapeHtml(node.text ?? '').replace(/\n/g, '<br>');
  if (node.code) out = `<code>${out}</code>`;
  if (node.bold) out = `<strong>${out}</strong>`;
  if (node.italic) out = `<em>${out}</em>`;
  if (node.underline) out = `<u>${out}</u>`;
  if (node.strikethrough) out = `<s>${out}</s>`;
  return out;
}

const SAFE_LINK = /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i;

// Représentation HTML éditable des blocs : un bloc par ligne ; l'inverse est htmlToBlocks.
export function blocksToHtml(value: unknown): string {
  if (!Array.isArray(value)) return '';
  const inner = (node: BlockNode) => (node.children ?? []).map((child) => inlineHtml(child as BlockNode & Marks)).join('');
  return (value as (BlockNode & { image?: { url?: string; alternativeText?: string } })[]).map((block) => {
    switch (block.type) {
      case 'heading': { const level = Math.min(Math.max(block.level ?? 2, 1), 6); return `<h${level}>${inner(block)}</h${level}>`; }
      case 'quote': return `<blockquote>${inner(block)}</blockquote>`;
      case 'code': return `<pre>${escapeHtml(plainText(block))}</pre>`;
      case 'list': {
        const tag = block.format === 'ordered' ? 'ol' : 'ul';
        return `<${tag}>\n${(block.children ?? []).map((item) => `  <li>${inner(item)}</li>`).join('\n')}\n</${tag}>`;
      }
      case 'image':
        return block.image?.url ? `<img src="${escapeAttribute(block.image.url)}" alt="${escapeAttribute(block.image.alternativeText ?? '')}">` : '';
      default: return `<p>${inner(block)}</p>`;
    }
  }).filter(Boolean).join('\n');
}

export function looksLikeHtml(value: string) {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}