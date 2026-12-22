export const BST_SOURCE = `export class BST {
  insert(key: number) {
    if (!root) { root = node(key); return; } //@insertRoot
    let cur = root;
    while (cur) {
      if (key === cur.key) return rejectDuplicate(key); //@duplicate
      const dir = key < cur.key ? 'left' : 'right'; //@step
      if (!cur[dir]) { cur[dir] = node(key); return; } //@insertLeaf
      cur = cur[dir];
    }
  }
  search(key: number) {
    let cur = root;
    while (cur) {
      if (key === cur.key) return found(cur); //@found
      cur = key < cur.key ? cur.left : cur.right; //@searchStep
    }
    return notFound(key); //@notFound
  }
  delete(key: number) {
    const victim = find(key);
    if (!victim) return notFound(key);
    if (!victim.left || !victim.right) { //@deleteSimple
      replaceWithChild(victim);
    } else {
      const succ = minNode(victim.right); //@findSuccessor
      victim.key = succ.key; //@replaceKey
      replaceWithChild(succ);
    }
  }
  traverse(order: 'in' | 'pre' | 'post' | 'level') {
    visitEachNodeInOrder(root, order); //@visit
    return result; //@traverseDone
  }
}`;
