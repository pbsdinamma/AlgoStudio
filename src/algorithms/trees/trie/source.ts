export const TRIE_SOURCE = `export class Trie {
  insert(word: string) {
    let cur = root;
    for (const ch of word) {
      if (!cur.children[ch]) cur.children[ch] = node(ch); //@createNode
      cur = cur.children[ch]; //@step
    }
    if (cur.isEndOfWord) return duplicate(word); //@duplicate
    cur.isEndOfWord = true; //@markEnd
  }
  search(word: string) {
    const node = follow(word);
    return node?.isEndOfWord ? found(word) : notFound(word); //@found
  }
  prefix(pre: string) {
    const node = follow(pre); //@prefixWalk
    return node ? collectWords(node, pre) : []; //@prefixResult
  }
  delete(word: string) {
    if (!exists(word)) return notFound(word); //@notFound
    unmarkEndAndDecrementCounts(word); //@unmarkEnd
    while (cur !== root && !cur.isEndOfWord && noChildren(cur)) {
      removeChild(parent, ch); //@prune
    }
  }
}`;
