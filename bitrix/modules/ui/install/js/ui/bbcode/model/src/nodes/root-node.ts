import { BBCodeNode, privateStorage, nameSymbol, type BBCodeContentNode } from './node';
import { BBCodeElementNode } from './element-node';
import { type BBCodeFragmentNode } from './fragment-node';
import { type BBCodeScheme } from '../scheme/bbcode-scheme';

export type RootNodeOptions = {
	children?: Array<BBCodeContentNode | BBCodeFragmentNode>;
	// without a scheme the constructor throws in getTagScheme(); BBCodeScheme#createRoot passes itself
	scheme: BBCodeScheme;
};

export type BBCodeToStringOptions = {
	encode?: boolean;
};

export class BBCodeRootNode extends BBCodeElementNode
{
	constructor(options: RootNodeOptions)
	{
		super({ ...options, name: '#root' });
		privateStorage(this).type = BBCodeNode.ROOT_NODE;
		BBCodeRootNode.makeNonEnumerableProperty(this, 'value');
		BBCodeRootNode.makeNonEnumerableProperty(this, 'attributes');
		BBCodeRootNode.freezeProperty(this, nameSymbol, '#root');
	}

	setScheme(scheme: BBCodeScheme, onUnknown?: (node: BBCodeContentNode, scheme: BBCodeScheme) => void): void
	{
		// the handler takes content nodes, so the root never gets it. A scheme without #root throws: at once
		// without a handler, in adjustChildren() with one
		const onUnknownContent = onUnknown && ((node: BBCodeContentNode, nodeScheme: BBCodeScheme): void => {
			if (node !== this)
			{
				onUnknown(node, nodeScheme);
			}
		});

		// the element walks its children and every element below walks its own, so each node is visited once
		super.setScheme(scheme, onUnknownContent);

		BBCodeNode.flattenAst(this).forEach((node: BBCodeContentNode) => {
			node.adjustChildren();
		});
	}

	getParent(): null
	{
		return null;
	}

	clone(options: { deep?: boolean } = {}): BBCodeRootNode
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

		return this.getScheme().createRoot({
			children,
		});
	}

	toString(options: BBCodeToStringOptions = {}): string
	{
		return this.getChildren()
			.map((child: BBCodeContentNode) => {
				return child.toString(options);
			})
			.join('');
	}

	// The root serializes to the list of its children, not to the element shape this method overrides,
	// and TS takes no array for a subtype of that shape: the return type stays any, as in Flow
	toJSON(): any
	{
		return this.getChildren().map((node: BBCodeNode) => {
			return node.toJSON();
		});
	}
}
