export const DLL_SOURCE = `export class DoublyLinkedList {
  insertHead(val: number) {
    const node = { val, prev: null, next: head }; //@insertHead
    if (head) head.prev = node; else tail = node;
    head = node;
  }
  insertTail(val: number) {
    if (!tail) { head = tail = create(val); return; }
    tail.next = node; node.prev = tail; tail = node; //@insertTail
  }
  insertAt(idx: number, val: number) {
    if (idx < 0 || idx > size) return invalidIndex(); //@invalidIndex
    const cur = walk(idx); //@walk
    node.prev = cur.prev; node.next = cur; //@link
    cur.prev.next = node; cur.prev = node;
  }
  deleteAt(idx: number) {
    if (size === 0) return underflow(); //@underflow
    if (idx < 0 || idx >= size) return invalidIndex();
    const v = walk(idx);
    if (v.prev) v.prev.next = v.next; else head = v.next; //@unlink
    if (v.next) v.next.prev = v.prev; else tail = v.prev;
    remove(v); //@remove
  }
  search(target: number) {
    for (let cur = head; cur; cur = cur.next) { //@searchStep
      if (cur.val === target) return found(cur); //@found
    }
    return notFound(); //@notFound
  }
  reverse() {
    let cur = head; //@reverseInit
    while (cur) {
      [cur.prev, cur.next] = [cur.next, cur.prev]; //@reverseStep
      cur = cur.prev;
    }
    [head, tail] = [tail, head]; //@reverseDone
  }
}`;
