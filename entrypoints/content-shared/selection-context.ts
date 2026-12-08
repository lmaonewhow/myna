export interface SelectionContextPayload {
  text: string;
  contentType: 'text' | 'code' | 'table';
  surroundingBefore: string;
  surroundingAfter: string;
  parentHeading: string;
  semanticPath: string;
  codeBlock: { language: string; fullCode: string } | null;
  tableBlock: string | null;
  pageUrl: string;
  pageTitle: string;
  isSelection: boolean;
  pageContext?: boolean;
}

function warn(...args: unknown[]) {
  console.warn('[agentbrowser]', ...args);
}

export function findPrecedingHeading(node: Node) {
  try {
    const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6'));
    let closest: Element | null = null;
    for (const h of headings) {
      if (h.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) closest = h;
      else break;
    }
    return closest ? { tag: closest.tagName, text: (closest as HTMLElement).innerText.trim() } : null;
  } catch (err) {
    warn('findPrecedingHeading failed', err);
    return null;
  }
}

export function findEnclosingCodeBlock(node: Node | null) {
  let current = node as Element | Node | null;
  while (current && current !== document.documentElement) {
    if (current instanceof Element && (current.tagName === 'PRE' || current.tagName === 'CODE')) {
      let language = '';
      const checkElements = [current];
      if (current.parentElement?.tagName === 'PRE') checkElements.push(current.parentElement);
      for (const el of checkElements) {
        for (const cls of Array.from(el.classList)) {
          if (cls.startsWith('language-') || cls.startsWith('lang-')) {
            language = cls.replace('language-', '').replace('lang-', '');
            break;
          }
        }
        if (language) break;
      }
      return { language: language || 'code', fullCode: (current as HTMLElement).innerText.trim() };
    }
    current = current instanceof Element ? current.parentElement : null;
  }
  return null;
}

export function findEnclosingTable(node: Node | null) {
  let current = node as Element | Node | null;
  while (current && current !== document.documentElement) {
    if (current instanceof Element && current.tagName === 'TABLE') {
      try {
        const ths = Array.from(current.querySelectorAll('th'));
        let headers = ths.map((th) => (th as HTMLElement).innerText.trim());
        if (!headers.length) {
          const firstRow = current.querySelector('tr');
          if (firstRow) headers = Array.from(firstRow.querySelectorAll('td')).map((td) => (td as HTMLElement).innerText.trim());
        }
        let activeRow: Node | null = node;
        while (activeRow && activeRow !== current) {
          if (activeRow instanceof Element && activeRow.tagName === 'TR') break;
          activeRow = activeRow.parentElement;
        }
        let rowData: string[] = [];
        if (activeRow instanceof Element && activeRow.tagName === 'TR') {
          rowData = Array.from(activeRow.querySelectorAll('td, th')).map((td) => (td as HTMLElement).innerText.trim());
        }
        if (headers.length || rowData.length) {
          const cols = headers.length ? headers : rowData.map((_, i) => `Col ${i + 1}`);
          let md = `| ${cols.join(' | ')} |\n`;
          md += `| ${(headers.length ? headers : rowData).map(() => '---').join(' | ')} |\n`;
          if (rowData.length) md += `| ${rowData.join(' | ')} |\n`;
          return md.trim();
        }
        return null;
      } catch (err) {
        warn('findEnclosingTable failed', err);
        return null;
      }
    }
    current = current instanceof Element ? current.parentElement : null;
  }
  return null;
}

export function getSurroundingText(range: Range, charLimit = 800) {
  try {
    const container = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
      ? range.commonAncestorContainer.parentElement
      : range.commonAncestorContainer as HTMLElement;
    const containerText = (container as HTMLElement).innerText || '';
    const selectedText = range.toString();
    const startIdx = containerText.indexOf(selectedText);
    if (startIdx === -1) {
      let beforeText = '';
      let afterText = '';
      let prev = (container as Element).previousElementSibling;
      let count = 0;
      while (prev && beforeText.length < charLimit && count < 3) {
        beforeText = `${(prev as HTMLElement).innerText}\n${beforeText}`;
        prev = prev.previousElementSibling;
        count++;
      }
      let next = (container as Element).nextElementSibling;
      count = 0;
      while (next && afterText.length < charLimit && count < 3) {
        afterText = `${afterText}\n${(next as HTMLElement).innerText}`;
        next = next.nextElementSibling;
        count++;
      }
      return {
        before: beforeText.substring(Math.max(0, beforeText.length - charLimit)).trim(),
        after: afterText.substring(0, charLimit).trim(),
      };
    }
    return {
      before: containerText.substring(Math.max(0, startIdx - charLimit), startIdx).trim(),
      after: containerText.substring(startIdx + selectedText.length, Math.min(containerText.length, startIdx + selectedText.length + charLimit)).trim(),
    };
  } catch (err) {
    warn('getSurroundingText failed', err);
    return { before: '', after: '' };
  }
}

export function buildSemanticPath(node: Node) {
  try {
    let current = node.nodeType === Node.TEXT_NODE ? node.parentElement : node as Element;
    const path: string[] = [];
    const semanticTags = ['ARTICLE','SECTION','MAIN','HEADER','FOOTER','NAV','ASIDE','FORM','TABLE','UL','OL','DETAILS'];
    while (current && current !== document.body) {
      const tagName = current.tagName;
      if (semanticTags.includes(tagName) || tagName.startsWith('H')) {
        let id = tagName.toLowerCase();
        if (current.id) id += `#${current.id}`;
        else if (current.className) {
          const firstClass = String(current.className).split(/\s+/)[0];
          if (firstClass && !firstClass.includes('{')) id += `.${firstClass}`;
        }
        path.unshift(id);
      }
      current = current.parentElement as Element;
    }
    return path.join(' > ');
  } catch (err) {
    warn('buildSemanticPath failed', err);
    return '';
  }
}

export function buildContextPayload({ selectedText, node, range, isSelection }: {
  selectedText: string;
  node: Node | null;
  range: Range | null;
  isSelection: boolean;
}): SelectionContextPayload {
  const ancestor = node || range?.commonAncestorContainer || document.body;
  const enclosingCode = findEnclosingCodeBlock(ancestor);
  const enclosingTable = findEnclosingTable(ancestor);
  const parentHeading = findPrecedingHeading(ancestor);
  const surrounding = range ? getSurroundingText(range, 800) : { before: '', after: '' };
  const contentType = enclosingCode ? 'code' : enclosingTable ? 'table' : 'text';
  return {
    text: selectedText,
    contentType,
    surroundingBefore: surrounding.before,
    surroundingAfter: surrounding.after,
    parentHeading: parentHeading ? `${parentHeading.tag}: ${parentHeading.text}` : '',
    semanticPath: buildSemanticPath(ancestor),
    codeBlock: enclosingCode,
    tableBlock: enclosingTable,
    pageUrl: window.location.href,
    pageTitle: document.title,
    isSelection,
  };
}

export function compileRangeContext(selection: Selection | null) {
  if (!selection || selection.rangeCount === 0) return null;
  const text = selection.toString().trim();
  if (!text) return null;
  const range = selection.getRangeAt(0);
  return buildContextPayload({ selectedText: text, node: range.commonAncestorContainer, range, isSelection: true });
}

export function compileElementContext(element: Element | null) {
  if (!element) return null;
  const el = element as HTMLElement;
  let selectedText = el.innerText ? el.innerText.trim() : (element.textContent || '').trim();
  if (!selectedText && element.tagName === 'IMG') {
    const img = element as HTMLImageElement;
    selectedText = `[Image: ${img.alt || img.src || 'unnamed'}]`;
  } else if (!selectedText && (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA')) {
    const input = element as HTMLInputElement | HTMLTextAreaElement;
    selectedText = `[Input Value: ${input.value || ''} | Placeholder: ${input.placeholder || ''}]`;
  } else if (!selectedText) {
    selectedText = `[Empty ${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}${element.className ? `.${String(element.className).split(' ').join('.')}` : ''}]`;
  }
  let range: Range | null = null;
  try {
    range = document.createRange();
    range.selectNode(element);
  } catch (err) {
    warn('compileElementContext range failed', err);
    range = null;
  }
  return buildContextPayload({ selectedText, node: element, range, isSelection: false });
}
