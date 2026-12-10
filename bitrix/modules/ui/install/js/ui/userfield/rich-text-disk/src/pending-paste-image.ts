import {
	$getState,
	$setState,
	createState,
	DecoratorNode,
	type DOMConversionMap,
	type DOMExportOutput,
} from 'ui.lexical.core';

export type PasteImageIdentity = object;
const identities = new WeakMap<Node, PasteImageIdentity>();
const identityState = createState<'diskPasteImage', PasteImageIdentity | null>('diskPasteImage', {
	parse: () => null,
	unparse: () => null,
});

export function markPasteImage(element: HTMLImageElement): PasteImageIdentity
{
	const identity = {};
	identities.set(element, identity);

	return identity;
}

export class PendingPasteImageNode extends DecoratorNode<null>
{
	$config()
	{
		return this.config('disk-pending-image', { extends: DecoratorNode });
	}

	static importDOM(): DOMConversionMap
	{
		return {
			img: (element) => {
				const identity = identities.get(element);

				return identity ? {
					priority: 4,
					conversion: () => ({ node: $setState(new PendingPasteImageNode(), identityState, identity) }),
				} : null;
			},
		};
	}

	getIdentity(): PasteImageIdentity | null
	{
		return $getState(this, identityState);
	}

	createDOM(): HTMLElement
	{
		const element = document.createElement('span');
		element.setAttribute('aria-hidden', 'true');
		element.contentEditable = 'false';
		element.textContent = '…';

		return element;
	}

	updateDOM(): false
	{
		return false;
	}

	isInline(): true
	{
		return true;
	}

	decorate(): null
	{
		return null;
	}

	isKeyboardSelectable(): false
	{
		return false;
	}

	isSelected(): false
	{
		// Lexical includes selected decorator nodes in the internal clipboard JSON.
		return false;
	}

	exportDOM(): DOMExportOutput
	{
		return { element: null };
	}
}
