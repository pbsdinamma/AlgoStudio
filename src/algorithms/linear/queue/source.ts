export const QUEUE_SOURCE = `export class Queue {
  constructor(private cap: number) {}
  enqueue(value: number) {
    if (size === cap) return overflow(); //@overflow
    arr[size] = value; //@enqueue
    size++;
    tail = size - 1;
  }
  dequeue() {
    if (size === 0) return underflow(); //@underflow
    const val = arr[0]; //@dequeueRead
    for (let i = 1; i < size; i++) {
      arr[i - 1] = arr[i]; //@shift
    }
    arr[--size] = null; //@clearRear
    tail = size - 1;
    return val;
  }
  front() {
    if (size === 0) return underflow();
    return arr[0]; //@front
  }
}`;
