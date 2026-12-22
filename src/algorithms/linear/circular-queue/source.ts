export const CIRCULAR_QUEUE_SOURCE = `export class CircularQueue {
  constructor(private cap: number) {}
  enqueue(value: number) {
    if (size === cap) return overflow(); //@overflow
    arr[tail] = value; //@enqueue
    tail = (tail + 1) % cap; //@advanceTail
    size++;
  }
  dequeue() {
    if (size === 0) return underflow(); //@underflow
    const val = arr[head]; //@dequeueRead
    arr[head] = null;
    head = (head + 1) % cap; //@dequeueDone
    size--;
    return val;
  }
  front() {
    if (size === 0) return underflow();
    return arr[head]; //@front
  }
}`;
