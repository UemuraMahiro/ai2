export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, text?: string, className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className !== undefined) node.className = className;
  return node;
}
export function button(text: string, action: () => void, className = 'button'): HTMLButtonElement {
  const node = el('button', text, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
export function notice(text: string, error = false, tone?: 'warning' | 'success'): HTMLParagraphElement {
  const node = el('p', text, `notice${tone ? ` ${tone}` : error ? ' error' : ''}`);
  node.setAttribute('role', error ? 'alert' : 'status');
  return node;
}
export function heading(text: string): HTMLHeadingElement {
  const node = el('h1', text);
  node.id = 'page-title';
  node.tabIndex = -1;
  return node;
}
export function table(headers: string[], caption: string): { wrapper: HTMLDivElement; body: HTMLTableSectionElement } {
  const wrapper = el('div', undefined, 'table-scroll');
  wrapper.tabIndex = 0;
  wrapper.setAttribute('role', 'region');
  wrapper.setAttribute('aria-label', caption);
  const node = el('table');
  node.append(el('caption', caption));
  const head = el('thead');
  const row = el('tr');
  for (const title of headers) {
    const cell = el('th', title);
    cell.scope = 'col';
    row.append(cell);
  }
  head.append(row);
  const body = el('tbody');
  node.append(head, body);
  wrapper.append(node);
  return { wrapper, body };
}
