export const AVL_SOURCE = `export class AVLTree {
  // Balance factor = height(right) - height(left)
  insert(key: number) {
    if (!root) { root = node(key, 1, 0); return; } //@insertRoot
    const path = descendToLeaf(key); //@step
    if (duplicate) return rejectDuplicate(key); //@duplicate
    attachLeaf(key); //@insertLeaf
    rebalanceBottomUp(path);
  }
  rebalance(u: AvlNode) {
    updateHeightAndBf(u); //@updateBf
    if (u.bf === -2) {
      if (u.left.bf <= 0) rotateRight(u); //@rotateLL
      else { rotateLeft(u.left); rotateRight(u); } //@rotateLR
    } else if (u.bf === 2) {
      if (u.right.bf >= 0) rotateLeft(u); //@rotateRR
      else { rotateRight(u.right); rotateLeft(u); } //@rotateRL
    }
  }
  delete(key: number) {
    const [victim, path] = find(key); //@searchStep
    if (!victim) return notFound(key); //@notFound
    swapSuccessorIfTwoChildren(victim); //@replaceKey
    removeLeafOrSingleChild(victim); //@deleteNode
    rebalanceBottomUp(path);
  }
  search(key: number) {
    return match ? found(key) : notFound(key); //@found
  }
  traverse(order: Traversal) {
    visitEachNodeInOrder(root, order); //@visit
    return result; //@traverseDone
  }
}`;
