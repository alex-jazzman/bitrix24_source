import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { TextSm } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';

import { type VersionRecord } from './types';

import './slider.css';

export const VersionHistorySlider = defineComponent({
	name: 'MarketVersionHistorySlider',
	components: {
		BIcon,
		TextSm,
	},
	props: {
		versions: {
			type: Array as PropType<VersionRecord[]>,
			default: () => [],
		},
	},
	data(): { currentIndex: number }
	{
		return {
			currentIndex: 0,
		};
	},
	computed: {
		currentVersion(): VersionRecord | null
		{
			return this.versions[this.currentIndex] ?? null;
		},
		previousIcon(): string
		{
			return Outline.CHEVRON_LEFT_M;
		},
		nextIcon(): string
		{
			return Outline.CHEVRON_RIGHT_M;
		},
		hasMultipleVersions(): boolean
		{
			return this.versions.length > 1;
		},
		versionTitle(): string
		{
			return Loc.getMessage(
				'MARKET_VERSION_HISTORY_JS_VERSION',
				{ '#VERSION#': String(this.currentVersion?.VERSION ?? '') },
			) ?? '';
		},
		previousLabel(): string
		{
			return Loc.getMessage('MARKET_VERSION_HISTORY_JS_PREVIOUS_VERSION_ARIA') ?? '';
		},
		nextLabel(): string
		{
			return Loc.getMessage('MARKET_VERSION_HISTORY_JS_NEW_VERSION_ARIA') ?? '';
		},
	},
	methods: {
		announceCurrentVersion(): void
		{
			if (!this.currentVersion)
			{
				return;
			}

			LiveAnnouncer.announce(
				Loc.getMessage(
					'MARKET_VERSION_HISTORY_JS_VERSION_SELECTED_ARIA',
					{ '#VERSION#': String(this.currentVersion.VERSION) },
				) ?? '',
			);
		},
		handlePreviousVersion(): void
		{
			const count = this.versions.length;
			this.currentIndex = (this.currentIndex + 1) % count;
			this.announceCurrentVersion();
		},
		handleNextVersion(): void
		{
			const count = this.versions.length;
			this.currentIndex = (this.currentIndex - 1 + count) % count;
			this.announceCurrentVersion();
		},
	},
	template: `
		<div
			v-if="currentVersion"
			class="market-version-history-slider"
			data-testid="market-version-history-slider"
		>
			<div class="market-version-history-slider__header">
				<slot name="title"/>
				<div class="market-version-history-slider__nav">
					<button
						v-if="hasMultipleVersions"
						type="button"
						class="market-version-history-slider__button"
						data-testid="market-popup-install-version-previous-button"
						:aria-label="previousLabel"
						@click="handlePreviousVersion"
					>
						<BIcon
							:name="previousIcon"
							:size="20"
							color="var(--ui-color-base-3)"
						/>
					</button>
					<TextSm
						className="market-version-history-slider__version"
						data-testid="market-version-history-slider-version"
						:data-version="currentVersion.VERSION"
					>
						{{ versionTitle }}
					</TextSm>
					<button
						v-if="hasMultipleVersions"
						type="button"
						class="market-version-history-slider__button"
						data-testid="market-popup-install-version-next-button"
						:aria-label="nextLabel"
						@click="handleNextVersion"
					>
						<BIcon
							:name="nextIcon"
							:size="20"
							color="var(--ui-color-base-3)"
						/>
					</button>
				</div>
			</div>
			<div
				v-if="currentVersion.TEXT"
				class="market-version-history-slider__content"
				data-testid="market-version-history-slider-text"
				v-html="currentVersion.TEXT"
			></div>
		</div>
	`,
});
