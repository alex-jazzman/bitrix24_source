import { Dom, type JsonObject } from 'main.core';

import { type ImModelSidebarFileTab } from 'im.v2.model';

import '../css/detail-tabs.css';

const ARROW_CONTROL_SIZE = 50;

// A tab renamed after its title has been translated gets a new version of the phrase, not a new code.
const TAB_TITLE_PHRASE_VERSION = Object.freeze({
	AUDIO: '_MSGVER_1',
	BRIEF: '_MSGVER_2',
});

// @vue/component
export const DetailTabs = {
	name: 'DetailTabs',
	props:
	{
		tabs: {
			type: Array,
			default: () => [],
		},
	},
	emits: ['tabSelect'],
	data(): JsonObject
	{
		return {
			hasLeftControl: false,
			hasRightControl: false,
			currentElementIndex: 0,
			highlightOffsetLeft: 0,
			highlightWidth: 0,
		};
	},
	computed:
	{
		highlightStyle(): JsonObject
		{
			return {
				left: `${this.highlightOffsetLeft}px`,
				width: `${this.highlightWidth}px`,
			};
		},
	},
	watch:
	{
		currentElementIndex(newIndex: number)
		{
			this.updateHighlightPosition(newIndex);
			this.$emit('tabSelect', this.tabs[newIndex]);
			this.scrollToElement(newIndex);
		},
	},
	mounted()
	{
		if (this.$refs.tabs.scrollWidth > this.$refs.tabs.offsetWidth)
		{
			this.hasRightControl = true;
		}

		this.updateHighlightPosition(this.currentElementIndex);
	},
	methods:
	{
		getElementNodeByIndex(index: number): HTMLElement
		{
			return [...this.$refs.tabs.children].filter((node) => {
				return !Dom.hasClass(node, 'bx-sidebar-tabs-highlight');
			})[index];
		},
		updateHighlightPosition(index: number)
		{
			const element = this.getElementNodeByIndex(index);
			this.highlightOffsetLeft = element.offsetLeft;
			this.highlightWidth = element.offsetWidth;
		},
		scrollToElement(elementIndex: number)
		{
			const element = this.getElementNodeByIndex(elementIndex);
			this.$refs.tabs.scroll({ left: element.offsetLeft - ARROW_CONTROL_SIZE, behavior: 'smooth' });
		},
		onTabClick(event)
		{
			this.currentElementIndex = event.index;
		},
		getTabTitle(tab: ImModelSidebarFileTab): string
		{
			const tabNameToUpperCase = tab.toUpperCase();
			const phraseVersion = TAB_TITLE_PHRASE_VERSION[tabNameToUpperCase] ?? '';

			return this.$Bitrix.Loc.getMessage(`IM_SIDEBAR_FILES_${tabNameToUpperCase}_TAB${phraseVersion}`);
		},
		isSelectedTab(index: number): boolean
		{
			return index === this.currentElementIndex;
		},
		onLeftClick()
		{
			if (this.currentElementIndex <= 0)
			{
				return;
			}

			this.currentElementIndex--;
		},
		onRightClick()
		{
			if (this.currentElementIndex >= this.tabs.length - 1)
			{
				return;
			}

			this.currentElementIndex++;
		},
		updateControlsVisibility()
		{
			this.hasRightControl = this.$refs.tabs.scrollWidth > this.$refs.tabs.scrollLeft + this.$refs.tabs.clientWidth;
			this.hasLeftControl = this.$refs.tabs.scrollLeft > 0;
		},
	},
	template: `
		<div
			class="bx-im-sidebar-detail-tabs__container bx-im-sidebar-detail-tabs__scope"
			data-testid="im-sidebar-detail-tabs"
		>
			<div v-if="hasLeftControl" @click.stop="onLeftClick" class="bx-im-sidebar-ears__control --left">
				<div class="bx-im-sidebar__forward-icon"></div>
			</div>
			<div v-if="hasRightControl" @click.stop="onRightClick" class="bx-im-sidebar-ears__control --right">
				<div class="bx-im-sidebar__forward-icon"></div>
			</div>
			<div class="bx-im-sidebar-ears__elements --hidden-scroll" ref="tabs" @scroll.passive="updateControlsVisibility">
				<div class="bx-sidebar-tabs-highlight" :style="highlightStyle"></div>
				<div
					v-for="(tab, index) in tabs"
					:key="tab"
					class="bx-im-sidebar-detail-tabs__item"
					:class="[isSelectedTab(index) ? '--selected' : '']"
					:data-testid="'im-sidebar-detail-tab-' + tab"
					@click="onTabClick({index: index})"
				>
					<div class="bx-im-sidebar-detail-tabs__item-title">{{ getTabTitle(tab) }}</div>
				</div>
			</div>
		</div>
	`,
};