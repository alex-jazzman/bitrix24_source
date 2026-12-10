import {Hint} from 'ui.hint';

const hint = Hint.createInstance({
	popupParameters: {
		closeByEsc: true,
		role: 'tooltip',
	},
});

export function initMouseHint(node: HTMLElement): void
{
	hint.initOwnerDocument(node);
	hint.initNode(node);
}
