import { useEffect, useRef, useState } from 'react';
import {
  Bold, Italic, Underline, Strikethrough, List, ListOrdered, AlignLeft, AlignCenter, AlignRight, Link2, Unlink,
  Minus, Undo2, Redo2, RemoveFormatting, Heading2, Heading3, Pilcrow, Quote,
} from 'lucide-react';

/* A small formatted-text editor (no extra library). The HTML it produces is cleaned again on the server
   before preview or sending, so nothing harmful from pasted text reaches an email. */
const COLORS = ['#1f2937', '#1f5f5b', '#15803d', '#2563eb', '#b45309', '#c53030'];
const SIZES = [['2', 'چھوٹا'], ['3', 'عام'], ['4', 'بڑا'], ['5', 'بہت بڑا']];

export default function RichTextEditor({ value, onChange, minHeight = 360, placeholder = '' }) {
  const box = useRef(null);
  const last = useRef('');
  const [, refresh] = useState(0);

  // Text set from outside (a template, a filled Query) replaces the content; typing does not reset the cursor.
  useEffect(() => {
    if (box.current && value !== last.current) {
      box.current.innerHTML = value || '';
      last.current = value || '';
    }
  }, [value]);

  const emit = () => {
    const html = box.current?.innerHTML || '';
    last.current = html;
    onChange(html);
    refresh(n => n + 1);
  };
  const run = (command, argument = null) => {
    box.current?.focus();
    document.execCommand(command, false, argument);
    emit();
  };
  const setDirection = dir => {
    box.current?.focus();
    const node = window.getSelection()?.anchorNode;
    const block = (node?.nodeType === 3 ? node.parentElement : node)?.closest?.('p,div,li,h2,h3,blockquote');
    if (block && box.current.contains(block) && block !== box.current) block.setAttribute('dir', dir);
    else box.current.setAttribute('dir', dir);
    emit();
  };
  const addLink = () => {
    const url = window.prompt('لنک (https://…)', 'https://');
    if (url && /^https?:\/\/\S+$/i.test(url.trim())) run('createLink', url.trim());
  };
  const onPaste = event => {
    // Pasted text keeps line breaks but not foreign styling.
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
    emit();
  };

  const button = (title, icon, action) => <button type="button" title={title} aria-label={title} className="btn btn-ghost btn-sm" style={{ padding: '4px 6px' }} onMouseDown={e => e.preventDefault()} onClick={action}>{icon}</button>;
  const empty = !(box.current?.innerText || value || '').replace(/\s/g, '');

  return <div style={{ border: '1px solid var(--border-color, #d1d5db)', borderRadius: 8, overflow: 'hidden', background: 'var(--card-bg, #fff)' }}>
    <div role="toolbar" aria-label="Formatting" style={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center', padding: 6, borderBottom: '1px solid var(--border-color, #e5e7eb)', background: 'var(--surface-2, #f8fafa)' }}>
      {button('بولڈ', <Bold size={16} />, () => run('bold'))}
      {button('ترچھا', <Italic size={16} />, () => run('italic'))}
      {button('خط کشیدہ', <Underline size={16} />, () => run('underline'))}
      {button('کٹا ہوا', <Strikethrough size={16} />, () => run('strikeThrough'))}
      <span style={{ width: 1, height: 20, background: '#d1d5db', margin: '0 4px' }} />
      {button('بڑا عنوان', <Heading2 size={16} />, () => run('formatBlock', 'h2'))}
      {button('چھوٹا عنوان', <Heading3 size={16} />, () => run('formatBlock', 'h3'))}
      {button('عام پیراگراف', <Pilcrow size={16} />, () => run('formatBlock', 'p'))}
      {button('اقتباس', <Quote size={16} />, () => run('formatBlock', 'blockquote'))}
      <select aria-label="Text size" title="حروف کا سائز" className="form-control" style={{ width: 'auto', padding: '2px 6px', height: 30 }} defaultValue="" onChange={e => { if (e.target.value) run('fontSize', e.target.value); e.target.value = ''; }}>
        <option value="">سائز</option>{SIZES.map(([size, label]) => <option key={size} value={size}>{label}</option>)}
      </select>
      <span style={{ display: 'inline-flex', gap: 2, marginInline: 4 }} title="رنگ">{COLORS.map(color => <button key={color} type="button" aria-label={`Colour ${color}`} onMouseDown={e => e.preventDefault()} onClick={() => run('foreColor', color)} style={{ width: 18, height: 18, borderRadius: 4, border: '1px solid #cbd5e1', background: color, cursor: 'pointer' }} />)}</span>
      <span style={{ width: 1, height: 20, background: '#d1d5db', margin: '0 4px' }} />
      {button('نقطوں والی فہرست', <List size={16} />, () => run('insertUnorderedList'))}
      {button('نمبر والی فہرست', <ListOrdered size={16} />, () => run('insertOrderedList'))}
      {button('دائیں', <AlignRight size={16} />, () => run('justifyRight'))}
      {button('درمیان', <AlignCenter size={16} />, () => run('justifyCenter'))}
      {button('بائیں', <AlignLeft size={16} />, () => run('justifyLeft'))}
      {button('اردو سمت (دائیں سے بائیں)', <span style={{ fontSize: 12, fontWeight: 700 }}>RTL</span>, () => setDirection('rtl'))}
      {button('انگریزی سمت (بائیں سے دائیں)', <span style={{ fontSize: 12, fontWeight: 700 }}>LTR</span>, () => setDirection('ltr'))}
      <span style={{ width: 1, height: 20, background: '#d1d5db', margin: '0 4px' }} />
      {button('لنک لگائیں', <Link2 size={16} />, addLink)}
      {button('لنک ہٹائیں', <Unlink size={16} />, () => run('unlink'))}
      {button('لکیر', <Minus size={16} />, () => run('insertHorizontalRule'))}
      {button('فارمیٹ صاف کریں', <RemoveFormatting size={16} />, () => run('removeFormat'))}
      {button('واپس', <Undo2 size={16} />, () => run('undo'))}
      {button('دوبارہ', <Redo2 size={16} />, () => run('redo'))}
    </div>
    <div style={{ position: 'relative' }}>
      {empty && placeholder && <div aria-hidden="true" className="text-gray" style={{ position: 'absolute', insetInlineStart: 14, top: 12, pointerEvents: 'none' }}>{placeholder}</div>}
      <div ref={box} role="textbox" aria-multiline="true" aria-label="Email text" contentEditable suppressContentEditableWarning dir="auto"
        onInput={emit} onBlur={emit} onPaste={onPaste}
        style={{ minHeight, maxHeight: '70vh', overflowY: 'auto', padding: 12, outline: 'none', fontSize: '1rem', lineHeight: 1.9 }} />
    </div>
  </div>;
}
