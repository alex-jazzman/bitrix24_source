import { Decoration } from '@tiptap/pm/view';
import { Dom, Event, Type } from 'main.core';
import { FRESH_MS, GHOST_COLLAPSE_MS, GHOST_FADE_MS, MAX_NODES, type TypingPlan } from './typing-plan';

export const HIDDEN_CLASS = 'note-rest-typing-hidden';
export const PENDING_CLASS = 'note-rest-typing-pending';
export const ENTER_CLASS = 'note-rest-typing-enter';
export const REVEAL_CLASS = 'note-rest-typing-reveal';
export const HIGHLIGHT_CLASS = 'note-rest-typing-highlight';
export const FRESH_CLASS = 'note-rest-typing-highlight--fresh';
export const OUTLINE_CLASS = 'note-rest-typing-outline';
export const FADE_CLASS = 'note-rest-typing-fade';
export const GHOST_CLASS = 'note-rest-typing-ghost';
export const CODE_CLASS = 'note-rest-typing-code';
export const CODE_LINES_VAR = '--note-rest-code-lines';

type TypingPhase = 'ghost' | 'typing' | 'hold' | 'fade';
type Ghost = { pos: number, text: string, block: boolean };
// A target and where it stands: what is inside it is found from it, not from the top of a long document.
type Place = { node: Object, pos: number };

// Every decoration names its part: with its range, the part tells one decoration of a frame from another,
// so the next frame changes only what is new.
function inline(from: number, to: number, className: string): Decoration
{
	const spec = { inclusiveStart: false, inclusiveEnd: false, part: className };

	return Decoration.inline(from, to, { class: className }, spec);
}

function nodeIn(place: Place, pos: number): ?Object
{
	return pos === place.pos ? place.node : place.node.nodeAt(pos - place.pos - 1);
}

function nodeDecoration(place: Place, pos: number, className: string): ?Decoration
{
	const node = nodeIn(place, pos);

	return node ? Decoration.node(pos, pos + node.nodeSize, { class: className }, { part: className }) : null;
}

let pendingGhosts: Array<HTMLElement> = [];
const ghostAnimations: Set<Animation> = new Set();

function isGhost(element: ?Element): boolean
{
	return Boolean(element) && Dom.hasClass(element, GHOST_CLASS);
}

// The room between the kept neighbors of a run of ghosts: from the block before it, or the top of the document,
// to the block after it, or the end of the document. Other runs lie outside it, so it changes with this run only.
function roomOf(first: HTMLElement): number
{
	const previous = first.previousElementSibling;
	let next = first.nextElementSibling;
	while (isGhost(next))
	{
		next = next.nextElementSibling;
	}

	const parent = first.parentElement.getBoundingClientRect();
	const top = previous ? previous.getBoundingClientRect().bottom : parent.top;
	const bottom = next ? next.getBoundingClientRect().top : parent.bottom;

	return bottom - top;
}

/**
 * The ghosts fade, then their height and the gap they hold close smoothly: when a widget leaves the page it
 * takes no room any more, and the text below does not jump. The gap is what a run of ghosts adds between its
 * neighbors beyond its own height, the margins it keeps from collapsing: the room between the neighbors with
 * and without the run, measured once for all the ghosts of a frame - every read first, then every write.
 */
function collapseGhosts(): void
{
	const elements = pendingGhosts.filter((element) => element.isConnected && Type.isFunction(element.animate));
	pendingGhosts = [];
	const firsts = elements.filter((element) => !isGhost(element.previousElementSibling));
	const heights = elements.map((element) => element.getBoundingClientRect().height);
	const runHeights = firsts.map((first) => {
		let height = 0;
		for (let element = first; isGhost(element); element = element.nextElementSibling)
		{
			height += element.getBoundingClientRect().height;
		}

		return height;
	});
	const withGhosts = firsts.map((first) => roomOf(first));

	elements.forEach((element) => Dom.style(element, 'display', 'none'));
	const withoutGhosts = firsts.map((first) => roomOf(first));
	elements.forEach((element) => Dom.style(element, 'display', null));

	const gaps = new Map(firsts.map((first, index) => [
		first,
		Math.max(0, withGhosts[index] - withoutGhosts[index] - runHeights[index]),
	]));
	const fade = { duration: GHOST_FADE_MS, easing: 'ease-out', fill: 'forwards' };
	const collapse = {
		delay: GHOST_FADE_MS,
		duration: GHOST_COLLAPSE_MS,
		easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
		fill: 'forwards',
	};
	elements.forEach((element, index) => {
		const gap = gaps.get(element) ?? 0;
		const animations = [
			element.animate([{ opacity: 1 }, { opacity: 0 }], fade),
			element.animate(
				[{ height: `${heights[index]}px`, marginTop: '0px' }, { height: '0px', marginTop: `${-gap}px` }],
				collapse,
			),
		];
		animations.forEach((animation) => {
			ghostAnimations.add(animation);
			Event.bind(animation, 'finish', () => ghostAnimations.delete(animation));
		});
	});
}

// The ghosts stop where they are: the motion is no longer wanted.
export function stopGhosts(): void
{
	pendingGhosts = [];
	ghostAnimations.forEach((animation) => animation.cancel());
	ghostAnimations.clear();
}

function collapseGhost(element: HTMLElement): void
{
	pendingGhosts.push(element);
	if (pendingGhosts.length === 1)
	{
		requestAnimationFrame(collapseGhosts);
	}
}

function ghostDecoration(ghost: Ghost, index: number): Decoration
{
	return Decoration.widget(
		ghost.pos,
		() => {
			const element = document.createElement(ghost.block ? 'div' : 'span');
			element.className = ghost.block ? `${GHOST_CLASS} ${GHOST_CLASS}--block` : GHOST_CLASS;
			element.setAttribute('aria-hidden', 'true');
			element.setAttribute('contenteditable', 'false');
			if (ghost.block)
			{
				const text = document.createElement('div');
				text.className = `${GHOST_CLASS}__text`;
				text.textContent = ghost.text;
				element.append(text);
				collapseGhost(element);
			}
			else
			{
				element.textContent = ghost.text;
			}

			return element;
		},
		{ side: -1, key: `note-rest-typing-ghost-${index}-${ghost.pos}`, ignoreSelection: true },
	);
}

// A block with a frame of its own (code, table, quote, callout) or an indivisible one gets an outline:
// a marker would light its text only. A list is text, it gets the marker.
function isFramed(node: Object): boolean
{
	if (node.type.spec.code === true || (node.isAtom && node.isBlock))
	{
		return true;
	}

	return !node.isTextblock && !/list$/i.test(node.type.name);
}

// The text of code keeps its own colors: its block is outlined instead.
function isMarkable(place: Place, pos: number): boolean
{
	return place.node.resolve(pos - place.pos - 1).parent.type.spec.code !== true;
}

// The line numbers of a code block show as far as its text is typed: the block has its final look from the
// first frame, and nothing appears after the typing.
function codeLinesDecoration(place: Place, typedEnd: number): ?Decoration
{
	const $pos = place.node.resolve(typedEnd - place.pos - 1);
	const code = $pos.parent;
	if (code.type.spec.code !== true)
	{
		return null;
	}

	const typed = $pos.parentOffset;
	const lines = typed > 0 ? code.textBetween(0, typed).split('\n').length : 0;
	const pos = $pos.depth === 0 ? place.pos : place.pos + 1 + $pos.before();

	return Decoration.node(
		pos,
		pos + code.nodeSize,
		{ class: CODE_CLASS, style: `${CODE_LINES_VAR}: ${lines}` },
		{ part: `${CODE_CLASS}:${lines}` },
	);
}

function unitDecorations(place: Place, start: number, unit: Object, front: number): Array<Decoration>
{
	const reached = front > start;
	if (unit.kind === 'enter' && unit.from > place.pos && nodeIn(place, unit.from)?.type.spec.tableRole)
	{
		// The grid of a table is its frame: rows and cells show with the table, only their text waits.
		return [];
	}

	if (unit.kind === 'enter' || unit.kind === 'atom')
	{
		const reachedClass = unit.kind === 'enter' ? ENTER_CLASS : REVEAL_CLASS;
		const decoration = nodeDecoration(place, unit.from, reached ? reachedClass : HIDDEN_CLASS);

		return decoration ? [decoration] : [];
	}

	const open = Math.max(0, Math.min(unit.weight, front - start));
	if (open >= unit.weight)
	{
		return [];
	}

	const pending = inline(unit.from + open, unit.from + unit.weight, PENDING_CLASS);
	const lines = codeLinesDecoration(place, unit.from + open);

	return lines ? [pending, lines] : [pending];
}

function markerClass(fresh: boolean, phase: TypingPhase): string
{
	if (phase === 'fade')
	{
		return `${HIGHLIGHT_CLASS} ${FADE_CLASS}`;
	}

	return fresh && phase === 'typing' ? `${HIGHLIGHT_CLASS} ${FRESH_CLASS}` : HIGHLIGHT_CLASS;
}

// The whole text of a block: no typing, or a block that appeared at once. Up to `limit` markers.
function wholeMarkers({ node, pos }: Place, phase: TypingPhase, limit: number = MAX_NODES): Array<Decoration>
{
	const markers = [];
	const mark = (textblock: Object, textblockPos: number): void => {
		if (textblock.content.size > 0 && textblock.type.spec.code !== true)
		{
			const from = textblockPos + 1;
			const to = from + textblock.content.size;
			markers.push(inline(from, to, markerClass(false, phase)));
		}
	};

	if (node.isTextblock)
	{
		mark(node, pos);
	}
	else
	{
		node.descendants((child, childPos) => {
			if (markers.length >= limit)
			{
				return false;
			}

			if (child.isTextblock)
			{
				mark(child, pos + 1 + childPos);

				return false;
			}

			return true;
		});
	}

	return markers;
}

/**
 * The marker over the typed text: the text just behind the front is fresh and brighter, the text before it
 * has dried. The split stays the same from the last frame of typing on, so the fresh part dries in place.
 */
function typedMarkers(
	places: Array<?Place>,
	plan: TypingPlan,
	front: number,
	phase: TypingPhase,
): Array<Decoration>
{
	const markers = [];
	const freshWeight = Math.max(1, Math.ceil(plan.total * FRESH_MS / Math.max(1, plan.durationMs)));
	const freshFrom = front - freshWeight;
	let start = 0;
	for (const unit of plan.units)
	{
		const unitStart = start;
		start += unit.weight;
		const place = places[unit.target];
		if (!place || front <= unitStart)
		{
			continue;
		}

		if (plan.mode === 'cascade')
		{
			// A whole block appeared at once.
			markers.push(...wholeMarkers(place, phase));

			continue;
		}

		if (unit.kind !== 'text')
		{
			continue;
		}

		const from = place.pos + unit.offset;
		if (!isMarkable(place, from))
		{
			continue;
		}

		const open = Math.min(unit.weight, front - unitStart);
		const split = Math.max(0, Math.min(open, freshFrom - unitStart));
		if (split > 0)
		{
			markers.push(inline(from, from + split, markerClass(false, phase)));
		}

		if (open > split)
		{
			markers.push(inline(from + split, from + open, markerClass(true, phase)));
		}
	}

	return markers;
}

/**
 * Decorations of one frame of the typing effect: everything behind the front is invisible but keeps its
 * place, a container fades in when the front enters it, an indivisible block when the front reaches it.
 * The typed text is marked line by line, a framed block is outlined.
 * `positions` are the positions of the plan's targets in `doc`, `null` for a target that is gone; `nodes`, when
 * known, their blocks.
 */
export function buildTypingDecorations(
	doc: Object,
	positions: Array<?number>,
	plan: TypingPlan,
	front: number,
	ghosts: Array<Ghost>,
	phase: TypingPhase,
	nodes: ?Array<?Object> = null,
): Array<Decoration>
{
	const places = positions.map((pos, target) => {
		const node = pos === null || pos === undefined ? null : nodes?.[target] ?? doc.nodeAt(pos);

		return node ? { node, pos } : null;
	});
	const decorations = [];
	const isTyping = phase === 'ghost' || phase === 'typing';
	const effectiveFront = phase === 'ghost' ? 0 : front;
	const reachedTargets = new Set();

	if (isTyping)
	{
		let start = 0;
		for (const unit of plan.units)
		{
			const unitStart = start;
			start += unit.weight;

			const place = places[unit.target];
			if (!place)
			{
				continue;
			}

			if (effectiveFront > unitStart)
			{
				reachedTargets.add(unit.target);
			}

			const placed = { ...unit, from: place.pos + unit.offset };
			decorations.push(...unitDecorations(place, unitStart, placed, effectiveFront));
		}
	}

	if (phase === 'ghost')
	{
		ghosts.forEach((ghost, index) => decorations.push(ghostDecoration(ghost, index)));

		return decorations;
	}

	const typed = plan.units.length > 0;
	if (typed)
	{
		decorations.push(...typedMarkers(places, plan, isTyping ? effectiveFront : plan.total, phase));
	}

	// While typing, a block is outlined only once the front is in it: an outline ahead of the front
	// would show the block before its text.
	// A block the front does not walk (all of them without typing, a changed one in a cascade) is lit up whole,
	// only as far as a frame may carry: such an edit may be of any size.
	const outlineClass = phase === 'fade' ? `${OUTLINE_CLASS} ${FADE_CLASS}` : OUTLINE_CLASS;
	const walkedTargets = new Set(plan.units.map(({ target }) => target));
	let budget = MAX_NODES;
	places.forEach((place, target) => {
		if (!place || budget <= 0)
		{
			return;
		}

		if (!walkedTargets.has(target))
		{
			const markers = wholeMarkers(place, phase, budget);
			budget -= markers.length + 1;
			decorations.push(...markers);
		}

		if (!isFramed(place.node) || (phase === 'typing' && walkedTargets.has(target) && !reachedTargets.has(target)))
		{
			return;
		}

		const decoration = nodeDecoration(place, place.pos, outlineClass);
		if (decoration)
		{
			decorations.push(decoration);
		}
	});

	return decorations;
}
