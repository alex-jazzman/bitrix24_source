import { MERMAID_LANGUAGE, normalizeLanguage } from '../lowlight-languages';

export const BUDGET_MS = 2200;
// A large edit is still typed, only faster: the front then takes many chars a frame. Beyond these limits
// it steps a whole block at a time.
export const MAX_CHARS = 10000;
export const MAX_BLOCKS = 60;
// Blocks larger than this together, old and new, are not compared char by char: the front steps over them.
export const MAX_VOLUME = 2 * MAX_CHARS;
// Beyond this many nodes in the changed blocks, or this many removed blocks, the edit is not played: it is
// lit up at once, without typing and ghosts, so that a frame never carries more decorations than this.
export const MAX_NODES = 250;
// An article of more blocks than this has its edits only lit up: the decorations of a frame are laid out over
// every block of the article.
export const MAX_DOC_BLOCKS = 3000;
export const ATOM_WEIGHT = 12;
export const ENTER_MS = 120;
export const ATOM_MS = 220;
// A ghost of removed text fades, then collapses; it leaves the page once its height is already zero.
export const GHOST_FADE_MS = 150;
export const GHOST_COLLAPSE_MS = 220;
export const GHOST_MS = 420;
export const HOLD_MS = 3000;

// Natural pace of the front for a small edit; a larger one is sped up to fit the budget.
export const CHAR_MS = 16;

// How long the text behind the front stays fresh, lit brighter than the text typed before it.
export const FRESH_MS = 320;

const ENTER_WEIGHT = 1;

export type TypingUnit = {
	target: number,
	kind: 'enter' | 'text' | 'atom',
	offset: number,
	weight: number,
};

export type TypingPlan = {
	mode: 'typing' | 'cascade' | 'static',
	units: Array<TypingUnit>,
	total: number,
	durationMs: number,
	ghostMs: number,
};

type TypingOptions = {
	budgetMs?: number,
	maxChars?: number,
	maxBlocks?: number,
	maxVolume?: number,
	reducedMotion?: boolean,
};

type StreamItem = {
	kind: 'enter' | 'char' | 'atom' | 'mark',
	offset: number,
	size: number,
	key: string,
};

function isContainer(node: Object): boolean
{
	return !node.isTextblock || node.type.spec.code === true;
}

// A mermaid block shows a diagram in place of its source: typing the hidden source would show nothing,
// so the block appears whole, as an image does.
function isIndivisible(node: Object): boolean
{
	return (node.isAtom && node.isBlock)
		|| (node.type.spec.code === true && normalizeLanguage(node.attrs?.language) === MERMAID_LANGUAGE)
	;
}

function atomKey(node: Object): string
{
	return `${node.type.name}:${JSON.stringify(node.attrs)}`;
}

// The node flattened into what the front walks through, with offsets relative to the position before it.
// Block boundaries are kept as plain marks, so a split or a joined paragraph does not pass for common text.
function flatten(node: Object): Array<StreamItem>
{
	const items = [];
	const visit = (current: Object, offset: number): void => {
		if (isIndivisible(current))
		{
			items.push({ kind: 'atom', offset, size: current.nodeSize, key: `#${atomKey(current)}` });

			return;
		}

		if (current.isText)
		{
			// UTF-16 units, as positions count them.
			const text = current.text;
			for (let index = 0; index < text.length; index++)
			{
				items.push({ kind: 'char', offset: offset + index, size: 1, key: `"${text.charAt(index)}` });
			}

			return;
		}

		if (current.isInline)
		{
			items.push({ kind: 'char', offset, size: current.nodeSize, key: `@${atomKey(current)}` });

			return;
		}

		items.push({ kind: isContainer(current) ? 'enter' : 'mark', offset, size: 0, key: `<${current.type.name}` });
		current.forEach((child, childOffset) => visit(child, offset + 1 + childOffset));
		items.push({ kind: 'mark', offset: offset + current.nodeSize, size: 0, key: `>${current.type.name}` });
	};
	visit(node, 0);

	return items;
}

function isWholeBlocks(items: Array<StreamItem>, from: number, to: number): boolean
{
	if (!items[from].key.startsWith('<'))
	{
		return false;
	}

	let depth = 0;
	for (let index = from; index < to; index++)
	{
		const key = items[index].key;
		if (key.startsWith('<'))
		{
			depth++;
		}
		else if (key.startsWith('>'))
		{
			depth--;
			if (depth < 0)
			{
				return false;
			}
		}
	}

	return depth === 0;
}

function changedRange(items: Array<StreamItem>, oldItems: ?Array<StreamItem>): [number, number]
{
	if (!oldItems)
	{
		return [0, items.length];
	}

	const limit = Math.min(items.length, oldItems.length);
	let prefix = 0;
	while (prefix < limit && items[prefix].key === oldItems[prefix].key)
	{
		prefix++;
	}

	let suffix = 0;
	while (
		suffix < limit - prefix
		&& items[items.length - 1 - suffix].key === oldItems[oldItems.length - 1 - suffix].key
	)
	{
		suffix++;
	}

	let from = prefix;
	let to = items.length - suffix;
	if (oldItems.length - suffix === prefix && to > from && !items[from].key.startsWith('<'))
	{
		// A pure insertion can slide while the items on its edges repeat ("b</li><li>" inserted after
		// "<li>"): it is moved to the nearest place where it is a whole run of blocks, so that the inserted
		// list item enters, not the one after it.
		for (let start = from, end = to; start > 0 && items[start - 1].key === items[end - 1].key;)
		{
			start--;
			end--;
			if (isWholeBlocks(items, start, end))
			{
				from = start;
				to = end;
				break;
			}
		}
	}

	return [from, to];
}

function unitsOfTarget(target: number, node: Object, oldNode: ?Object): Array<TypingUnit>
{
	const items = flatten(node);
	const [from, to] = changedRange(items, oldNode ? flatten(oldNode) : null);
	const keepsFrame = Boolean(oldNode) && oldNode.type === node.type;
	const units = [];
	let run = null;

	for (let index = from; index < to; index++)
	{
		const item = items[index];
		if (item.kind !== 'char')
		{
			run = null;
		}

		if (item.kind === 'enter' && !(keepsFrame && item.offset === 0))
		{
			units.push({ target, kind: 'enter', offset: item.offset, weight: ENTER_WEIGHT });
		}
		else if (item.kind === 'atom')
		{
			units.push({ target, kind: 'atom', offset: item.offset, weight: ATOM_WEIGHT });
		}
		else if (item.kind === 'char')
		{
			if (run && run.offset + run.weight === item.offset)
			{
				run.weight += item.size;
			}
			else
			{
				run = { target, kind: 'text', offset: item.offset, weight: item.size };
				units.push(run);
			}
		}
	}

	return units;
}

// The nodes of a block that may get a decoration of their own, up to the limit: text is not counted.
function countNodes(node: Object, limit: number): number
{
	let count = 1;
	for (let index = 0; index < node.childCount && count <= limit; index++)
	{
		const child = node.child(index);
		if (!child.isText)
		{
			count += countNodes(child, limit - count);
		}
	}

	return count;
}

/**
 * Whether an edit is too large to be played: its changed blocks hold more nodes than a frame may decorate,
 * or it removed more blocks than may leave a ghost.
 */
export function exceedsEffect(nodes: Array<Object>, ghosts: number, maxNodes: number = MAX_NODES): boolean
{
	if (nodes.length > maxNodes || ghosts > maxNodes)
	{
		return true;
	}

	let count = 0;
	for (const node of nodes)
	{
		count += countNodes(node, maxNodes - count);
		if (count > maxNodes)
		{
			return true;
		}
	}

	return false;
}

function staticPlan(): TypingPlan
{
	return { mode: 'static', units: [], total: 0, durationMs: 0, ghostMs: 0 };
}

function sumWeight(units: Array<TypingUnit>): number
{
	return units.reduce((sum, unit) => sum + unit.weight, 0);
}

// Too much to type even fast: the front steps a whole block at a time. A changed block keeps its unchanged
// text on screen, so it is left as it is rather than blinked out.
function cascadePlan(targets: Array<{ node: Object, oldNode: ?Object }>, budgetMs: number): TypingPlan
{
	const blocks = targets
		.map((target, index) => (target.oldNode ? null : { target: index, kind: 'atom', offset: 0, weight: ATOM_WEIGHT }))
		.filter(Boolean)
	;

	return {
		mode: 'cascade',
		units: blocks,
		total: sumWeight(blocks),
		durationMs: Math.min(budgetMs, blocks.length * ATOM_MS),
		ghostMs: GHOST_MS,
	};
}

/**
 * What the front of the typing effect walks through: the changed blocks in document order, a container
 * entering before its text, text char by char, an indivisible block as one unit of a fixed weight.
 */
export function buildTypingPlan(
	targets: Array<{ node: Object, oldNode: ?Object }>,
	options: TypingOptions = {},
): TypingPlan
{
	const budgetMs = options.budgetMs ?? BUDGET_MS;
	const maxChars = options.maxChars ?? MAX_CHARS;
	const maxBlocks = options.maxBlocks ?? MAX_BLOCKS;

	if (options.reducedMotion || targets.length === 0)
	{
		return staticPlan();
	}

	// The size of a block is known without walking it: a huge one is not flattened char by char at all.
	const maxVolume = options.maxVolume ?? 2 * maxChars;
	const volume = targets.reduce((sum, { node, oldNode }) => sum + node.content.size + (oldNode?.content.size ?? 0), 0);
	if (volume > maxVolume || targets.length > maxBlocks)
	{
		return cascadePlan(targets, budgetMs);
	}

	const units = targets.flatMap(({ node, oldNode }, index) => unitsOfTarget(index, node, oldNode ?? null));
	const chars = units.reduce((sum, unit) => sum + (unit.kind === 'text' ? unit.weight : 0), 0);
	if (chars > maxChars)
	{
		return cascadePlan(targets, budgetMs);
	}

	const total = sumWeight(units);

	return {
		mode: 'typing',
		units,
		total,
		durationMs: Math.min(budgetMs, total * CHAR_MS),
		ghostMs: GHOST_MS,
	};
}

/**
 * How much weight of the plan is open by this moment of the typing phase. A unit starting at `s` is
 * reached once the front is past `s`.
 */
export function frontAt(plan: TypingPlan, elapsedMs: number): number
{
	if (plan.durationMs <= 0 || elapsedMs >= plan.durationMs)
	{
		return plan.total;
	}

	if (elapsedMs <= 0)
	{
		return 0;
	}

	return Math.min(plan.total, Math.floor(plan.total * elapsedMs / plan.durationMs));
}
