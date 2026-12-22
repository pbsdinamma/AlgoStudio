export const LINEAR_PROBING_SOURCE = `export class LinearProbingHashMap {
  insert(key: string, value: string) {
    const start = hash(key) % capacity; //@hash
    let firstTomb = -1;
    for (let step = 0; step < capacity; step++) {
      const idx = (start + step) % capacity; //@probe
      if (slot[idx].status === 'occupied' && slot[idx].key === key) {
        slot[idx].value = value; return; //@update
      }
      if (slot[idx].status === 'tombstone' && firstTomb < 0) firstTomb = idx; //@passTombstone
      if (slot[idx].status === 'empty') break;
    }
    if (target < 0) return tableFull(); //@tableFull
    writeSlot(target, key, value); //@insert
    if (size / capacity > threshold) rehash(nextPrime(capacity * 2)); //@rehash
  }
  search(key: string) {
    const start = hash(key) % capacity;
    for (let step = 0; step < capacity; step++) {
      const idx = (start + step) % capacity;
      if (slot[idx].status === 'empty') return notFound(key); //@notFound
      if (slot[idx].status === 'occupied' && slot[idx].key === key) return found(idx); //@found
    }
    return notFound(key);
  }
  delete(key: string) {
    const idx = findSlot(key);
    slot[idx].status = 'tombstone'; //@tombstone
  }
}`;
