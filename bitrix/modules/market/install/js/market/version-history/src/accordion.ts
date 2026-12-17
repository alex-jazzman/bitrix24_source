import { Loc, Text } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { LabelSize, LabelStyle } from 'ui.system.label';
import { Label } from 'ui.system.label.vue';
import { HeadlineMd } from 'ui.system.typography.vue';
import { defineComponent, type PropType } from 'ui.vue3';

import { type VersionRecord } from './types';

import './accordion.css';

export const VersionHistoryAccordion = defineComponent({
	name: 'MarketVersionHistoryAccordion',
	components: {
		BIcon,
		HeadlineMd,
		Label,
	},
	props: {
		versions: {
			type: Array as PropType<VersionRecord[]>,
			default: () => [],
		},
		installedVersion: {
			type: Number as PropType<number | null>,
			default: null,
		},
	},
	data(): { isExpanded: boolean, listId: string }
	{
		return {
			isExpanded: true,
			listId: `market-version-history-list-${Text.getRandom()}`,
		};
	},
	computed: {
		title(): string
		{
			return Loc.getMessage('MARKET_VERSION_HISTORY_JS_TITLE') ?? '';
		},
		chevronIcon(): string
		{
			return this.isExpanded ? Outline.CHEVRON_TOP_M : Outline.CHEVRON_DOWN_M;
		},
		installedLabel(): string
		{
			return Loc.getMessage('MARKET_VERSION_HISTORY_JS_INSTALLED') ?? '';
		},
		updateLabel(): string
		{
			return Loc.getMessage('MARKET_VERSION_HISTORY_JS_IN_UPDATE') ?? '';
		},
		installedStyle(): string
		{
			return LabelStyle.TINTED_SUCCESS;
		},
		updateStyle(): string
		{
			return LabelStyle.TINTED_NO_ACCENT;
		},
		labelSize(): string
		{
			return LabelSize.SM;
		},
	},
	methods: {
		toggle(): void
		{
			this.isExpanded = !this.isExpanded;
		},
		getVersionTitle(version: number): string
		{
			return Loc.getMessage('MARKET_VERSION_HISTORY_JS_VERSION', { '#VERSION#': String(version) }) ?? '';
		},
		isInstalled(version: number): boolean
		{
			return this.installedVersion !== null && Number(version) === this.installedVersion;
		},
		isInUpdate(version: number): boolean
		{
			return this.installedVersion !== null && Number(version) > this.installedVersion;
		},
	},
	template: `
		<section
			v-if="versions.length > 0"
			class="market-version-history"
			data-testid="market-version-history"
		>
			<button
				type="button"
				class="market-version-history__title"
				data-testid="market-version-history-toggle"
				:aria-expanded="isExpanded ? 'true' : 'false'"
				:aria-controls="listId"
				@click="toggle"
			>
				<HeadlineMd tag="span">{{ title }}</HeadlineMd>
				<BIcon
					:name="chevronIcon"
					:size="20"
					color="var(--ui-color-base-3)"
					aria-hidden="true"
				/>
			</button>
			<div
				v-if="isExpanded"
				:id="listId"
				class="market-version-history__list"
				data-testid="market-version-history-list"
			>
				<div
					v-for="record in versions"
					:key="record.VERSION"
					class="market-version-history__item"
					data-testid="market-version-history-item"
					:data-version="record.VERSION"
				>
					<div class="market-version-history__item-main">
						<div class="market-version-history__item-version">
							{{ getVersionTitle(record.VERSION) }}
							<Label
								v-if="isInstalled(record.VERSION)"
								:style="installedStyle"
								:size="labelSize"
								:value="installedLabel"
								data-testid="market-version-history-label-installed"
							/>
							<Label
								v-else-if="isInUpdate(record.VERSION)"
								:style="updateStyle"
								:size="labelSize"
								:value="updateLabel"
								data-testid="market-version-history-label-update"
							/>
						</div>
						<div
							v-if="record.TEXT"
							class="market-version-history__item-text"
							data-testid="market-version-history-item-text"
							v-html="record.TEXT"
						></div>
					</div>
					<div
						v-if="record.DATE"
						class="market-version-history__item-date"
						data-testid="market-version-history-item-date"
					>
						{{ record.DATE }}
					</div>
				</div>
			</div>
		</section>
	`,
});
