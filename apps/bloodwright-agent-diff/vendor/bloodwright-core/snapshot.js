const interactiveRoles = new Set([
  'button', 'link', 'textbox', 'searchbox', 'checkbox', 'radio', 'combobox', 'listbox',
  'option', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'switch', 'slider',
  'spinbutton', 'treeitem',
]);
const identifiableRoles = new Set(['heading', 'img', 'cell']);
const structuralRoles = new Set(['none', 'presentation', 'InlineTextBox']);

export function formatAriaTree(nodes, { interactive = false } = {}) {
  const byId = new Map(nodes.map(node => [node.nodeId, node]));
  const children = new Map(nodes.map(node => [node.nodeId, new Set(node.childIds)]));
  const childIds = new Set();
  for (const node of nodes) {
    children.get(node.parentId)?.add(node.nodeId);
  }
  for (const ids of children.values()) {
    for (const id of ids) childIds.add(id);
  }

  const lines = [];
  const refs = new Map();
  const visited = new Set();
  const roots = nodes.filter(node => !childIds.has(node.nodeId));
  const pending = [...roots].reverse().map(node => [node, 0]);
  while (pending.length) {
    const [node, depth] = pending.pop();
    if (visited.has(node.nodeId)) continue;
    visited.add(node.nodeId);

    const role = node.role?.value ?? 'none';
    const name = node.name?.value ?? '';
    const properties = new Map(node.properties?.map(({ name, value }) => [name, value.value]));
    const actionable = interactiveRoles.has(role) || properties.get('focusable') === true;
    const identifiable = actionable || identifiableRoles.has(role);
    const canReference = identifiable && node.backendDOMNodeId !== undefined;
    const emit = !node.ignored && !structuralRoles.has(role) && (role !== 'generic' || name)
      && (!interactive || (actionable && canReference));

    if (emit) {
      let line = '  '.repeat(depth) + '- ' + role + (name ? ' ' + JSON.stringify(name) : '');
      if (canReference) {
        const ref = 'e' + (refs.size + 1);
        refs.set(ref, { ref, backendDOMNodeId: node.backendDOMNodeId, role, name });
        line += ' [ref=' + ref + ']';
      }
      for (const state of ['focused', 'checked', 'disabled', 'expanded', 'selected', 'pressed']) {
        const value = properties.get(state);
        if (value === true || value === 'true') line += ' [' + state + ']';
        else if (value === 'mixed') line += ' [' + state + '=mixed]';
      }
      if (node.value?.value != null) line += ' value=' + JSON.stringify(String(node.value.value));
      lines.push(line);
    }

    const descendants = [...children.get(node.nodeId)].reverse();
    for (const id of descendants) {
      if (byId.has(id)) pending.push([byId.get(id), depth + (!interactive && emit ? 1 : 0)]);
    }
  }
  return { text: lines.join('\n'), lines, refs };
}

export function diffSnapshots(previousLines, currentLines) {
  let start = 0;
  let beforeEnd = previousLines.length;
  let afterEnd = currentLines.length;
  while (start < beforeEnd && start < afterEnd && previousLines[start] === currentLines[start]) start++;
  if (start === beforeEnd && start === afterEnd) {
    return { changed: false, text: '(no changes)', added: 0, removed: 0 };
  }
  while (beforeEnd > start && afterEnd > start && previousLines[beforeEnd - 1] === currentLines[afterEnd - 1]) {
    beforeEnd--;
    afterEnd--;
  }

  const before = previousLines.slice(start, beforeEnd);
  const after = currentLines.slice(start, afterEnd);
  const width = after.length + 1;
  const size = (before.length + 1) * width;
  const lcs = before.length && after.length && size <= 4_000_000 ? new Uint32Array(size) : null;
  if (lcs) {
    for (let i = before.length - 1; i >= 0; i--) {
      for (let j = after.length - 1; j >= 0; j--) {
        const at = i * width + j;
        lcs[at] = before[i] === after[j]
          ? 1 + lcs[at + width + 1] : Math.max(lcs[at + width], lcs[at + 1]);
      }
    }
  }

  const lines = [];
  let removed = 0;
  let added = 0;
  let pendingSeparator = false;
  for (let i = 0, j = 0; i < before.length || j < after.length;) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      i++;
      j++;
      pendingSeparator = true;
      continue;
    }
    if (pendingSeparator && lines.length) lines.push('...');
    pendingSeparator = false;
    const at = i * width + j;
    if (i < before.length && (j === after.length || !lcs || lcs[at + width] >= lcs[at + 1])) {
      lines.push('- ' + before[i++]);
      removed++;
    } else {
      lines.push('+ ' + after[j++]);
      added++;
    }
  }
  return { changed: true, text: lines.join('\n'), added, removed };
}

export function parseRef(target) {
  return typeof target === 'string' ? /^@?(e\d+)$/.exec(target)?.[1] ?? null : null;
}
