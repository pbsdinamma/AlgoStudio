export const STACK_SOURCE = `export class Stack {
  constructor(private cap: number) {}
  push(value: number) {
    if (size === cap) return overflow(); //@overflow
    arr[++top] = value; //@push
    size++;
  }
  pop() {
    if (size === 0) return underflow(); //@underflow
    const val = arr[top]; //@popRead
    arr[top--] = null; //@popClear
    size--;
    return val;
  }
  peek() {
    if (size === 0) return underflow();
    return arr[top]; //@peek
  }
}`;
