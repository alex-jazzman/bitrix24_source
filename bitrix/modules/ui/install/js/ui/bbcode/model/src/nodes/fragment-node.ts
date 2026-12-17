import { BBCodeNode, nameSymbol, privateStorage, type BBCodeContentNode } from './node';
import { BBCodeElementNode } from './element-node';
import { type BBCodeScheme } from '../scheme/bbcode-scheme';

export type FragmentNodeOptions = {
	children?: Array<BBCodeContentNode | BBCodeFragmentNode>;
	// without a scheme the constructor throws in getTagScheme(); BBCodeScheme#createFragment passes itself
	scheme: BBCodeScheme;
};

export class BBCodeFragmentNode extends BBCodeElementNode
{
	constructor(options: FragmentNodeOptions)
	{
		super({ ...options, name: '#fragment' });
		privateStorage(this).type = BBCodeNode.FRAGMENT_NODE;
		BBCodeFragmentNode.makeNonEnumerableProperty(this, 'value');
		BBCodeFragmentNode.makeNonEnumerableProperty(this, 'attributes');
		BBCodeFragmentNode.freezeProperty(this, nameSymbol, '#fragment');
	}

	clone(options: { deep?: boolean } = {}): BBCodeFragmentNode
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

		return this.getScheme().createFragment({
			children,
		});
	}
}
