export const SEPARATE_CHAINING_SOURCE = `export class SeparateChainingHashMap {
  insert(key: string, value: string) {
    const idx = hash(key) % capacity; //@hash
    for (let cur = buckets[idx]; cur; cur = cur.next) {
      if (cur.key === key) { cur.value = value; return; } //@update
      probes++;
    }
    if (buckets[idx]) collisions++; //@insertHead
    prependNode(buckets, idx, { key, value });
    size++;
    if (size / capacity > threshold) rehash(nextPrime(capacity * 2)); //@rehash
  }
  search(key: string) {
    const idx = hash(key) % capacity;
    for (let cur = buckets[idx]; cur; cur = cur.next) { //@probe
      if (cur.key === key) return found(cur); //@found
    }
    return notFound(key); //@notFound
  }
  delete(key: string) {
    const idx = hash(key) % capacity;
    unlinkMatchingNode(buckets, idx, key); //@delete
    size--;
  }
}`;
