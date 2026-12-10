import { Loc } from 'main.core';
import { Outline } from 'ui.icon-set.api.vue';
import { defineComponent } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import { HeadlineSm } from 'ui.system.typography.vue';

import { CLOUD_STAGE, StageType, ViewMode } from '../../const/picker';
import { type ViewModeValue } from '../../const/types';
import { switchViewMode } from '../../feature/switch-view-mode/switch-view-mode';
import {
	isTextEntryTarget,
	listFocusableControls,
	moveHorizontalFocus,
} from '../../lib/composite-navigation/composite-navigation';
import { resolveFallbackTitle } from '../../lib/collection-name/collection-name';
import { useSessionStore } from '../../model/session/session';
import { useSourceStore } from '../../model/source/source';
import { Breadcrumbs } from '../breadcrumbs/breadcrumbs';
import { CloudBreadcrumbs } from '../cloud-browser/cloud-browser';

import './picker-toolbar.css';

const SEARCH_BUTTON_SELECTOR = '[data-testid="universal-disk-picker-search-btn"]';
const VIEW_BUTTON_SELECTORS: { [mode: string]: string } = {
	[ViewMode.List]: '[data-testid="universal-disk-picker-view-list"]',
	[ViewMode.Table]: '[data-testid="universal-disk-picker-view-table"]',
};
const VIEW_BUTTON_LABELS: { [mode: string]: string } = {
	[ViewMode.List]: 'DISK_PICKER_VIEW_LIST',
	[ViewMode.Table]: 'DISK_PICKER_VIEW_TABLE',
};

// Single header row per the BXML layout: breadcrumbs or the current disk name on
// the left, the collapsible search control and the list/table view toggle on the
// right. The view mode is a presentation parameter and does not change the feed,
// the query or the filters. The search itself is owned by the standard filter; the
// button only toggles the shared `searchOpen` state the App reacts to.
// For the keyboard the row is one group: Tab enters at one point, Left/Right walk the
// controls without wrapping; with the search open its input, hosted by the App, is that point.
// An external drive has no search: its feed shows the path in the drive and no search control.
export const PickerToolbar = defineComponent({
	name: 'DiskPickerToolbar',
	components: {
		Breadcrumbs,
		CloudBreadcrumbs,
		HeadlineSm,
		UiButton,
	},
	setup(): Object
	{
		return { ViewMode, Outline, AirButtonStyle, ButtonSize };
	},
	data(): { lastFocused: HTMLElement | null }
	{
		return { lastFocused: null };
	},
	computed: {
		viewMode(): ViewModeValue
		{
			return useSessionStore().viewMode;
		},
		searchOpen(): boolean
		{
			return useSessionStore().searchOpen;
		},
		cloudFeed(): boolean
		{
			return useSessionStore().stageType === CLOUD_STAGE;
		},
		hasBreadcrumbs(): boolean
		{
			return useSessionStore().breadcrumbs.length > 0;
		},
		// Fallback title shown when there are no breadcrumbs: the recent-feed label for
		// the recent feed, otherwise the name of the current disk source.
		fallbackTitle(): string
		{
			const session = useSessionStore();
			const source = useSourceStore().sources.find((entry) => entry.storageId === session.storageId);

			return resolveFallbackTitle({
				isRecent: session.stageType === StageType.Recent,
				sourceTitle: source?.title ?? null,
			});
		},
	},
	mounted(): void
	{
		this.syncButtons();
	},
	// A re-render, including a search button rendered anew after the search collapses,
	// brings the buttons back without the attributes written below.
	updated(): void
	{
		this.syncButtons();
	},
	methods: {
		loc(messageCode: string): string
		{
			return Loc.getMessage(messageCode) ?? '';
		},
		// The switch goes through the scenario: it may change the order of the folder feed.
		setViewMode(mode: ViewModeValue): void
		{
			const session = useSessionStore();
			void switchViewMode(mode, session.callbacks);
		},
		// The two design system styles are what tell the modes apart: the accented one paints
		// the current mode, the plain one leaves the other grey. Nothing is repainted here.
		viewButtonStyle(mode: ViewModeValue): string
		{
			return this.viewMode === mode ? AirButtonStyle.PLAIN_ACCENT : AirButtonStyle.PLAIN_NO_ACCENT;
		},
		// UiButton passes no aria attributes to its <button>, so they are written onto the
		// rendered buttons. On the next tick: until UiButton renders over its own placeholder,
		// the placeholder (without the testid) is what is in the DOM.
		syncButtons(): void
		{
			void this.$nextTick(() => {
				const root = this.$el;
				if (!(root instanceof HTMLElement))
				{
					return;
				}

				const search = root.querySelector<HTMLElement>(SEARCH_BUTTON_SELECTOR);
				if (search !== null)
				{
					search.setAttribute('aria-label', this.loc('DISK_PICKER_SEARCH_OPEN'));
					search.setAttribute('aria-expanded', 'false');
					const hostId = this.findFilterHostId();
					if (hostId === '')
					{
						search.removeAttribute('aria-controls');
					}
					else
					{
						search.setAttribute('aria-controls', hostId);
					}
				}

				Object.keys(VIEW_BUTTON_SELECTORS).forEach((mode: string) => {
					const button = root.querySelector<HTMLElement>(VIEW_BUTTON_SELECTORS[mode]);
					button?.setAttribute('aria-label', this.loc(VIEW_BUTTON_LABELS[mode]));
					button?.setAttribute('aria-pressed', this.viewMode === mode ? 'true' : 'false');
				});
			});
		},
		// The filter host lives at the App root, outside the toolbar.
		findFilterHostId(): string
		{
			const root = (this.$el as HTMLElement).closest('.disk-picker__root');
			const host = root?.querySelector<HTMLElement>('[data-disk-picker-filter-host]') ?? null;

			return host?.id ?? '';
		},
		openSearch(): void
		{
			useSessionStore().setSearchOpen(true);
		},
		handleCompositeFocus(event: FocusEvent): void
		{
			this.lastFocused = event.target instanceof HTMLElement ? event.target : null;
		},
		handleCompositeKeydown(event: KeyboardEvent): void
		{
			if ((event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') || isTextEntryTarget(event.target))
			{
				return;
			}

			if (moveHorizontalFocus(this.$el as HTMLElement, event.key))
			{
				event.preventDefault();
			}
		},
		// Entry point for Tab: the control focused last if still there, else the first one.
		focusEntry(): boolean
		{
			const root = this.$el as HTMLElement | undefined;
			if (!root || (this.searchOpen && useSessionStore().stageType !== CLOUD_STAGE))
			{
				return false;
			}

			const controls = listFocusableControls(root);
			const target = this.lastFocused !== null && controls.includes(this.lastFocused)
				? this.lastFocused
				: controls[0];
			target?.focus();

			return target !== undefined;
		},
	},
	template: `
		<div
			class="disk-picker-toolbar"
			data-disk-picker-group="header"
			data-testid="universal-disk-picker-header"
			@focusin="handleCompositeFocus"
			@keydown="handleCompositeKeydown"
		>
			<div class="disk-picker-toolbar__title" :class="{ '--search-open': searchOpen && !cloudFeed }">
				<CloudBreadcrumbs v-if="cloudFeed"/>
				<Breadcrumbs v-else-if="hasBreadcrumbs"/>
				<HeadlineSm
					v-else
					class="disk-picker-toolbar__title-text"
					:title="fallbackTitle"
				>{{ fallbackTitle }}</HeadlineSm>
			</div>
			<template v-if="!cloudFeed">
				<span v-if="!searchOpen" class="disk-picker-toolbar__search">
					<UiButton
						class="disk-picker-toolbar__button"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:leftIcon="Outline.SEARCH"
						:dataset="{ testid: 'universal-disk-picker-search-btn' }"
						@click="openSearch"
					/>
				</span>
				<div
					v-else
					class="disk-picker-toolbar__search-slot"
					data-disk-picker-search-slot
				></div>
			</template>
			<div class="disk-picker-toolbar__view-toggle" role="group" :aria-label="loc('DISK_PICKER_VIEW_TOGGLE')">
				<UiButton
					class="disk-picker-toolbar__button"
					:class="{ '--view-active': viewMode === ViewMode.List }"
					:size="ButtonSize.MEDIUM"
					:style="viewButtonStyle(ViewMode.List)"
					:leftIcon="Outline.LIST_VIEWER"
					removeRightCorners
					:dataset="{ testid: 'universal-disk-picker-view-list' }"
					@click="setViewMode(ViewMode.List)"
				/>
				<span class="disk-picker-toolbar__view-divider" aria-hidden="true"></span>
				<UiButton
					class="disk-picker-toolbar__button"
					:class="{ '--view-active': viewMode === ViewMode.Table }"
					:size="ButtonSize.MEDIUM"
					:style="viewButtonStyle(ViewMode.Table)"
					:leftIcon="Outline.BULLETED_LIST"
					removeLeftCorners
					:dataset="{ testid: 'universal-disk-picker-view-table' }"
					@click="setViewMode(ViewMode.Table)"
				/>
			</div>
		</div>
	`,
});
