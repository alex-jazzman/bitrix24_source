import { Type } from 'main.core';

import { isSingleTerm, MAX_CHAIN_OPERANDS } from '../formula-draft/formula-draft';
import {
	tokenizeExpression,
	MAX_PARSE_LENGTH,
	TOKEN_KIND,
	type ExpressionToken,
} from '../expression-tokenizer/expression-tokenizer';

// The tree of calls the Functions mode assembles: a slot of the formula is a node, and an argument
// of a call is a node of its own - which is what nesting is here. The flat chain of the calculator
// cannot hold this (`formula-draft`), and the two models stay apart: a chain is operands with a sign
// in every gap, a tree is one call with arguments of any shape.
//
// A leaf keeps the term as it was typed, and the term is measured by the very rule the operand of
// the chain is measured by (`isSingleTerm`): a number, a source reference, or text in quotes. The
// window does not quote anything on its own - a second rule for typing a value is what that would
// cost, and the two modes would disagree about the same input.

export const FN_NODE = Object.freeze({
	empty: 'empty',
	term: 'term',
	call: 'call',
});

export type FnNode =
	| { kind: 'empty' }
	| { kind: 'term', term: string }
	| { kind: 'call', name: string, args: Array<FnNode> };

/**
 * How deep the calls may nest. Three levels is what the window offers to assemble by clicks;
 * anything deeper is typed into the field as text, and such a value the window shows as it is and
 * rewrites with nothing (see the reader of the mode). The scanner has a ceiling of its own
 * (`MAX_PAREN_DEPTH`), an order of magnitude above this one: that is the guard of the parse, this is
 * the reach of the constructor.
 */
export const MAX_TREE_DEPTH = 3;

/**
 * How many nodes one tree may hold. Every node is a component of its own, with a text and up to two
 * icons inside it, so a tree read out of a saved value is mounted whole in the handler of one click
 * - and the value the parse still reads back allows a call of some thousand arguments, thousands of
 * components at once.
 *
 * Derived from the ceiling of the chain and not chosen on its own, the way the ceiling of the
 * highlight is: a tree holds as many values as a chain does, and each of them may stand under a call
 * of its own on every level the constructor reaches - so the values plus the calls above them is
 * what the tree can grow to, and moving MAX_CHAIN_OPERANDS moves this along with it.
 */
export const MAX_TREE_NODES = MAX_CHAIN_OPERANDS * (MAX_TREE_DEPTH + 1);

const FORMULA_OPEN = '{{=';
const FORMULA_CLOSE = '}}';
const ARGUMENT_SEPARATOR = ', ';

export const emptyNode = (): FnNode => ({ kind: FN_NODE.empty });

export const termNode = (term: string): FnNode => ({ kind: FN_NODE.term, term });

export const callNode = (name: string, args: Array<FnNode>): FnNode => ({
	kind: FN_NODE.call,
	name,
	args,
});

const isNode = (node: mixed): boolean => Type.isPlainObject(node) && Type.isStringFilled(node.kind);

const isCall = (node: mixed): boolean => isNode(node) && node.kind === FN_NODE.call && Type.isArray(node.args);

/**
 * The node one path leads to, or `null` when the path leaves the tree: a path is built from what is
 * rendered, and a stale one (a re-render between the click and its handler) must answer instead of
 * throwing.
 */
export function getNodeAt(tree: FnNode, path: Array<number>): FnNode | null
{
	let node = tree;

	for (const index of path)
	{
		if (!isCall(node) || !isNode(node.args[index]))
		{
			return null;
		}

		node = node.args[index];
	}

	return isNode(node) ? node : null;
}

/**
 * The tree with one node replaced, built anew along the path alone: everything the path does not
 * touch is carried over by reference, so a re-render redraws the branch that changed and no other.
 * A path that leaves the tree returns the tree itself - the caller has nothing to apply.
 */
export function setNodeAt(tree: FnNode, path: Array<number>, node: FnNode): FnNode
{
	if (path.length === 0)
	{
		return node;
	}

	const [index, ...rest] = path;
	if (!isCall(tree) || !isNode(tree.args[index]))
	{
		return tree;
	}

	const args = tree.args.slice();
	args[index] = setNodeAt(args[index], rest, node);

	return { ...tree, args };
}

/** Whether a call may stand at this path: the reach of the constructor, counted in path segments. */
export function canNestAt(path: Array<number>): boolean
{
	return path.length < MAX_TREE_DEPTH;
}

/** The value of a slot, as it was typed. */
export function setTermAt(tree: FnNode, path: Array<number>, term: string): FnNode
{
	return getNodeAt(tree, path) === null ? tree : setNodeAt(tree, path, termNode(term));
}

/** The slot back to empty: the value is dropped, the place of it in the call stays. */
export function clearNodeAt(tree: FnNode, path: Array<number>): FnNode
{
	return getNodeAt(tree, path) === null ? tree : setNodeAt(tree, path, emptyNode());
}

/**
 * A call put into the slot. It comes with one empty argument to fill, and with none at all for a
 * function the catalog declares to take no arguments (`args: false` of `bp_selector`): anything
 * inside those parentheses is a parse error.
 */
export function insertCallAt(
	tree: FnNode,
	path: Array<number>,
	name: string,
	{ withArgument = true }: { withArgument?: boolean } = {},
): FnNode
{
	if (getNodeAt(tree, path) === null || !canNestAt(path))
	{
		return tree;
	}

	return setNodeAt(tree, path, callNode(name, withArgument ? [emptyNode()] : []));
}

/**
 * The node wrapped into a new call, as its first argument: the way a value already in hand is fed to
 * a function without being typed again. Whatever stands at the path goes in whole, a subtree of
 * calls included.
 */
export function wrapInCallAt(tree: FnNode, path: Array<number>, name: string): FnNode
{
	const node = getNodeAt(tree, path);

	if (node === null || !canNestAt(path))
	{
		return tree;
	}

	return setNodeAt(tree, path, callNode(name, [node]));
}

/** Another function in the place of this one, arguments kept: what the call is renamed to. */
export function renameCallAt(tree: FnNode, path: Array<number>, name: string): FnNode
{
	const node = getNodeAt(tree, path);

	return isCall(node) ? setNodeAt(tree, path, { ...node, name }) : tree;
}

/**
 * The wrapper taken off: the first argument takes the place of the call, and a call with no
 * arguments leaves an empty slot behind. The rest of the arguments go with the wrapper - they belong
 * to the call that is being removed, and there is one place for them to move into.
 */
export function unwrapCallAt(tree: FnNode, path: Array<number>): FnNode
{
	const node = getNodeAt(tree, path);

	return isCall(node) ? setNodeAt(tree, path, node.args[0] ?? emptyNode()) : tree;
}

/** One more argument of the call, empty, at the end of the list. */
export function addArgumentAt(tree: FnNode, path: Array<number>): FnNode
{
	const node = getNodeAt(tree, path);

	return isCall(node)
		? setNodeAt(tree, path, { ...node, args: [...node.args, emptyNode()] })
		: tree;
}

/** One argument of the call gone, the rest closing the gap. */
export function removeArgumentAt(tree: FnNode, path: Array<number>, index: number): FnNode
{
	const node = getNodeAt(tree, path);

	if (!isCall(node) || !isNode(node.args[index]))
	{
		return tree;
	}

	return setNodeAt(tree, path, {
		...node,
		args: node.args.filter((argument: FnNode, at: number) => at !== index),
	});
}

/**
 * Whether every slot of the tree is filled with something the workflow parser reads. An empty slot
 * and a leaf that is not a term are the two ways a tree is not ready; the padding around a term is
 * none of them - the round trip through the parse would bring the term back trimmed anyway, so the
 * assembly trims it as well.
 */
export function isCompleteTree(tree: FnNode): boolean
{
	if (isCall(tree))
	{
		return tree.args.every(isCompleteTree);
	}

	return isNode(tree)
		&& tree.kind === FN_NODE.term
		&& Type.isString(tree.term)
		&& isSingleTerm(tree.term.trim())
	;
}

const serializeNode = (node: FnNode): string => {
	if (isCall(node))
	{
		return `${node.name}(${node.args.map(serializeNode).join(ARGUMENT_SEPARATOR)})`;
	}

	return node.kind === FN_NODE.term ? node.term.trim() : '';
};

/**
 * The formula the tree stands for, in the canonical shape the field keeps: the braces of the formula
 * around the root and nothing but the call inside. A tree that is not ready assembles to nothing -
 * a formula with a hole in it is a value no mode reads back, and writing one into the field would
 * lose what the field had.
 */
export function buildCallTreeString(tree: FnNode): string
{
	return isCompleteTree(tree)
		? `${FORMULA_OPEN}${serializeNode(tree)}${FORMULA_CLOSE}`
		: ''
	;
}

/**
 * Whether the tree may be applied: it is ready, and the formula it assembles into still fits the
 * parse. The length is a property of the whole formula and not of one leaf - a term that fits on its
 * own can still be the one that pushes the assembled call past the ceiling.
 */
export function isExpressibleTree(tree: FnNode): boolean
{
	const formula = buildCallTreeString(tree);

	return formula.length > 0 && formula.length <= MAX_PARSE_LENGTH;
}

/** How many levels of calls the tree stands on: a leaf is none, a call is one plus its deepest argument. */
export function treeDepth(tree: FnNode): number
{
	return isCall(tree)
		? 1 + tree.args.reduce((deepest: number, argument: FnNode) => Math.max(deepest, treeDepth(argument)), 0)
		: 0
	;
}

/** How many nodes the tree stands on: itself and everything its calls hold, however deep. */
export function countTreeNodes(tree: FnNode): number
{
	return isCall(tree)
		? 1 + tree.args.reduce((total: number, argument: FnNode) => total + countTreeNodes(argument), 0)
		: 1
	;
}

/**
 * Whether one more node may go into the tree. The ceiling is on the tree and not on one call, the
 * way the ceiling of the chain is on the chain: what costs is the number of components mounted at
 * once, wherever in the tree they stand.
 */
export function canGrowTree(tree: FnNode): boolean
{
	return countTreeNodes(tree) < MAX_TREE_NODES;
}

const TERM_TOKENS = [TOKEN_KIND.reference, TOKEN_KIND.string, TOKEN_KIND.number];

const meaningfulTokens = (tokens: Array<ExpressionToken>): Array<ExpressionToken> => {
	return tokens.filter((token: ExpressionToken) => token.kind !== TOKEN_KIND.space);
};

// A sign right before a term belongs to that term, the way the chain grammar reads it
// (`isSingleTerm`): a slot the window lets anyone type `-1` into has to read back as `-1`.
const isUnarySign = (token: ?ExpressionToken): boolean => {
	return Boolean(token) && token.kind === TOKEN_KIND.operator && (token.text === '+' || token.text === '-');
};

/**
 * One node of the tree read from the stream, and the position right after it. `null` for everything
 * the constructor does not express - an operator between two arguments, an empty place between two
 * commas: such a value is left to be shown as it is and rewritten by nothing.
 */
const readNode = (
	tokens: Array<ExpressionToken>,
	from: number,
): { node: FnNode, next: number } | null => {
	const token = tokens[from];

	if (!token)
	{
		return null;
	}

	if (TERM_TOKENS.includes(token.kind))
	{
		return { node: termNode(token.text), next: from + 1 };
	}

	const signed = tokens[from + 1];

	if (isUnarySign(token) && signed && TERM_TOKENS.includes(signed.kind))
	{
		return { node: termNode(`${token.text}${signed.text}`), next: from + 2 };
	}

	if (token.kind !== TOKEN_KIND.functionName || tokens[from + 1]?.kind !== TOKEN_KIND.parenOpen)
	{
		return null;
	}

	const args = [];
	let position = from + 2;

	if (tokens[position]?.kind === TOKEN_KIND.parenClose)
	{
		return { node: callNode(token.text, args), next: position + 1 };
	}

	for (;;)
	{
		const argument = readNode(tokens, position);
		if (argument === null)
		{
			return null;
		}

		args.push(argument.node);
		position = argument.next;

		if (tokens[position]?.kind === TOKEN_KIND.comma)
		{
			position += 1;
			continue;
		}

		if (tokens[position]?.kind === TOKEN_KIND.parenClose)
		{
			return { node: callNode(token.text, args), next: position + 1 };
		}

		return null;
	}
};

/**
 * The tree behind a stream already scanned, on the same terms as `readNode`, plus the three the
 * whole value adds: the formula braces around it, the reach of the constructor and the size of the
 * tree. A value nested deeper or wider than the window assembles is read by nothing - it stays in
 * the field as it is, the way any value the window does not express does.
 */
export function readFormulaTreeFromTokens(tokens: Array<ExpressionToken>): FnNode | null
{
	const meaningful = meaningfulTokens(tokens);
	const lastIndex = meaningful.length - 1;

	if (lastIndex < 2
		|| meaningful[0].kind !== TOKEN_KIND.formulaOpen
		|| meaningful[lastIndex].kind !== TOKEN_KIND.formulaClose)
	{
		return null;
	}

	const read = readNode(meaningful, 1);

	if (read === null
		|| read.next !== lastIndex
		|| treeDepth(read.node) > MAX_TREE_DEPTH
		|| countTreeNodes(read.node) > MAX_TREE_NODES)
	{
		return null;
	}

	return read.node;
}

/** The tree behind a saved field value, over the one scan of the shared scanner. */
export function readFormulaTree(value: mixed): FnNode | null
{
	const { ok, tokens } = tokenizeExpression(value);

	return ok ? readFormulaTreeFromTokens(tokens) : null;
}
