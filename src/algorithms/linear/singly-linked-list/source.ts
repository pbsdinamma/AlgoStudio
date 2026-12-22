export const SLL_SOURCE = `export class SinglyLinkedList {
  insertHead(val: number) {
    const node = { val, next: head }; //@insertHead
    head = node;
  }
  insertTail(val: number) {
    if (!head) { head = tail = create(val); return; }
    tail.next = create(val); //@insertTail
    tail = tail.next;
  }
  insertAt(idx: number, val: number) {
    if (idx < 0 || idx > size) return invalidIndex(); //@invalidIndex
    const prev = walk(idx - 1); //@walk
    node.next = prev.next; //@link
    prev.next = node;
  }
  deleteAt(idx: number) {
    if (size === 0) return underflow(); //@underflow
    if (idx < 0 || idx >= size) return invalidIndex();
    const prev = walk(idx - 1);
    const victim = prev.next; //@unlink
    prev.next = victim.next;
    remove(victim); //@remove
  }
  search(target: number) {
    for (let cur = head; cur; cur = cur.next) { //@searchStep
      if (cur.val === target) return found(cur); //@found
    }
    return notFound(); //@notFound
  }
  reverse() {
    let prev = null, cur = head; //@reverseInit
    while (cur) {
      const next = cur.next; //@reverseStep
      cur.next = prev;
      prev = cur; cur = next;
    }
    tail = head; head = prev; //@reverseDone
  }
}`;
