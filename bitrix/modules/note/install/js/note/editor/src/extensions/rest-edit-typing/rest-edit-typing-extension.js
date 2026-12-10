import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { ySyncPluginKey } from '@tiptap/y-tiptap';
import { Dom, Event, Type } from 'main.core';
import { normalizeUserColor } from '../../utils/normalize';
import { createAuthorFlag } from './author-flag';
import { buildTypingDecorations, stopGhosts } from './typing-decorations';
import {
	buildTypingPlan,
	exceedsEffect,
	frontAt,
	GHOST_MS,
	HOLD_MS,
	MAX_CHARS,
	MAX_DOC_BLOCKS,
	type TypingPlan,
} from './typing-plan';

export const restEditTypingPluginKey = new PluginKey('note-rest-edit-typing');

export const FADE_MS = 400;
export const FLAG_CLASS = 'note-rest-typing-flag';
export const CARET_CLASS = 'note-rest-typing-caret';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

type Scheduler = {
	now: () => number,
	requestFrame: (callback: () => void) => number,
	cancelFrame: (handle: number) => void,
	reducedMotion: () => boolean,
	// Calls back when the reader asks for less motion; gives the way to stop listening.
	onReducedMotion?: (listener: () => void) => () => void,
};

type Phase = 'ghost' | 'typing' | 'hold' | 'fade';

type Effect = {
	id: number,
	plan: TypingPlan,
	// The Yjs block of each target and its block in the editor; null once a change touched it.
	types: Array<Object>,
	nodes: Array<?Object>,
	// The removed text, shown before the Yjs block it stood in front of (null - the end of the document), or
	// inside that block at the offset where a cut out piece of its text stood.
	ghosts: Array<Ghost>,
	author: { name: string, avatar: ?string, color: string },
	variant: 'user' | 'bitrixgpt',
	startedAt: number,
	ghostMs: number,
	phase: Phase,
	front: number,
};

const defaultScheduler: Scheduler = {
	now: () => performance.now(),
	requestFrame: (callback) => requestAnimationFrame(callback),
	cancelFrame: (handle) => cancelAnimationFrame(handle),
	reducedMotion: () => window.matchMedia?.(REDUCED_MOTION_QUERY).matches === true,
	onReducedMotion: (listener) => {
		const query = window.matchMedia?.(REDUCED_MOTION_QUERY);
		if (!query)
		{
			return () => {};
		}

		const onChange = (event) => {
			if (event.matches)
			{
				listener();
			}
		};
		Event.bind(query, 'change', onChange);

		return () => Event.unbind(query, 'change', onChange);
	},
};

// A piece cut out of a block stands in that block, the target of the effect: it goes when the target is let go.
type Ghost = { anchor: ?Object, text: string, offset?: number, target?: number };

let effectCounter = 0;

const positionsOfDoc: WeakMap<Object, Map<Object, number>> = new WeakMap();

// Where each block of a document stands: found once for a document and kept for every frame drawn on it.
function childPositions(doc: Object): Map<Object, number>
{
	let positions = positionsOfDoc.get(doc);
	if (!positions)
	{
		positions = new Map();
		doc.forEach((child, offset) => positions.set(child, offset));
		positionsOfDoc.set(doc, positions);
	}

	return positions;
}

function isPlainText(node: Object): boolean
{
	if (!node.isTextblock)
	{
		return false;
	}

	let plain = true;
	node.forEach((child) => {
		plain = plain && child.isText;
	});

	return plain;
}

// The first half of a char beyond the basic plane, as an emoji, in a string of UTF-16 units.
function isHighSurrogate(unit: string): boolean
{
	return /^[\uD800-\uDBFF]$/.test(unit);
}

// What joins chars into one: a zero width joiner, a variation selector, a skin tone, a combining mark.
const JOINER = /\u200D|\uFE0E|\uFE0F|\p{Emoji_Modifier}|\p{M}/u;

let graphemes = null;

// The chars of a text, as an emoji of several code points, found one by one; null without Intl.Segmenter.
function graphemesOf(text: string): ?Object
{
	const Segmenter = globalThis.Intl?.Segmenter;
	if (!Segmenter)
	{
		return null;
	}

	graphemes ??= new Segmenter(undefined, { granularity: 'grapheme' });

	return graphemes.segment(text);
}

// A bound of a cut moved out to whole chars: back for its start, on for its end. Without Intl.Segmenter only a
// surrogate pair is kept whole.
function wholeBound(text: string, at: number, segments: ?Object, isStart: boolean): number
{
	if (segments)
	{
		const char = at < text.length ? segments.containing(at) : null;
		if (!char || char.index === at)
		{
			return at;
		}

		return isStart ? char.index : char.index + char.segment.length;
	}

	if (at > 0 && isHighSurrogate(text[at - 1]))
	{
		return isStart ? at - 1 : at + 1;
	}

	return at;
}

// The piece cut out of the text of a block, if the new text is the old one without a single piece.
function cutPiece(oldNode: Object, newNode: Object): ?{ offset: number, text: string }
{
	// The text of a block is compared char by char: a block too long for typing goes without a ghost.
	if (oldNode.content.size > MAX_CHARS || !isPlainText(oldNode) || !isPlainText(newNode))
	{
		return null;
	}

	const before = oldNode.textContent;
	const after = newNode.textContent;
	if (after.length >= before.length)
	{
		return null;
	}

	// The cut is between whole chars: neither a surrogate pair nor an emoji of several code points is split.
	const segments = graphemesOf(before);
	let prefix = 0;
	while (prefix < after.length && before[prefix] === after[prefix])
	{
		prefix++;
	}

	const from = wholeBound(before, prefix, segments, true);

	let suffix = 0;
	while (suffix < after.length - from && before.at(-1 - suffix) === after.at(-1 - suffix))
	{
		suffix++;
	}

	const to = wholeBound(before, before.length - suffix, segments, false);
	if (from + before.length - to !== after.length)
	{
		return null;
	}

	// Without the bounds of whole chars a cut beside a joining char may split one: it is left without a ghost.
	const edges = before.slice(Math.max(0, from - 2), from + 2) + before.slice(Math.max(0, to - 2), to + 2);
	if (!segments && JOINER.test(edges))
	{
		return null;
	}

	const text = before.slice(from, to);

	return text.trim() === '' ? null : { offset: from, text };
}

// Old blocks align with new ones in order, except for the removed and the inserted: the runs of both
// between the same kept blocks are one hunk. A removed block of the type of the block that took its
// place is the old version of that block; the others leave a ghost.
function pairRemovedBlocks(
	before: ?Object,
	removedIndexes: Array<number>,
	doc: Object,
	insertedNodes: Set<Object>,
): { oldNodes: Map<Object, Object>, ghosts: Array<Ghost> }
{
	const oldNodes = new Map();
	const ghosts = [];
	const removed = new Set(removedIndexes);
	if (!before || removedIndexes.some((index) => index >= before.childCount))
	{
		return { oldNodes, ghosts };
	}

	if (before.childCount - removed.size !== doc.childCount - insertedNodes.size)
	{
		return { oldNodes, ghosts };
	}

	let oldIndex = 0;
	let newIndex = 0;
	while (oldIndex < before.childCount || newIndex < doc.childCount)
	{
		const removedRun = [];
		while (oldIndex < before.childCount && removed.has(oldIndex))
		{
			removedRun.push(before.child(oldIndex));
			oldIndex++;
		}

		const insertedRun = [];
		while (newIndex < doc.childCount && insertedNodes.has(doc.child(newIndex)))
		{
			insertedRun.push(doc.child(newIndex));
			newIndex++;
		}

		const anchor = insertedRun[0] ?? (newIndex < doc.childCount ? doc.child(newIndex) : null);
		removedRun.forEach((oldNode, index) => {
			const newNode = insertedRun[index];
			if (newNode && newNode.type === oldNode.type)
			{
				oldNodes.set(newNode, oldNode);
				const piece = cutPiece(oldNode, newNode);
				if (piece)
				{
					ghosts.push({ anchor: newNode, ...piece });
				}
			}
			else if (oldNode.textContent.trim() !== '')
			{
				ghosts.push({ anchor, text: oldNode.textContent });
			}
		});

		oldIndex++;
		newIndex++;
	}

	return { oldNodes, ghosts };
}

type FlagPlace = { pos: number, inText: boolean };

// The end of the text of a block: the flag stands there once the front is through.
function textEnd(node: Object, pos: number): FlagPlace
{
	if (node.isTextblock)
	{
		return { pos: pos + 1 + node.content.size, inText: true };
	}

	let end = null;
	node.descendants((child, childPos) => {
		if (child.isTextblock)
		{
			end = pos + 1 + childPos + 1 + child.content.size;
		}
	});

	return end === null ? { pos: pos + node.nodeSize, inText: false } : { pos: end, inText: true };
}

// The flag and the caret stand at the front: after the last typed char, or at the top of the block the front
// has just reached. Once the front is through, they stay where it stopped. Text is typed only in a textblock,
// the top of a block is between blocks.
function flagPosition(effect: Effect, positions: Array<?number>): ?FlagPlace
{
	if (effect.plan.units.length === 0)
	{
		for (let target = positions.length - 1; target >= 0; target--)
		{
			if (positions[target] !== null)
			{
				return textEnd(effect.nodes[target], positions[target]);
			}
		}

		return null;
	}

	const front = effect.phase === 'ghost' ? 0 : effect.front;
	let position = null;
	let start = 0;
	for (const unit of effect.plan.units)
	{
		const unitStart = start;
		start += unit.weight;
		const pos = positions[unit.target];
		if (pos === null)
		{
			continue;
		}

		if (unitStart >= front)
		{
			return position ?? (unit.kind === 'text' ? { pos: pos + unit.offset, inText: true } : { pos, inText: false });
		}

		if (unit.kind === 'text')
		{
			position = { pos: pos + unit.offset + Math.min(unit.weight, front - unitStart), inText: true };
		}
		else if (unit.offset === 0)
		{
			// The top of a block: a position inside a table or a list between its parts is no place for it.
			position = { pos, inText: false };
		}
	}

	const first = positions.find((pos) => pos !== null);

	return position ?? (first === undefined ? null : { pos: first, inText: false });
}

let enteredFlagId = null;

// One widget for the whole effect: the stable key lets the editor keep its element while the front moves
// within a block, so the flag is not redrawn on every frame; it comes in with an animation only once.
function flagDecoration(effect: Effect, { pos, inText }: FlagPlace): Decoration
{
	return Decoration.widget(
		pos,
		() => {
			const wrapper = document.createElement('span');
			wrapper.className = phaseClass(FLAG_CLASS, effect.phase);
			if (!inText)
			{
				Dom.addClass(wrapper, `${FLAG_CLASS}--between`);
			}

			if (enteredFlagId !== effect.id)
			{
				enteredFlagId = effect.id;
				Dom.addClass(wrapper, `${FLAG_CLASS}--enter`);
			}

			wrapper.setAttribute('contenteditable', 'false');
			wrapper.setAttribute('aria-hidden', 'true');
			const caret = document.createElement('span');
			caret.className = CARET_CLASS;
			wrapper.append(caret, createAuthorFlag({ ...effect.author, variant: effect.variant }));

			return wrapper;
		},
		{ side: 1, key: `note-rest-typing-flag-${effect.id}-${inText ? 'text' : 'block'}`, ignoreSelection: true },
	);
}

function phaseClass(base: string, phase: Phase): string
{
	return phase === 'hold' || phase === 'fade' ? `${base} ${base}--${phase}` : base;
}

function yMapping(state: Object): ?Map<Object, Object>
{
	return ySyncPluginKey.getState(state)?.binding?.mapping ?? null;
}

// The decorations of a frame of the effect, from the blocks the effect already knows.
function frameDecorations(state: Object, effect: Effect): Array<Decoration>
{
	const doc = state.doc;
	const mapping = yMapping(state);
	const children = childPositions(doc);
	const positions = effect.nodes.map((node) => (node ? children.get(node) ?? null : null));
	const ghosts = effect.ghosts
		.map(({ anchor, text, offset, target }) => {
			if (target !== undefined)
			{
				const pos = positions[target];

				return { pos: pos === null || pos === undefined ? undefined : pos + 1 + offset, text, block: false };
			}

			return { pos: anchor ? children.get(mapping?.get(anchor)) : doc.content.size, text, block: true };
		})
		.filter(({ pos }) => pos !== undefined)
	;

	const { plan, front, phase, nodes } = effect;
	const decorations = buildTypingDecorations(doc, positions, plan, front, ghosts, phase, nodes);
	const flag = flagPosition(effect, positions);
	if (flag !== null)
	{
		decorations.push(flagDecoration(effect, flag));
	}

	return decorations;
}

function decorationKey(decoration: Decoration): string
{
	return `${decoration.from}:${decoration.to}:${decoration.spec.part ?? decoration.spec.key}`;
}

// The next frame of the same document changes the set only where the front went: building the whole set anew
// walks every block of the document for every decoration.
function nextFrameSet(
	set: DecorationSet,
	previous: Array<Decoration>,
	next: Array<Decoration>,
	doc: Object,
): DecorationSet
{
	const nextKeys = new Set(next.map((decoration) => decorationKey(decoration)));
	const previousKeys = new Set(previous.map((decoration) => decorationKey(decoration)));
	const gone = previous.filter((decoration) => !nextKeys.has(decorationKey(decoration)));
	const added = next.filter((decoration) => !previousKeys.has(decorationKey(decoration)));

	return set.remove(gone).add(doc, added);
}

// Same text, marks and structure: the plan of a target holds for it whatever its attributes are, and the
// table plugin writes measured column widths into a new table right after it arrives.
function sameShape(node: Object, other: Object): boolean
{
	if (node.type !== other.type || node.text !== other.text || node.childCount !== other.childCount)
	{
		return false;
	}

	if (node.marks.length !== other.marks.length || node.marks.some((mark, index) => !mark.eq(other.marks[index])))
	{
		return false;
	}

	for (let index = 0; index < node.childCount; index++)
	{
		if (!sameShape(node.child(index), other.child(index)))
		{
			return false;
		}
	}

	return true;
}

// Finds the block of each target in the changed document: through its Yjs block after a remote change,
// which rebuilds every block, and through the steps after a local one, which leaves the Yjs mapping on
// a node the document no longer has (the editor writes to Yjs after the transaction). A change of the
// text or the structure of the block opens the target whole.
function followTargets(effect: Effect, tr: Object, before: Object, state: Object): ?Effect
{
	const mapping = yMapping(state);
	const children = childPositions(state.doc);
	const oldChildren = childPositions(before);
	let changed = false;
	const nodes = effect.nodes.map((node, index) => {
		if (!node)
		{
			return null;
		}

		let current = mapping?.get(effect.types[index]);
		if (!children.has(current) && oldChildren.has(node))
		{
			const { pos, deleted } = tr.mapping.mapResult(oldChildren.get(node), 1);
			current = deleted ? null : state.doc.nodeAt(pos);
		}

		if (current === node)
		{
			return node;
		}

		changed = true;

		return current && children.has(current) && sameShape(current, node) ? current : null;
	});

	if (!changed)
	{
		return effect;
	}

	return nodes.some(Boolean) || effect.phase === 'ghost' ? { ...effect, nodes } : null;
}

type HiddenRange = { target: number, from: number, to: number, node: boolean, blockStart: boolean };

// The targets the selection touches at all, by their bounds: the hidden part is looked for only in them.
function touchedTargets(effect: Effect, doc: Object, selection: Object): Map<number, number>
{
	const children = childPositions(doc);
	const touched = new Map();
	effect.nodes.forEach((node, target) => {
		const pos = node ? children.get(node) : undefined;
		if (pos !== undefined && selection.to >= pos && selection.from <= pos + node.nodeSize)
		{
			touched.set(target, pos);
		}
	});

	return touched;
}

// What of the touched targets is still behind the front, in the positions of the document: the text not typed
// yet, and the whole of a block the front has not reached. The grid of a table shows with it, only its text
// waits.
function hiddenRanges(effect: Effect, doc: Object, selection: Object): Array<HiddenRange>
{
	if (effect.phase !== 'ghost' && effect.phase !== 'typing')
	{
		return [];
	}

	const touched = touchedTargets(effect, doc, selection);
	if (touched.size === 0)
	{
		return [];
	}

	const front = effect.phase === 'ghost' ? 0 : effect.front;
	const ranges = [];
	let start = 0;
	for (const unit of effect.plan.units)
	{
		const unitStart = start;
		start += unit.weight;
		const pos = touched.get(unit.target);
		if (pos === undefined)
		{
			continue;
		}

		const target = effect.nodes[unit.target];
		const from = pos + unit.offset;
		if (unit.kind === 'text')
		{
			const open = Math.max(0, Math.min(unit.weight, front - unitStart));
			if (open < unit.weight)
			{
				// Nothing of its textblock shows before it: its start is hidden as well.
				const blockStart = open === 0 && target.resolve(unit.offset - 1).parentOffset === 0;
				ranges.push({ target: unit.target, from: from + open, to: from + unit.weight, node: false, blockStart });
			}

			continue;
		}

		const hidden = front <= unitStart ? (unit.offset === 0 ? target : target.nodeAt(unit.offset - 1)) : null;
		if (hidden && !(unit.kind === 'enter' && unit.offset > 0 && hidden.type.spec.tableRole))
		{
			ranges.push({ target: unit.target, from, to: from + hidden.nodeSize, node: true, blockStart: false });
		}
	}

	return ranges;
}

// A caret is in hidden text when there is hidden text right before it, or it starts a textblock nothing of which
// shows yet: right after the typed text it is still with the visible. A caret is in a hidden block when it is
// inside it. A selection of text or of a node (an image taken by the arrows), when it takes in anything hidden.
function isSelectedHidden(selection: Object, range: HiddenRange): boolean
{
	if (!selection.empty)
	{
		return selection.from < range.to && selection.to > range.from;
	}

	const caret = selection.from;
	if (range.node)
	{
		return caret > range.from && caret < range.to;
	}

	return (caret > range.from && caret <= range.to) || (caret === range.from && range.blockStart);
}

// The local selection is in the part of a target still behind the front (Tab into a table cell, a click, the
// caret that was there when the edit came or the focus came back): the target opens whole, as on input, and
// the selection stays where it is. Moving over the text already typed keeps the effect.
function revealSelected(effect: Effect, state: Object): ?Effect
{
	const selected = new Set(
		hiddenRanges(effect, state.doc, state.selection)
			.filter((range) => isSelectedHidden(state.selection, range))
			.map(({ target }) => target),
	);
	if (selected.size === 0)
	{
		return effect;
	}

	const nodes = effect.nodes.map((node, index) => (selected.has(index) ? null : node));

	return nodes.some(Boolean) || effect.phase === 'ghost' ? { ...effect, nodes } : null;
}

// Less motion asked for while the edit is played: what is behind the front opens at once, the ghosts go,
// and the edit stays lit up for the hold from now on.
function stillEffect(effect: Effect, now: number): Effect
{
	return {
		...effect,
		plan: buildTypingPlan([], { reducedMotion: true }),
		ghosts: [],
		ghostMs: 0,
		startedAt: now,
		phase: 'hold',
		front: 0,
	};
}

function phaseAt(effect: Effect, elapsed: number): ?{ phase: Phase, front: number }
{
	const { plan, ghostMs, nodes } = effect;
	if (elapsed < ghostMs)
	{
		return { phase: 'ghost', front: 0 };
	}

	if (nodes.length === 0)
	{
		return null;
	}

	const typingEnd = ghostMs + plan.durationMs;
	if (elapsed < typingEnd)
	{
		return { phase: 'typing', front: frontAt(plan, elapsed - ghostMs) };
	}

	if (elapsed < typingEnd + HOLD_MS)
	{
		return { phase: 'hold', front: plan.total };
	}

	if (elapsed < typingEnd + HOLD_MS + FADE_MS)
	{
		return { phase: 'fade', front: plan.total };
	}

	return null;
}

function findType(mapping: ?Map<Object, Object>, node: Object): ?Object
{
	for (const [type, mapped] of mapping ?? [])
	{
		if (mapped === node)
		{
			return type;
		}
	}

	return null;
}

function createEffect(view: Object, event: Object, scheduler: Scheduler, before: ?Object): ?Effect
{
	const doc = view.state.doc;
	const mapping = yMapping(view.state);
	const children = childPositions(doc);
	const targets = (event.inserted ?? [])
		.map((type) => ({ type, node: mapping?.get(type) }))
		.filter(({ node }) => node && children.has(node))
		.sort((a, b) => children.get(a.node) - children.get(b.node))
	;
	const inserted = targets.map(({ node }) => node);
	const typeOfNode = new Map(targets.map(({ type, node }) => [node, type]));
	const nodeOfType = (node) => (node ? typeOfNode.get(node) ?? findType(mapping, node) : null);

	const consistent = event.consistent === true;
	const { oldNodes, ghosts } = consistent
		? pairRemovedBlocks(before, event.removedIndexes ?? [], doc, new Set(inserted))
		: { oldNodes: new Map(), ghosts: [] };

	if (inserted.length === 0 && ghosts.length === 0)
	{
		return null;
	}

	// Too large an edit, or an edit of too long an article, is only lit up: a frame would not carry it.
	const animated = consistent
		&& !scheduler.reducedMotion()
		&& !exceedsEffect(inserted, ghosts.length)
		&& doc.childCount <= MAX_DOC_BLOCKS
	;
	const plan = buildTypingPlan(
		inserted.map((node) => ({ node, oldNode: oldNodes.get(node) ?? null })),
		{ reducedMotion: !animated },
	);
	effectCounter++;

	return {
		id: effectCounter,
		plan,
		types: targets.map(({ type }) => type),
		nodes: inserted,
		ghosts: animated ? ghosts.map((ghost) => (ghost.offset === undefined
			? { ...ghost, anchor: nodeOfType(ghost.anchor) }
			: { ...ghost, anchor: null, target: inserted.indexOf(ghost.anchor) })) : [],
		author: {
			name: String(event.author?.name ?? ''),
			avatar: event.author?.avatar || null,
			color: normalizeUserColor(event.author?.color),
		},
		variant: event.source === 'bitrixgpt' ? 'bitrixgpt' : 'user',
		startedAt: scheduler.now(),
		ghostMs: animated && ghosts.length > 0 ? GHOST_MS : 0,
		phase: 'ghost',
		front: 0,
	};
}

// The flag keeps its element from phase to phase, so the phase reaches it as a class on that element.
function syncFlagPhase(view: Object): void
{
	const phase = restEditTypingPluginKey.getState(view.state)?.effect?.phase;
	const flag = view.dom.querySelector(`.${FLAG_CLASS}`);
	if (!phase || !flag)
	{
		return;
	}

	for (const name of ['hold', 'fade'])
	{
		if (phase === name)
		{
			Dom.addClass(flag, `${FLAG_CLASS}--${name}`);
		}
		else
		{
			Dom.removeClass(flag, `${FLAG_CLASS}--${name}`);
		}
	}
}

// Drives the effect: starts it on a REST edit, moves it on every frame, stops it with the editor.
function createEffectView(provider: Object, scheduler: Scheduler): (editorView: Object) => Object
{
	return (editorView) => {
		let frame = null;
		// The document before the last remote change, for the REST edit that may follow it in the same task.
		let remoteBefore = null;
		let remoteChanges = 0;

		const dispatch = (meta: Object): void => {
			if (editorView.isDestroyed)
			{
				return;
			}

			editorView.dispatch(
				editorView.state.tr.setMeta(restEditTypingPluginKey, meta).setMeta('addToHistory', false),
			);
		};

		const tick = (): void => {
			frame = null;
			const effect = restEditTypingPluginKey.getState(editorView.state)?.effect;
			if (!effect || editorView.isDestroyed)
			{
				return;
			}

			const next = phaseAt(effect, scheduler.now() - effect.startedAt);
			if (!next)
			{
				dispatch({ start: null });

				return;
			}

			if (next.phase !== effect.phase || next.front !== effect.front)
			{
				dispatch({ tick: { id: effect.id, ...next } });
			}

			frame = scheduler.requestFrame(tick);
		};

		const unwatchMotion = Type.isFunction(scheduler.onReducedMotion)
			? scheduler.onReducedMotion(() => {
				const effect = restEditTypingPluginKey.getState(editorView.state)?.effect;
				if (!effect || editorView.isDestroyed || (effect.phase !== 'ghost' && effect.phase !== 'typing'))
				{
					return;
				}

				stopGhosts();
				dispatch({ still: { id: effect.id, startedAt: scheduler.now() } });
			})
			: null;

		const unsubscribe = provider.onRestEdit((event) => {
			if (editorView.isDestroyed)
			{
				return;
			}

			const created = createEffect(editorView, event, scheduler, remoteBefore);
			remoteBefore = null;
			// The reader's caret may already stand where the edit came: that text is not taken from under it.
			const effect = created && editorView.hasFocus() ? revealSelected(created, editorView.state) : created;
			if (frame !== null)
			{
				scheduler.cancelFrame(frame);
				frame = null;
			}

			// The edit is already on the screen: the first frame of the effect goes out in the same task,
			// before the browser paints the new blocks.
			dispatch({ start: effect });
			if (effect)
			{
				tick();
			}
		});

		return {
			update(view, prevState)
			{
				const changes = restEditTypingPluginKey.getState(view.state)?.remoteChanges ?? 0;
				if (changes !== remoteChanges)
				{
					// The event of a REST edit comes right after its change, in the same task: a change with
					// no event does not keep the old document past it.
					remoteChanges = changes;
					remoteBefore = prevState.doc;
					queueMicrotask(() => {
						remoteBefore = null;
					});
				}

				syncFlagPhase(view);
			},
			destroy()
			{
				unsubscribe();
				unwatchMotion?.();
				if (frame !== null)
				{
					scheduler.cancelFrame(frame);
					frame = null;
				}
			},
		};
	};
}

function createRestEditTypingPlugin(provider: Object, scheduler: Scheduler): Plugin
{
	return new Plugin({
		key: restEditTypingPluginKey,
		state: {
			init: () => ({ effect: null, decorations: DecorationSet.empty, frame: null, remoteChanges: 0 }),
			apply(tr, value, oldState, newState)
			{
				const { effect: previousEffect, decorations: previousDecorations, frame: previousFrame } = value;
				let { remoteChanges } = value;
				let effect = previousEffect;
				const ySync = tr.getMeta(ySyncPluginKey);
				if (tr.docChanged && ySync?.isChangeOrigin)
				{
					remoteChanges++;
				}

				const meta = tr.getMeta(restEditTypingPluginKey);
				if (meta?.start !== undefined)
				{
					effect = meta.start;
				}
				else if (meta?.tick && effect?.id === meta.tick.id)
				{
					effect = { ...effect, phase: meta.tick.phase, front: meta.tick.front };
				}
				else if (meta?.still && effect?.id === meta.still.id)
				{
					effect = stillEffect(effect, meta.still.startedAt);
				}

				if (effect && tr.docChanged)
				{
					effect = followTargets(effect, tr, oldState.doc, newState);
				}

				// The focus coming back keeps the selection where it was: it is looked at as a moved one.
				const selectionMoved = !oldState.selection.eq(newState.selection) || Boolean(tr.getMeta('focus'));
				if (effect && !meta && !ySync && selectionMoved)
				{
					effect = revealSelected(effect, newState);
				}

				// Input beside the targets moves the decorations of the frame, the frame stays the same. A change
				// through Yjs rebuilds the whole document, it gets the frame anew.
				if (!meta && effect === previousEffect && (!tr.docChanged || !ySync))
				{
					// DecorationSet.map takes a ProseMirror mapping, not a callback.
					// eslint-disable-next-line unicorn/no-array-callback-reference, unicorn/no-array-method-this-argument
					const decorations = tr.docChanged ? previousDecorations.map(tr.mapping, tr.doc) : previousDecorations;

					// The frame no longer tells where the moved decorations are: the next one is built whole.
					return { effect, decorations, frame: tr.docChanged ? null : previousFrame, remoteChanges };
				}

				if (!effect)
				{
					return { effect, decorations: DecorationSet.empty, frame: null, remoteChanges };
				}

				const frame = frameDecorations(newState, effect);
				const decorations = previousFrame && !tr.docChanged && previousEffect?.id === effect.id
					? nextFrameSet(previousDecorations, previousFrame, frame, newState.doc)
					// The set takes the decorations out of the array it is given: the frame keeps its own.
					: DecorationSet.create(newState.doc, [...frame]);

				return { effect, decorations, frame, remoteChanges };
			},
		},
		props: {
			decorations(state)
			{
				return this.getState(state)?.decorations ?? DecorationSet.empty;
			},
			attributes(state)
			{
				const effect = this.getState(state)?.effect;
				if (!effect)
				{
					return {};
				}

				const variantClass = effect.variant === 'bitrixgpt' ? ' note-rest-typing--bitrixgpt' : '';
				const staticClass = effect.plan.mode === 'static' ? ' note-rest-typing--static' : '';

				return {
					class: `note-rest-typing${variantClass}${staticClass}`,
					style: `--rest-author-color: ${effect.author.color}`,
				};
			},
		},
		view: createEffectView(provider, scheduler),
	});
}

/**
 * Plays a live REST edit of the open article: the changed blocks appear behind a typing front with the
 * author's flag, are lit up for a while and fade. Only decorations: the document is not touched.
 */
export function createRestEditTypingExtension({ provider, scheduler = defaultScheduler }: {
	provider: Object,
	scheduler?: Scheduler,
}): Extension
{
	return Extension.create({
		name: 'noteRestEditTyping',
		addProseMirrorPlugins(): Array<Plugin>
		{
			if (!Type.isFunction(provider?.onRestEdit))
			{
				return [];
			}

			return [createRestEditTypingPlugin(provider, scheduler)];
		},
	});
}
