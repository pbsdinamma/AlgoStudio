export const DEQUE_SOURCE = `export class Deque {
  constructor(private cap: number) {}
  pushFront(value: number) {
    if (size === cap) return overflow(); //@overflow
    head = (head - 1 + cap) % cap; //@pushFront
    arr[head] = value;
    size++;
  }
  pushBack(value: number) {
    if (size === cap) return overflow();
    arr[tail] = value; //@pushBack
    tail = (tail + 1) % cap;
    size++;
  }
  popFront() {
    if (size === 0) return underflow(); //@underflow
    const val = arr[head]; //@popFront
    arr[head] = null;
    head = (head + 1) % cap;
    size--;
    return val;
  }
  popBack() {
    if (size === 0) return underflow();
    tail = (tail - 1 + cap) % cap; //@popBack
    const val = arr[tail];
    arr[tail] = null;
    size--;
    return val;
  }
  peekFront() {
    if (size === 0) return underflow();
    return arr[head]; //@peekFront
  }
  peekBack() {
    if (size === 0) return underflow();
    return arr[(tail - 1 + cap) % cap]; //@peekBack
  }
}`;
