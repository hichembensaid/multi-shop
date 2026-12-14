import MarkdownIt from 'markdown-it';
import type { Schema } from '@strapi/strapi';

type Token = ReturnType<MarkdownIt['parse']>[number];
type Block = Schema.Attribute.BlocksValue[number];
type Inline = Extract<Block, { type: 'paragraph' }>['children'][number];
const markdown = new MarkdownIt('commonmark').enable('strikethrough');
const text = (value: string): Schema.Attribute.BlocksTextNode => ({ type: 'text', text: value });

function inlineNodes(tokens: Token[]): Inline[] {
  const nodes: Inline[] = [];
  const marks: Partial<Schema.Attribute.BlocksTextNode> = {};
  let link: Extract<Inline, { type: 'link' }> | undefined;
  for (const token of tokens) {
    const mark = { strong: 'bold', em: 'italic', s: 'strikethrough' }[token.type.replace(/_(open|close)$/, '')] as 'bold' | 'italic' | 'strikethrough' | undefined;
    if (mark) {
      if (token.nesting === 1) marks[mark] = true;
      else delete marks[mark];
    } else if (token.type === 'link_open') {
      link = { type: 'link', url: token.attrGet('href') ?? '', children: [], rel: '', target: '' };
      nodes.push(link);
    } else if (token.type === 'link_close') {
      link = undefined;
    } else {
      const value = token.type === 'softbreak' || token.type === 'hardbreak' ? '\n'
        : token.type === 'image' ? `![${token.content}](${token.attrGet('src') ?? ''})`
          : token.content;
      if (!value) continue;
      const node = { ...marks, ...text(value), ...(token.type === 'code_inline' ? { code: true } : {}) };
      if (link) link.children.push(node);
      else nodes.push(node);
    }
  }
  return nodes.length ? nodes : [text('')];
}

export function pageContentToBlocks(content: string): Schema.Attribute.BlocksValue {
  const tokens = markdown.parse(content, {});
  const blocks: Block[] = [];
  const lists: Extract<Block, { type: 'list' }>[] = [];
  let current: Extract<Block, { type: 'paragraph' | 'heading' | 'quote' }> | undefined;
  let quoteDepth = 0;
  for (const token of tokens) {
    const list = lists.at(-1);
    if (token.type === 'bullet_list_open' || token.type === 'ordered_list_open') {
      const next: Extract<Block, { type: 'list' }> = {
        type: 'list', format: token.type === 'ordered_list_open' ? 'ordered' : 'unordered', children: [],
      };
      if (list) list.children.push(next);
      else blocks.push(next);
      lists.push(next);
    } else if (token.type === 'bullet_list_close' || token.type === 'ordered_list_close') {
      lists.pop();
    } else if (token.type === 'list_item_open') {
      list?.children.push({ type: 'list-item', children: [] });
    } else if (token.type === 'blockquote_open') {
      quoteDepth++;
    } else if (token.type === 'blockquote_close') {
      quoteDepth--;
    } else if (token.type === 'paragraph_open' || token.type === 'heading_open') {
      const block: Extract<Block, { type: 'paragraph' | 'heading' | 'quote' }> = token.type === 'heading_open'
        ? { type: 'heading', level: Number(token.tag.slice(1)) as 1 | 2 | 3 | 4 | 5 | 6, children: [] }
        : { type: quoteDepth ? 'quote' : 'paragraph', children: [] };
      current = block;
      if (!list) blocks.push(block);
    } else if (token.type === 'inline') {
      const children = inlineNodes(token.children ?? []);
      const item = list?.children.at(-1);
      if (item?.type === 'list-item') {
        if (item.children.length) item.children.push(text('\n'));
        item.children.push(...children);
      } else if (current) current.children.push(...children);
    } else if (token.type === 'fence' || token.type === 'code_block') {
      blocks.push({ type: 'code', language: token.info.trim() || 'plaintext', children: [text(token.content)] });
    } else if (token.type === 'hr') {
      blocks.push({ type: 'paragraph', children: [text('---')] });
    }
  }
  return blocks;
}
