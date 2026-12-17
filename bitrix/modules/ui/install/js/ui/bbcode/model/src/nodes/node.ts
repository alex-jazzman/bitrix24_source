import { Type } from 'main.core';
import { type BBCodeEncoder } from 'ui.bbcode.encoder';
import { getByIndex } from '../../../shared';
import { type BBCodeElementNode } from './element-node';
import { type BBCodeTextNode, type BBCodeSerializedTextNode } from './text-node';
import { type BBCodeNewLineNode } from './new-line-node';
import { type BBCodeTabNode } from './tab-node';
import { type BBCodeRootNode } from './root-node';
import { type BBCodeFragmentNode } from './fragment-node';
import { type BBCodeScheme } from '../scheme/bbcode-scheme';
import { type BBCodeNodeScheme } from '../scheme/node-schemes/node-scheme';

export type BBCodeSpecialCharNode = BBCodeNewLineNode | BBCodeTabNode;
export type BBCodeContentNode = BBCodeElementNode | BBCodeTextNode | BBCodeSpecialCharNode;
export type BBCodeParentNode = BBCodeRootNode | BBCodeElementNode | BBCodeFragmentNode;

export type BBCodeNodeOptions = {
	name?: string;
	parent?: BBCodeParentNode | null;
	children?: Array<BBCodeContentNode | BBCodeFragmentNode>;
	// BBCodeScheme#create* passes itself; a text node built without a scheme gets none
	scheme?: BBCodeScheme;
};

export type SerializedBBCodeNode = {
	name: string;
	children: Array<SerializedBBCodeNode | BBCodeSerializedTextNode>;
};

type PrivateMapKey = BBCodeNode | BBCodeContentNode | BBCodeRootNode | BBCodeFragmentNode;
// The fields after delayedChildren are filled in by the constructors right after the storage is created
type PrivateStorage = {
	delayedChildren: Array<BBCodeContentNode>;
	scheme?: BBCodeScheme;
	parent?: BBCodeParentNode | null;
	type?: number;
};

export const privateMap: WeakMap<PrivateMapKey, PrivateStorage> = new WeakMap();

export function privateStorage(node: PrivateMapKey): PrivateStorage
{
	// the constructor of every node creates its storage first, so the lookup never misses
	return privateMap.get(node)!;
}

/**
 * split() accepts a numeric string offset for backward compatibility of callers, though it is typed as a
 * number. Converts such a string; anything else is returned as is for the caller to validate.
 */
export function toSplitOffset(offset: number): number
{
	const value: unknown = offset;
	if (Type.isString(value) && value.trim() !== '')
	{
		return Number(value);
	}

	return offset;
}

export const nameSymbol: unique symbol = Symbol('name');

/**
 * The model passes a list of children between its own methods through these, as an array. The public
 * methods take children as rest arguments, and a list spread back into arguments throws a RangeError
 * once it grows into the hundreds of thousands -- a single tag with that many children in a saved text.
 */
export const appendChildrenSymbol: unique symbol = Symbol('appendChildren');
export const propagateChildrenSymbol: unique symbol = Symbol('propagateChildren');

/**
 * Detaches one child of a node and returns the children it keeps. The list is returned rather than
 * assigned here so that the node whose list it is stays the one that replaces it -- and a new list
 * is built rather than the current one filtered in place, because replaceChild holds a reference to
 * the current one as its snapshot.
 */
function childrenWithout(parentNode: BBCodeNode, target: BBCodeContentNode): Array<BBCodeContentNode>
{
	const keptChildren: Array<BBCodeContentNode> = [];

	parentNode.children.forEach((node: BBCodeContentNode) => {
		if (node === target)
		{
			node.setParent(null);
		}
		else
		{
			keptChildren.push(node);
		}
	});

	return keptChildren;
}

/**
 * The same for a whole batch of children, in one walk of the list. Takes the batch as an array
 * instead of a list of arguments: spreading a batch of every child of a node hits the limit on the
 * number of arguments of the engine, which is an order of magnitude lower than the number of
 * children a document may hold.
 */
function childrenWithoutBatch(
	parentNode: BBCodeNode,
	nodes: Array<BBCodeContentNode>,
): Array<BBCodeContentNode>
{
	// one node is the common case, through remove(), and a set of one costs more than it saves
	if (nodes.length === 1)
	{
		return childrenWithout(parentNode, nodes[0]);
	}

	const targets: Set<BBCodeContentNode> = new Set(nodes);
	const keptChildren: Array<BBCodeContentNode> = [];

	parentNode.children.forEach((node: BBCodeContentNode) => {
		if (targets.has(node))
		{
			node.setParent(null);
		}
		else
		{
			keptChildren.push(node);
		}
	});

	return keptChildren;
}

/**
 * Detaches a batch of nodes from their current parents, one call per parent instead of one per
 * node: removing children one by one walks the whole child list of the parent every time, which
 * costs a square of the batch size. The per-node remove() the callers still run afterwards fires
 * only for a node passed twice in the same call, whose parent by then is the target node itself.
 * The map is built on the first node that has a parent: most batches have none at all.
 */
export function detachFromParents(nodes: Array<BBCodeContentNode>): void
{
	// a batch of one is the most common batch of all -- appending a single node -- and grouping it
	// by parent would build a map to hold the one parent it already has
	if (nodes.length === 1)
	{
		const parentNode: BBCodeParentNode | null = nodes[0].getParent();
		if (parentNode)
		{
			parentNode.children = childrenWithout(parentNode, nodes[0]);
		}

		return;
	}

	// asserted rather than annotated: TS would narrow it to null and never see the callback assign it
	let groups = null as Map<BBCodeParentNode, Array<BBCodeContentNode>> | null;

	nodes.forEach((node: BBCodeContentNode) => {
		const parentNode: BBCodeParentNode | null = node.getParent();
		if (!parentNode)
		{
			return;
		}

		if (groups === null)
		{
			groups = new Map();
		}

		const group: Array<BBCodeContentNode> | undefined = groups.get(parentNode);
		if (group)
		{
			group.push(node);
		}
		else
		{
			groups.set(parentNode, [node]);
		}
	});

	if (groups === null)
	{
		return;
	}

	for (const [parentNode, group] of groups)
	{
		parentNode.children = childrenWithoutBatch(parentNode, group);
	}
}

/**
 * The place a node holds among the children of its parent, or the end of that list while the node
 * is not in it. A node is parented before it is put into the list -- appendChild calls setParent
 * first and pushes afterwards -- so a node that hoists its delayed children on mount looks for
 * itself in a list it has yet to enter. Its place there is the end, where the push is about to put
 * it. What the place must never be is -1: splice counts a negative index from the end of the list,
 * which lands the children in a position that has nothing to do with the node.
 */
function positionInList(children: Array<BBCodeNode>, node: BBCodeNode): number
{
	const index: number = children.indexOf(node);

	return index === -1 ? children.length : index;
}

/**
 * Puts the nodes among the siblings of the given node, before it or after it. The list is built
 * rather than spliced: splice takes the nodes as arguments, an array literal does not.
 */
function insertSiblings(node: BBCodeNode, nodes: Array<BBCodeContentNode>, after: boolean): void
{
	if (node.hasParent() && Type.isArrayFilled(nodes))
	{
		// hasParent() above
		const parent: BBCodeParentNode = node.getParent()!;
		const parentChildren: Array<BBCodeContentNode> = parent.getChildren();
		const currentNodeIndex: number = positionInList(parentChildren, node);
		const index: number = after ? Math.min(currentNodeIndex + 1, parentChildren.length) : currentNodeIndex;

		parent.setChildren([...parentChildren.slice(0, index), ...nodes, ...parentChildren.slice(index)]);
	}
}

/**
 * A node among the children of its parent is one of its content nodes. TS does not relate the polymorphic
 * this of a method to a union of the subclasses, so the methods below pass this through here.
 */
function asContentNode(node: BBCodeNode): BBCodeContentNode
{
	return node as BBCodeContentNode;
}

// Casts of this to a parent node below go through BBCodeNode first, for the same reason
export class BBCodeNode
{
	[nameSymbol]: string = '#unknown';
	children: Array<BBCodeContentNode | BBCodeFragmentNode> = [];

	constructor(options: BBCodeNodeOptions = {})
	{
		privateMap.set(this, {
			delayedChildren: [],
		});

		this.setName(options.name);
		privateStorage(this).scheme = options.scheme;
		this.setParent(options.parent);
		this.setChildren(options.children);
	}

	static get ELEMENT_NODE(): number
	{
		return 1;
	}

	static get TEXT_NODE(): number
	{
		return 2;
	}

	static get ROOT_NODE(): number
	{
		return 3;
	}

	static get FRAGMENT_NODE(): number
	{
		return 4;
	}

	static freezeProperty(node: BBCodeNode, property: string | symbol, value: unknown, enumerable: boolean = true): void
	{
		Object.defineProperty(node, property, {
			value,
			writable: false,
			configurable: false,
			enumerable,
		});
	}

	static makeNonEnumerableProperty(node: BBCodeNode, property: string): void
	{
		Object.defineProperty(node, property, {
			writable: false,
			enumerable: false,
			configurable: false,
		});
	}

	static flattenChildren(children: Array<BBCodeContentNode | BBCodeFragmentNode>): Array<BBCodeContentNode>
	{
		if (Type.isArrayFilled(children))
		{
			return children.flatMap((node: BBCodeContentNode | BBCodeFragmentNode) => {
				if (node.getType() === BBCodeNode.FRAGMENT_NODE)
				{
					return node.getChildren();
				}

				return node;
			});
		}

		return [];
	}

	setScheme(scheme: BBCodeScheme, onUnknown?: (node: BBCodeContentNode, scheme: BBCodeScheme) => void): void
	{
		privateStorage(this).scheme = scheme;
	}

	getScheme(): BBCodeScheme
	{
		// a node gets its scheme from the scheme that creates it; one built by hand without it has none
		return privateStorage(this).scheme as BBCodeScheme;
	}

	getTagScheme(): BBCodeNodeScheme
	{
		// only createNode/createElement check the name, the other create* methods do not (DefaultBBCodeScheme
		// registers #root, #fragment, #text, #linebreak and #tab), and setScheme() can set a scheme that does
		// not know the name; every caller reads the tag scheme right away, so the missing one is named here
		const tagScheme: BBCodeNodeScheme | null | undefined = this.getScheme().getTagScheme(this.getName());
		if (!tagScheme)
		{
			throw new TypeError(`Scheme for "${this.getName()}" tag is not specified.`);
		}

		return tagScheme;
	}

	getEncoder(): BBCodeEncoder
	{
		return this.getScheme().getEncoder();
	}

	prepareCase(value: string): string
	{
		const scheme: BBCodeScheme = this.getScheme();
		const currentCase = scheme.getOutputTagCase();
		if (currentCase === 'upper')
		{
			return value.toUpperCase();
		}

		return value.toLowerCase();
	}

	setName(name: string | undefined): void
	{
		if (Type.isString(name))
		{
			this[nameSymbol] = name.toLowerCase();
		}
	}

	getName(): string
	{
		return this[nameSymbol];
	}

	getDisplayedName(): string
	{
		return this.prepareCase(this.getName());
	}

	setParent(parent: BBCodeParentNode | null = null): void
	{
		const mounted = !this.hasParent() && parent;
		privateStorage(this).parent = parent;

		if (mounted)
		{
			this.onNodeDidMount();
		}
	}

	getParent(): BBCodeParentNode | null
	{
		// the constructor sets it, null when there is no parent
		return privateStorage(this).parent as BBCodeParentNode | null;
	}

	getType(): number
	{
		// every node class sets it in its constructor, only a bare BBCodeNode has none
		return privateStorage(this).type as number;
	}

	hasParent(): boolean
	{
		return Boolean(privateStorage(this).parent);
	}

	remove(): void
	{
		if (this.hasParent())
		{
			// a node with a parent is one of its content nodes
			this.getParent()!.removeChild(asContentNode(this));
		}
	}

	setChildren(children: Array<BBCodeContentNode | BBCodeFragmentNode> | undefined): void
	{
		if (Type.isArray(children))
		{
			// the current children are detached before the list is dropped, not by appendChild
			// afterwards: by then the grouped detach walks an empty list, finds none of them and
			// leaves every one of them parented here, which costs appendChild a square again.
			// Every one of them is a child of this node by definition, so grouping them by parent
			// would build a map, a set and a copy of the list to arrive at the list itself
			this.children.forEach((node: BBCodeContentNode) => {
				node.setParent(null);
			});

			this.children = [];
			this[appendChildrenSymbol](children);
		}
	}

	getChildren(): Array<BBCodeContentNode>
	{
		return [...this.children];
	}

	getLastChild(): BBCodeContentNode | null | undefined
	{
		return getByIndex(this.getChildren(), -1);
	}

	getLastChildOfType(type: number): BBCodeContentNode | null | undefined
	{
		return this.getChildren().reverse().find((node: BBCodeContentNode) => {
			return node.getType() === type;
		});
	}

	getLastChildOfName(name: string): BBCodeContentNode | null | undefined
	{
		return this.getChildren().reverse().find((node: BBCodeContentNode) => {
			return node.getType() === BBCodeNode.ELEMENT_NODE && node.getName() === name;
		});
	}

	getFirstChild(): BBCodeContentNode | null | undefined
	{
		return getByIndex(this.getChildren(), 0);
	}

	getFirstChildOfType(type: number): BBCodeContentNode | null | undefined
	{
		return this.getChildren().find((node: BBCodeContentNode) => {
			return node.getType() === type;
		});
	}

	getFirstChildOfName(name: string): BBCodeContentNode | null | undefined
	{
		return this.getChildren().find((node: BBCodeContentNode) => {
			return node.getType() === BBCodeNode.ELEMENT_NODE && node.getName() === name;
		});
	}

	getPreviewsSibling(): BBCodeContentNode | null | undefined
	{
		if (this.hasParent())
		{
			// hasParent() above; a node with a parent is one of its content nodes
			const parentChildren: Array<BBCodeContentNode> = this.getParent()!.getChildren();
			const currentIndex: number = parentChildren.indexOf(asContentNode(this));
			if (currentIndex > 0)
			{
				return getByIndex(parentChildren, currentIndex - 1);
			}
		}

		return null;
	}

	getPreviewsSiblings(): Array<BBCodeContentNode> | null
	{
		if (this.hasParent())
		{
			// hasParent() above; a node with a parent is one of its content nodes
			const parentChildren: Array<BBCodeContentNode> = this.getParent()!.getChildren();
			const currentIndex: number = parentChildren.indexOf(asContentNode(this));

			return parentChildren.filter((child: BBCodeContentNode, index) => {
				return index < currentIndex;
			});
		}

		return null;
	}

	getNextSibling(): BBCodeContentNode | null | undefined
	{
		if (this.hasParent())
		{
			// hasParent() above; a node with a parent is one of its content nodes
			const parentChildren: Array<BBCodeContentNode> = this.getParent()!.getChildren();
			const currentIndex: number = parentChildren.indexOf(asContentNode(this));
			if (currentIndex !== -1 && currentIndex !== parentChildren.length)
			{
				return getByIndex(parentChildren, currentIndex + 1);
			}
		}

		return null;
	}

	getNextSiblings(): Array<BBCodeContentNode> | null
	{
		if (this.hasParent())
		{
			// hasParent() above; a node with a parent is one of its content nodes
			const parentChildren: Array<BBCodeContentNode> = this.getParent()!.getChildren();
			const currentIndex: number = parentChildren.indexOf(asContentNode(this));

			return parentChildren.filter((child: BBCodeContentNode, index) => {
				return index > currentIndex;
			});
		}

		return null;
	}

	getChildrenCount(): number
	{
		return this.children.length;
	}

	hasChildren(): boolean
	{
		return this.getChildrenCount() > 0;
	}

	isEmpty(): boolean
	{
		return this.getChildrenCount() === 0;
	}

	adjustChildren(): void
	{
		this.setChildren(this.getChildren());
	}

	setDelayedChildren(children: Array<BBCodeContentNode>): void
	{
		if (Type.isArray(children))
		{
			privateStorage(this).delayedChildren = children;
		}
	}

	addDelayedChildren(children: Array<BBCodeContentNode>): void
	{
		if (Type.isArrayFilled(children))
		{
			this.setDelayedChildren([
				...this.getDelayedChildren(),
				...children,
			]);
		}
	}

	hasDelayedChildren(): boolean
	{
		return privateStorage(this).delayedChildren.length > 0;
	}

	getDelayedChildren(): Array<BBCodeContentNode>
	{
		return [...privateStorage(this).delayedChildren];
	}

	appendChild(...children: Array<BBCodeContentNode | BBCodeFragmentNode>): void
	{
		this[appendChildrenSymbol](children);
	}

	[appendChildrenSymbol](children: Array<BBCodeContentNode | BBCodeFragmentNode>): void
	{
		const flattenedChildren: Array<BBCodeContentNode> = BBCodeNode.flattenChildren(children);

		detachFromParents(flattenedChildren);

		flattenedChildren.forEach((node: BBCodeContentNode) => {
			node.remove();
			// a node that takes children is a parent node
			node.setParent(this as BBCodeNode as BBCodeParentNode);
			this.children.push(node);
		});
	}

	prependChild(...children: Array<BBCodeContentNode | BBCodeFragmentNode>): void
	{
		const flattenedChildren: Array<BBCodeContentNode> = BBCodeNode.flattenChildren(children);

		detachFromParents(flattenedChildren);

		flattenedChildren.forEach((node: BBCodeContentNode) => {
			node.remove();
			// a node that takes children is a parent node
			node.setParent(this as BBCodeNode as BBCodeParentNode);
			this.children.unshift(node);
		});
	}

	insertBefore(...nodes: Array<BBCodeContentNode>): void
	{
		insertSiblings(this, nodes, false);
	}

	insertAfter(...nodes: Array<BBCodeContentNode>): void
	{
		insertSiblings(this, nodes, true);
	}

	propagateChild(...children: Array<BBCodeContentNode>): void
	{
		this[propagateChildrenSymbol](children);
	}

	[propagateChildrenSymbol](children: Array<BBCodeContentNode>): void
	{
		if (this.hasParent())
		{
			insertSiblings(
				this,
				children.filter((child: BBCodeContentNode) => {
					return !['#linebreak', '#tab'].includes(child.getName());
				}),
				false,
			);
		}
		else
		{
			this.addDelayedChildren(children);
		}
	}

	onNodeDidMount(): void
	{
		const delayedChildren = this.getDelayedChildren();
		if (Type.isArrayFilled(delayedChildren))
		{
			this[propagateChildrenSymbol](delayedChildren);
			this.setDelayedChildren([]);
		}
	}

	removeChild(...children: Array<BBCodeContentNode>): void
	{
		this.children = childrenWithoutBatch(this, children);
	}

	replaceChild(targetNode: BBCodeContentNode, ...children: Array<BBCodeContentNode | BBCodeFragmentNode>): void
	{
		// the snapshot is taken before the detach: detaching an own child reassigns this.children
		const snapshot: Array<BBCodeContentNode> = this.children;

		this.children = snapshot.flatMap((node: BBCodeContentNode) => {
			if (node === targetNode)
			{
				node.setParent(null);

				// everything below happens only once the target is found: a replacement that does
				// not happen must leave the new children with the parents they had
				const flattenedChildren: Array<BBCodeContentNode> = BBCodeNode.flattenChildren(children);

				detachFromParents(flattenedChildren);

				flattenedChildren.forEach((child: BBCodeContentNode) => {
					// a node that takes children is a parent node
					child.setParent(this as BBCodeNode as BBCodeParentNode);
				});

				return flattenedChildren;
			}

			return node;
		});
	}

	replace(...children: Array<BBCodeContentNode | BBCodeFragmentNode>): void
	{
		if (this.hasParent())
		{
			// hasParent() above; a node with a parent is one of its content nodes
			const parent = this.getParent()!;
			parent.replaceChild(asContentNode(this), ...children);
		}
	}

	clone(options: { deep?: boolean } = {}): BBCodeNode
	{
		const children = (() => {
			if (options.deep)
			{
				return this.getChildren().map((child) => {
					return child.clone(options);
				});
			}

			return [];
		})();

		// without the parent, as an element clones itself: the parent does not hold the clone
		return this.getScheme().createNode({
			name: this.getName(),
			children,
		});
	}

	toPlainText(): string
	{
		return this.getChildren().map((child) => {
			return child.toPlainText();
		}).join('');
	}

	getTextContent(): string
	{
		return this.toPlainText();
	}

	getPlainTextLength(): number
	{
		return this.toPlainText().length;
	}

	removePreviewsSiblings(): void
	{
		const removePreviewsSiblings = (node: BBCodeNode) => {
			const previewsSiblings = node.getPreviewsSiblings();
			if (Type.isArray(previewsSiblings))
			{
				previewsSiblings.forEach((sibling: BBCodeContentNode) => {
					sibling.remove();
				});
			}

			const parent = node.getParent();
			if (parent)
			{
				removePreviewsSiblings(parent);
			}
		};

		removePreviewsSiblings(this);
	}

	removeNextSiblings(): void
	{
		const removeNextSiblings = (node: BBCodeNode) => {
			const nextSiblings = node.getNextSiblings();
			if (Type.isArray(nextSiblings))
			{
				nextSiblings.forEach((sibling: BBCodeContentNode) => {
					sibling.remove();
				});
			}

			const parent = node.getParent();
			if (parent)
			{
				removeNextSiblings(parent);
			}
		};

		removeNextSiblings(this);
	}

	findByTextIndex(index: number): { node: BBCodeTextNode; startIndex: number; endIndex: number } | null
	{
		let currentIndex = 0;
		let startIndex = 0;
		let endIndex = 0;

		// these names are those of the text node and its subclasses
		const node = BBCodeNode.flattenAst(this).find((child: BBCodeContentNode): child is BBCodeTextNode => {
			if (
				child.getName() === '#text'
				|| child.getName() === '#linebreak'
				|| child.getName() === '#tab'
			)
			{
				startIndex = currentIndex;
				endIndex = startIndex + (child as BBCodeTextNode).getLength();
				currentIndex = endIndex;

				return index >= startIndex && endIndex >= index;
			}

			return false;
		});

		if (node)
		{
			return { node, startIndex, endIndex };
		}

		return null;
	}

	split(options: { offset: number; byWord?: boolean }): Array<this | null>
	{
		const { byWord = false } = options;
		const offset: number = toSplitOffset(options.offset);
		if (!Type.isNumber(offset))
		{
			throw new TypeError('offset is not a number');
		}

		const plainTextLength = this.getPlainTextLength();
		if (offset < 0 || offset > plainTextLength)
		{
			throw new TypeError(`offset '${offset}' is out of range 0-${plainTextLength}`);
		}

		const leftTree = (() => {
			if (plainTextLength === offset)
			{
				return this.clone({ deep: true });
			}

			if (offset === 0)
			{
				return null;
			}

			const tree = this.clone({ deep: true });
			// the offset is within the text, checked above, so a text node holds it
			const { node, startIndex } = tree.findByTextIndex(offset)!;
			const [leftNode, rightNode] = node.split({ offset: offset - startIndex, byWord });
			if (leftNode)
			{
				node.replace(leftNode);
				leftNode.removeNextSiblings();
			}
			else if (rightNode)
			{
				rightNode.removeNextSiblings();
				rightNode.remove();
			}

			return tree;
		})();

		const rightTree = (() => {
			if (plainTextLength === offset)
			{
				return null;
			}

			if (offset === 0)
			{
				return this.clone({ deep: true });
			}

			const tree = this.clone({ deep: true });
			// the offset is within the text, checked above, so a text node holds it
			const { node, startIndex } = tree.findByTextIndex(offset)!;
			const [leftNode, rightNode] = node.split({ offset: offset - startIndex, byWord });
			if (rightNode)
			{
				node.replace(rightNode);
				rightNode.removePreviewsSiblings();
			}
			else if (leftNode)
			{
				leftNode.removePreviewsSiblings();
				if (leftNode.hasParent())
				{
					// hasParent() above
					const parent = leftNode.getParent()!;
					leftNode.remove();
					if (parent.getChildrenCount() === 0)
					{
						parent.remove();
					}
				}
			}

			return tree;
		})();

		// clone() of every node class returns an instance of that class
		return [leftTree, rightTree] as Array<this | null>;
	}

	static flattenAst(ast: BBCodeNode): Array<BBCodeContentNode>
	{
		const flat: Array<BBCodeContentNode> = [];

		const traverse = (node: BBCodeContentNode) => {
			flat.push(node);
			if (node.hasChildren())
			{
				node.getChildren().forEach((child: BBCodeContentNode) => {
					traverse(child);
				});
			}
		};

		if (ast.hasChildren())
		{
			ast.getChildren().forEach((child: BBCodeContentNode) => {
				traverse(child);
			});
		}

		return flat;
	}

	// a text node serializes to its own shape, so a node of an unknown kind may give either
	toJSON(): SerializedBBCodeNode | BBCodeSerializedTextNode
	{
		return {
			name: this.getName(),
			children: this.getChildren().map((child: BBCodeContentNode) => {
				return child.toJSON();
			}),
		};
	}
}
