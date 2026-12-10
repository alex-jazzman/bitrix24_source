import { Dom, Event, Loc, Tag } from 'main.core';
import { Chip, ChipDesign } from 'ui.system.chip';

import { type CatalogNavigationKey, type CatalogNavigationCounts, type TabConfig } from '../catalog';
import { createPopupTabChip } from './popup-tab-chip';

type CatalogPopupTabsNavOptions = {
	tabs: Array<TabConfig>,
	onTabSelect: (string) => void,
	selectedKey?: CatalogNavigationKey,
	counts: CatalogNavigationCounts,
	// false renders the tabs without counters
	showCounters?: boolean,
};

type CatalogPopupNavigationState = {
	selectedKey: CatalogNavigationKey,
	counts: CatalogNavigationCounts,
	// a search covers every tab: no chip reads as selected, the selected one still keeps the tab stop
	searching?: boolean,
};

export class CatalogPopupTabsNav
{
	#tabs: Array<TabConfig>;
	#onTabSelect: (string) => void;
	#tabChips: Map<string, Chip> = new Map();
	#tabCounters: Map<string, (number | null) => void> = new Map();
	#selectedKey: string | null;
	#searching: boolean = false;
	#counts: CatalogNavigationCounts;
	#showCounters: boolean;
	#navNode: HTMLElement | null = null;

	constructor(options: CatalogPopupTabsNavOptions)
	{
		this.#tabs = options.tabs;
		this.#onTabSelect = options.onTabSelect;
		this.#selectedKey = options.selectedKey ?? null;
		this.#counts = options.counts;
		this.#showCounters = options.showCounters !== false;
	}

	render(): HTMLElement
	{
		if (this.#navNode)
		{
			return this.#navNode;
		}

		this.#tabChips.clear();
		this.#navNode = Tag.render`
			<nav
				class="vibecode-catalog__tabs vibecode-catalog__tabs--discovery"
				role="tablist"
				aria-label="${Loc.getMessage('VIBECODECONNECTOR_CATALOG_TABS_LABEL')}"
			></nav>
		`;

		for (const tab of this.#tabs)
		{
			Dom.append(this.#renderChip(tab), this.#navNode);
		}
		Event.bind(this.#navNode, 'keydown', this.#handleKeyDown);
		this.setActiveTab(this.#selectedKey);

		return this.#navNode;
	}

	setActiveTab(tabId: string | null): void
	{
		this.#selectedKey = tabId;
		const focusableTabId = this.#tabChips.has(tabId) ? tabId : this.#tabChips.keys().next().value;
		for (const [candidateTabId, chip] of this.#tabChips)
		{
			const node = chip.getWrapper();

			if (!node)
			{
				continue;
			}

			const isActive = candidateTabId === tabId && !this.#searching;
			chip.setDesign(isActive ? ChipDesign.OutlineAccent2 : ChipDesign.Outline);
			node.setAttribute('aria-selected', isActive ? 'true' : 'false');
			node.tabIndex = candidateTabId === focusableTabId ? 0 : -1;
		}
	}

	/**
	 * Focuses the chip that keeps the tab stop of the list; false when there is none.
	 */
	focusActiveTab(): boolean
	{
		const node = [...this.#tabChips.values()]
			.map((chip) => chip.getWrapper())
			.find((wrapper) => wrapper?.isConnected && wrapper.tabIndex === 0)
		;
		node?.focus();

		return Boolean(node);
	}

	update(state: CatalogPopupNavigationState): void
	{
		this.#counts = state.counts;
		this.#searching = state.searching === true;
		for (const [key, setCounter] of this.#tabCounters)
		{
			setCounter(state.counts[key]);
		}
		this.setActiveTab(state.selectedKey);
	}

	destroy(): void
	{
		if (this.#navNode)
		{
			Event.unbind(this.#navNode, 'keydown', this.#handleKeyDown);
		}

		for (const chip of this.#tabChips.values())
		{
			chip.destroy();
		}
		this.#tabChips.clear();
		this.#tabCounters.clear();
		this.#navNode = null;
	}

	#renderChip(tab: TabConfig): HTMLElement
	{
		const { chip, node, setCounter } = createPopupTabChip(tab, () => this.#onTabSelect(tab.id));

		this.#tabChips.set(tab.id, chip);
		if (this.#showCounters)
		{
			this.#tabCounters.set(tab.id, setCounter);
			setCounter(this.#counts[tab.id]);
		}

		return node;
	}

	#handleKeyDown = (event: KeyboardEvent): void => {
		if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
		{
			return;
		}

		const nodes = [...this.#tabChips.values()].map((chip) => chip.getWrapper()).filter(Boolean);
		const index = nodes.findIndex((node) => node.contains(event.target));
		if (index < 0)
		{
			return;
		}

		event.preventDefault();
		let nextIndex = event.key === 'ArrowLeft' ? index - 1 : index + 1;
		if (event.key === 'Home' || event.key === 'End')
		{
			nextIndex = event.key === 'Home' ? 0 : nodes.length - 1;
		}
		const nextNode = nodes[(nextIndex + nodes.length) % nodes.length];
		nextNode.focus();
		this.#onTabSelect(nextNode.dataset.tabId);
	};
}
