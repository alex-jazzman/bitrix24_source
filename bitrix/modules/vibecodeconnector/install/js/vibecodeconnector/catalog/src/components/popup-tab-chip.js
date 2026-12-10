import { Dom, Type } from 'main.core';
import { Chip, ChipSize, ChipDesign } from 'ui.system.chip';

import { renderTabCounter } from '../utils/counter.js';
import { type TabConfig } from '../catalog';

export function createPopupTabChip(
	tab: TabConfig,
	onClick: () => void,
): { chip: Chip, node: HTMLElement, setCounter: (number | null) => void }
{
	const chip = new Chip({
		size: ChipSize.Md,
		design: ChipDesign.Outline,
		rounded: true,
		compact: true,
		text: tab.title,
		onClick,
	});
	const node = chip.render();

	Dom.addClass(node, 'vibecode-catalog__tab');
	node.dataset.tabId = tab.id;
	node.setAttribute('role', 'tab');
	node.setAttribute('aria-selected', 'false');
	node.setAttribute('data-testid', `vibecode-catalog-tab-${tab.id}`);

	let counterNode = null;
	let counterValue = null;
	const setCounter = (value: number | null): void => {
		// the tab counts new items only, so an empty tab shows no zero
		const nextValue = Type.isNumber(value) && Number.isFinite(value) && value >= 1 ? Math.trunc(value) : null;
		if (counterValue === nextValue)
		{
			return;
		}

		Dom.remove(counterNode);
		counterValue = nextValue;
		counterNode = Type.isNumber(nextValue) ? renderTabCounter(nextValue) : null;
		if (counterNode)
		{
			Dom.append(counterNode, node);
		}
	};
	setCounter(tab.counter);

	return {
		chip,
		node,
		setCounter,
	};
}
