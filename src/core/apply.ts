import type {
  ArrayRole,
  CellDepOverlay,
  ExecEvent,
  Id,
  Item,
  MarkFlag,
  MarkTarget,
  NodeData,
  Op,
  Ref,
  Slot,
  TransientOverlay,
  Value,
} from './types';
import {
  InvariantError,
  bumpVersion,
  cloneFrame,
  cloneItem,
  cloneNodeData,
  framesEqual,
  itemsEqual,
  markTargetKey,
  type World,
} from './world';

/**
 * Compare clock weights (Override 5):
 * - compare = 1 tick
 * - arr.write = 1 tick
 * - arr.swap = 2 ticks (a swap performs two writes)
 * - all other operations = 0 ticks
 */
export function getOpTickCost(op: Op): number {
  switch (op.t) {
    case 'compare':
    case 'arr.write':
      return 1;
    case 'arr.swap':
      return 2;
    default:
      return 0;
  }
}

export function getEventTickCost(event: ExecEvent): number {
  let total = 0;
  for (let i = 0; i < event.ops.length; i++) {
    const op = event.ops[i];
    if (op) {
      total += getOpTickCost(op);
    }
  }
  return total;
}

/**
 * Transient overlays are derived strictly from the last applied event
 * (`events[cursor - 1]`), never stored in World.
 */
export function getTransientOverlay(
  events: readonly ExecEvent[],
  cursor: number,
): TransientOverlay | null {
  if (cursor <= 0 || cursor > events.length) {
    return null;
  }
  const event = events[cursor - 1];
  if (!event) {
    return null;
  }
  const compareRefs: Ref[] = [];
  const cellDeps: CellDepOverlay[] = [];

  for (const op of event.ops) {
    if (op.t === 'compare') {
      compareRefs.push(op.a, op.b);
    } else if (op.t === 'cell' && op.deps.length > 0) {
      cellDeps.push({
        table: op.table,
        r: op.r,
        c: op.c,
        deps: op.deps,
      });
    }
  }

  return {
    line: event.line,
    note: event.note,
    compareRefs,
    cellDeps,
  };
}

function slotPrefix(arr: Id): string {
  return `s:${arr}:`;
}

function hasAnySlotMark(world: World, arr: Id): boolean {
  const prefix = slotPrefix(arr);
  for (const key of world.marks.keys()) {
    if (key.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

function shiftSlotMarks(world: World, arr: Id, fromIndex: number, delta: 1 | -1): void {
  const prefix = slotPrefix(arr);
  const moved: Array<{ index: number; flags: Set<MarkFlag> }> = [];
  for (const [key, flags] of world.marks) {
    if (!key.startsWith(prefix)) continue;
    const index = Number(key.slice(prefix.length));
    if (index >= fromIndex) {
      moved.push({ index, flags });
    }
  }
  if (moved.length === 0) return;
  for (const entry of moved) {
    world.marks.delete(`${prefix}${entry.index}`);
  }
  for (const entry of moved) {
    world.marks.set(`${prefix}${entry.index + delta}`, entry.flags);
  }
}

function assertNodeUnlinkedAndUnmarked(world: World, id: Id): void {
  const outgoing = world.links.get(id);
  if (outgoing && outgoing.size > 0) {
    throw new InvariantError(`Node ${id} still has outgoing links before removal`);
  }
  const incoming = world.incomingLinks.get(id) ?? 0;
  if (incoming > 0) {
    throw new InvariantError(`Node ${id} still has ${incoming} incoming link(s) before removal`);
  }
  const markKey = `n:${id}`;
  if (world.marks.has(markKey)) {
    throw new InvariantError(`Node ${id} still has active marks before removal`);
  }
}

function assertMarkTargetExists(world: World, target: MarkTarget): string {
  switch (target.kind) {
    case 'node':
      if (!world.nodes.has(target.id)) {
        throw new InvariantError(`Mark target node missing: ${target.id}`);
      }
      return `node:${target.id}`;
    case 'edge':
      if (!world.edges.has(target.id)) {
        throw new InvariantError(`Mark target edge missing: ${target.id}`);
      }
      return `edge:${target.id}`;
    case 'slot': {
      const arr = world.arrays.get(target.arr);
      if (!arr || target.i < 0 || target.i >= arr.items.length) {
        throw new InvariantError(`Mark target slot out of bounds: ${target.arr}[${target.i}]`);
      }
      return `arr:${target.arr}`;
    }
    case 'cell': {
      const table = world.tables.get(target.table);
      if (
        !table ||
        target.r < 0 ||
        target.r >= table.rows ||
        target.c < 0 ||
        target.c >= table.cols
      ) {
        throw new InvariantError(
          `Mark target cell out of bounds: ${target.table}[${target.r},${target.c}]`,
        );
      }
      return `table:${target.table}`;
    }
  }
}

function setLink(
  world: World,
  from: Id,
  slot: string,
  expectedPrev: Id | null,
  next: Id | null,
): void {
  if (!world.nodes.has(from)) {
    throw new InvariantError(`Link source node missing: ${from}`);
  }
  if (next !== null && !world.nodes.has(next)) {
    throw new InvariantError(`Link target node missing: ${next}`);
  }

  const slotMap = world.links.get(from);
  const actualPrev = slotMap?.get(slot) ?? null;
  if (actualPrev !== expectedPrev) {
    throw new InvariantError(
      `Link mismatch at ${from}.${slot}: expected ${String(expectedPrev)}, got ${String(actualPrev)}`,
    );
  }

  if (expectedPrev !== null) {
    const prevCount = world.incomingLinks.get(expectedPrev) ?? 0;
    if (prevCount <= 1) {
      world.incomingLinks.delete(expectedPrev);
    } else {
      world.incomingLinks.set(expectedPrev, prevCount - 1);
    }
  }

  if (next === null) {
    if (slotMap) {
      slotMap.delete(slot);
      if (slotMap.size === 0) {
        world.links.delete(from);
      }
    }
  } else {
    let targetMap = slotMap;
    if (!targetMap) {
      targetMap = new Map<string, Id>();
      world.links.set(from, targetMap);
    }
    targetMap.set(slot, next);
    world.incomingLinks.set(next, (world.incomingLinks.get(next) ?? 0) + 1);
  }

  bumpVersion(world, `node:${from}`);
  if (expectedPrev !== null) bumpVersion(world, `node:${expectedPrev}`);
  if (next !== null) bumpVersion(world, `node:${next}`);
}

function setMark(
  world: World,
  target: MarkTarget,
  flag: MarkFlag,
  expectedPrev: boolean,
  next: boolean,
): void {
  const versionKey = assertMarkTargetExists(world, target);
  const key = markTargetKey(target);
  const existing = world.marks.get(key);
  const actualPrev = existing?.has(flag) ?? false;
  if (actualPrev !== expectedPrev) {
    throw new InvariantError(
      `Mark mismatch at ${key}.${flag}: expected ${String(expectedPrev)}, got ${String(actualPrev)}`,
    );
  }

  if (next) {
    let flagSet = existing;
    if (!flagSet) {
      flagSet = new Set<MarkFlag>();
      world.marks.set(key, flagSet);
    }
    flagSet.add(flag);
  } else if (existing) {
    existing.delete(flag);
    if (existing.size === 0) {
      world.marks.delete(key);
    }
  }

  bumpVersion(world, versionKey);
}

function setVar(world: World, name: string, expectedPrev: Slot, next: Slot): void {
  const hasPrev = world.vars.has(name);
  if (hasPrev !== expectedPrev.present) {
    throw new InvariantError(`Var presence mismatch for "${name}"`);
  }
  if (hasPrev && expectedPrev.present && !Object.is(world.vars.get(name), expectedPrev.value)) {
    throw new InvariantError(
      `Var value mismatch for "${name}": expected ${String(expectedPrev.value)}, got ${String(world.vars.get(name))}`,
    );
  }

  if (next.present) {
    world.vars.set(name, next.value);
  } else {
    world.vars.delete(name);
  }
  bumpVersion(world, 'vars');
}

function patchNodeField(
  world: World,
  nodeId: Id,
  structure: NodeData['structure'],
  key: string,
  expectedPrev: Value,
  next: Value,
): void {
  const node = world.nodes.get(nodeId);
  if (!node) {
    throw new InvariantError(`node.patch target missing: ${nodeId}`);
  }
  if (node.structure !== structure) {
    throw new InvariantError(
      `node.patch structure mismatch for ${nodeId}: expected ${structure}, got ${node.structure}`,
    );
  }
  const fields = node.fields as Record<string, Value>;
  if (!Object.prototype.hasOwnProperty.call(fields, key)) {
    throw new InvariantError(`node.patch unknown field "${key}" on ${structure}`);
  }
  if (!Object.is(fields[key], expectedPrev)) {
    throw new InvariantError(
      `node.patch value mismatch on ${nodeId}.${key}: expected ${String(expectedPrev)}, got ${String(fields[key])}`,
    );
  }
  fields[key] = next;
  bumpVersion(world, `node:${nodeId}`);
}

function createArray(
  world: World,
  arrId: Id,
  label: string,
  role: ArrayRole,
  items: readonly Item[],
): void {
  if (world.arrays.has(arrId)) {
    throw new InvariantError(`Array already exists: ${arrId}`);
  }
  world.arrays.set(arrId, {
    id: arrId,
    label,
    role,
    items: items.map(cloneItem),
  });
  bumpVersion(world, `arr:${arrId}`);
}

function destroyArray(
  world: World,
  arrId: Id,
  expectedItems: readonly Item[],
): void {
  const arr = world.arrays.get(arrId);
  if (!arr) {
    throw new InvariantError(`Array missing for destroy: ${arrId}`);
  }
  if (hasAnySlotMark(world, arrId)) {
    throw new InvariantError(`Array ${arrId} still has active slot marks before destroy`);
  }
  if (arr.items.length !== expectedItems.length) {
    throw new InvariantError(`Array ${arrId} length mismatch on destroy`);
  }
  for (let i = 0; i < arr.items.length; i++) {
    const a = arr.items[i];
    const b = expectedItems[i];
    if (!a || !b || !itemsEqual(a, b)) {
      throw new InvariantError(`Array ${arrId} item mismatch at index ${i} on destroy`);
    }
  }
  world.arrays.delete(arrId);
  bumpVersion(world, `arr:${arrId}`);
}

function insertArrayItem(
  world: World,
  arrId: Id,
  index: number,
  item: Item,
): void {
  const arr = world.arrays.get(arrId);
  if (!arr) {
    throw new InvariantError(`Array missing for insert: ${arrId}`);
  }
  if (index < 0 || index > arr.items.length) {
    throw new InvariantError(`arr.insert index out of bounds: ${arrId}[${index}]`);
  }
  shiftSlotMarks(world, arrId, index, 1);
  arr.items.splice(index, 0, cloneItem(item));
  bumpVersion(world, `arr:${arrId}`);
}

function removeArrayItem(
  world: World,
  arrId: Id,
  index: number,
  expectedItem: Item,
): void {
  const arr = world.arrays.get(arrId);
  if (!arr) {
    throw new InvariantError(`Array missing for remove: ${arrId}`);
  }
  const actual = arr.items[index];
  if (!actual || !itemsEqual(actual, expectedItem)) {
    throw new InvariantError(`arr.remove item mismatch at ${arrId}[${index}]`);
  }
  if (world.marks.has(`s:${arrId}:${index}`)) {
    throw new InvariantError(`Slot ${arrId}[${index}] still has active marks before removal`);
  }
  arr.items.splice(index, 1);
  shiftSlotMarks(world, arrId, index + 1, -1);
  bumpVersion(world, `arr:${arrId}`);
}

function swapArrayItems(world: World, arrId: Id, i: number, j: number): void {
  const arr = world.arrays.get(arrId);
  if (!arr) {
    throw new InvariantError(`Array missing for swap: ${arrId}`);
  }
  const left = arr.items[i];
  const right = arr.items[j];
  if (!left || !right) {
    throw new InvariantError(`arr.swap index out of bounds: ${arrId}[${i}, ${j}]`);
  }
  arr.items[i] = right;
  arr.items[j] = left;
  bumpVersion(world, `arr:${arrId}`);
}

function writeArrayValue(
  world: World,
  arrId: Id,
  index: number,
  expectedPrev: Value,
  next: Value,
): void {
  const arr = world.arrays.get(arrId);
  if (!arr) {
    throw new InvariantError(`Array missing for write: ${arrId}`);
  }
  const item = arr.items[index];
  if (!item) {
    throw new InvariantError(`arr.write index out of bounds: ${arrId}[${index}]`);
  }
  if (!Object.is(item.value, expectedPrev)) {
    throw new InvariantError(
      `arr.write value mismatch at ${arrId}[${index}]: expected ${String(expectedPrev)}, got ${String(item.value)}`,
    );
  }
  item.value = next;
  bumpVersion(world, `arr:${arrId}`);
}

function insertNode(world: World, node: NodeData): void {
  if (world.nodes.has(node.id)) {
    throw new InvariantError(`Node already exists: ${node.id}`);
  }
  world.nodes.set(node.id, cloneNodeData(node));
  bumpVersion(world, `node:${node.id}`);
}

function nodeFieldsEqual(
  a: Readonly<Record<string, Value>>,
  b: Readonly<Record<string, Value>>,
): boolean {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) {
    return false;
  }
  for (const key of aKeys) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) {
      return false;
    }
    if (!Object.is(a[key], b[key])) {
      return false;
    }
  }
  return true;
}

function removeNode(world: World, expectedNode: NodeData): void {
  const actual = world.nodes.get(expectedNode.id);
  if (!actual) {
    throw new InvariantError(`Node missing for removal: ${expectedNode.id}`);
  }
  if (actual.structure !== expectedNode.structure) {
    throw new InvariantError(`Node structure mismatch on removal: ${expectedNode.id}`);
  }
  if (
    !nodeFieldsEqual(
      actual.fields as Readonly<Record<string, Value>>,
      expectedNode.fields as Readonly<Record<string, Value>>,
    )
  ) {
    throw new InvariantError(`Node field mismatch on removal: ${expectedNode.id}`);
  }
  assertNodeUnlinkedAndUnmarked(world, expectedNode.id);
  world.nodes.delete(expectedNode.id);
  bumpVersion(world, `node:${expectedNode.id}`);
}

function writeCell(
  world: World,
  tableId: Id,
  r: number,
  c: number,
  expectedPrev: Value,
  next: Value,
): void {
  const table = world.tables.get(tableId);
  if (!table) {
    throw new InvariantError(`Table missing for cell op: ${tableId}`);
  }
  const row = table.cells[r];
  if (!row || c < 0 || c >= table.cols) {
    throw new InvariantError(`cell index out of bounds: ${tableId}[${r},${c}]`);
  }
  if (!Object.is(row[c], expectedPrev)) {
    throw new InvariantError(
      `cell value mismatch at ${tableId}[${r},${c}]: expected ${String(expectedPrev)}, got ${String(row[c])}`,
    );
  }
  row[c] = next;
  bumpVersion(world, `table:${tableId}`);
}

export function applyOp(world: World, op: Op): void {
  switch (op.t) {
    case 'compare':
      world.counters.comparisons += 1;
      world.counters.ticks += 1;
      bumpVersion(world, 'counters');
      return;

    case 'arr.create':
      createArray(world, op.arr, op.label, op.role, op.items);
      return;

    case 'arr.destroy':
      destroyArray(world, op.arr, op.items);
      return;

    case 'arr.insert':
      insertArrayItem(world, op.arr, op.i, op.item);
      return;

    case 'arr.remove':
      removeArrayItem(world, op.arr, op.i, op.item);
      return;

    case 'arr.swap':
      swapArrayItems(world, op.arr, op.i, op.j);
      world.counters.swaps += 1;
      world.counters.ticks += 2;
      bumpVersion(world, 'counters');
      return;

    case 'arr.write':
      writeArrayValue(world, op.arr, op.i, op.prev, op.next);
      world.counters.writes += 1;
      world.counters.ticks += 1;
      bumpVersion(world, 'counters');
      return;

    case 'node.insert':
      insertNode(world, op.node);
      return;

    case 'node.remove':
      removeNode(world, op.node);
      return;

    case 'node.patch':
      patchNodeField(world, op.node, op.structure, op.key, op.prev as Value, op.next as Value);
      return;

    case 'link':
      setLink(world, op.from, op.slot, op.prev, op.next);
      return;

    case 'mark':
      setMark(world, op.target, op.flag, op.prev, op.next);
      return;

    case 'var':
      setVar(world, op.name, op.prev, op.next);
      return;

    case 'frame.push':
      world.frames.push(cloneFrame(op.frame));
      bumpVersion(world, 'frames');
      return;

    case 'frame.pop': {
      const top = world.frames[world.frames.length - 1];
      if (!top || !framesEqual(top, op.frame)) {
        throw new InvariantError(`frame.pop mismatch for frame ${op.frame.id}`);
      }
      world.frames.pop();
      bumpVersion(world, 'frames');
      return;
    }

    case 'frontier.insert': {
      const frontier = world.frontiers.get(op.frontier);
      if (!frontier) {
        throw new InvariantError(`Frontier missing for insert: ${op.frontier}`);
      }
      if (op.index < 0 || op.index > frontier.items.length) {
        throw new InvariantError(`frontier.insert out of bounds: ${op.frontier}[${op.index}]`);
      }
      frontier.items.splice(op.index, 0, cloneItem(op.item));
      bumpVersion(world, `frontier:${op.frontier}`);
      return;
    }

    case 'frontier.remove': {
      const frontier = world.frontiers.get(op.frontier);
      if (!frontier) {
        throw new InvariantError(`Frontier missing for remove: ${op.frontier}`);
      }
      const actual = frontier.items[op.index];
      if (!actual || !itemsEqual(actual, op.item)) {
        throw new InvariantError(`frontier.remove mismatch at ${op.frontier}[${op.index}]`);
      }
      frontier.items.splice(op.index, 1);
      bumpVersion(world, `frontier:${op.frontier}`);
      return;
    }

    case 'cell':
      writeCell(world, op.table, op.r, op.c, op.prev, op.next);
      return;
  }
}

export function revertOp(world: World, op: Op): void {
  switch (op.t) {
    case 'compare':
      world.counters.comparisons -= 1;
      world.counters.ticks -= 1;
      bumpVersion(world, 'counters');
      return;

    case 'arr.create':
      destroyArray(world, op.arr, op.items);
      return;

    case 'arr.destroy':
      createArray(world, op.arr, op.label, op.role, op.items);
      return;

    case 'arr.insert':
      removeArrayItem(world, op.arr, op.i, op.item);
      return;

    case 'arr.remove':
      insertArrayItem(world, op.arr, op.i, op.item);
      return;

    case 'arr.swap':
      swapArrayItems(world, op.arr, op.i, op.j);
      world.counters.swaps -= 1;
      world.counters.ticks -= 2;
      bumpVersion(world, 'counters');
      return;

    case 'arr.write':
      writeArrayValue(world, op.arr, op.i, op.next, op.prev);
      world.counters.writes -= 1;
      world.counters.ticks -= 1;
      bumpVersion(world, 'counters');
      return;

    case 'node.insert':
      removeNode(world, op.node);
      return;

    case 'node.remove':
      insertNode(world, op.node);
      return;

    case 'node.patch':
      patchNodeField(world, op.node, op.structure, op.key, op.next as Value, op.prev as Value);
      return;

    case 'link':
      setLink(world, op.from, op.slot, op.next, op.prev);
      return;

    case 'mark':
      setMark(world, op.target, op.flag, op.next, op.prev);
      return;

    case 'var':
      setVar(world, op.name, op.next, op.prev);
      return;

    case 'frame.push': {
      const top = world.frames[world.frames.length - 1];
      if (!top || !framesEqual(top, op.frame)) {
        throw new InvariantError(`revert frame.push mismatch for frame ${op.frame.id}`);
      }
      world.frames.pop();
      bumpVersion(world, 'frames');
      return;
    }

    case 'frame.pop':
      world.frames.push(cloneFrame(op.frame));
      bumpVersion(world, 'frames');
      return;

    case 'frontier.insert': {
      const frontier = world.frontiers.get(op.frontier);
      if (!frontier) {
        throw new InvariantError(`Frontier missing for revert insert: ${op.frontier}`);
      }
      const actual = frontier.items[op.index];
      if (!actual || !itemsEqual(actual, op.item)) {
        throw new InvariantError(`revert frontier.insert mismatch at ${op.frontier}[${op.index}]`);
      }
      frontier.items.splice(op.index, 1);
      bumpVersion(world, `frontier:${op.frontier}`);
      return;
    }

    case 'frontier.remove': {
      const frontier = world.frontiers.get(op.frontier);
      if (!frontier) {
        throw new InvariantError(`Frontier missing for revert remove: ${op.frontier}`);
      }
      if (op.index < 0 || op.index > frontier.items.length) {
        throw new InvariantError(
          `revert frontier.remove out of bounds: ${op.frontier}[${op.index}]`,
        );
      }
      frontier.items.splice(op.index, 0, cloneItem(op.item));
      bumpVersion(world, `frontier:${op.frontier}`);
      return;
    }

    case 'cell':
      writeCell(world, op.table, op.r, op.c, op.next, op.prev);
      return;
  }
}

export function applyEvent(world: World, event: ExecEvent): void {
  for (let i = 0; i < event.ops.length; i++) {
    const op = event.ops[i];
    if (op) {
      applyOp(world, op);
    }
  }
}

export function revertEvent(world: World, event: ExecEvent): void {
  for (let i = event.ops.length - 1; i >= 0; i--) {
    const op = event.ops[i];
    if (op) {
      revertOp(world, op);
    }
  }
}
