import { Loc, Type } from 'main.core';
import { AlertDesign } from 'ui.system.alert';
import { Alert } from 'ui.system.alert.vue';
import { mapState } from 'ui.vue3.pinia';

import { type TemplateChangeEntry, useVersionHistoryStore } from '../../../entities/blocks/stores/version-history';
import { buildChangePhrase } from '../../../features/blocks/ui/version-history-dialog/change-phrase';
import { buildVersionDiffValuePair } from './version-diff-value.ts';

import './style.css';

const DIFF_CHANGE_PHRASE_PREFIX = 'BIZPROCDESIGNER_EDITOR_VERSION_DIFF_CHANGE_';

let versionDiffListIdCounter = 0;

function getMessage(phraseCode: string): string
{
	return Loc.getMessage(phraseCode) ?? '';
}

function isDetailedChange(entry: TemplateChangeEntry): boolean
{
	if (!Type.isString(entry.oldValue) || !Type.isString(entry.newValue))
	{
		return false;
	}

	return entry.elementType === 'blockTitle'
		|| (entry.elementType === 'blockSetting' && Type.isStringFilled(entry.settingTitle))
	;
}

// @vue/component
export const VersionDiffList = {
	name: 'VersionDiffList',
	components: { Alert },
	props: {
		blockId: {
			type: String,
			required: true,
		},
	},
	setup(): Object
	{
		versionDiffListIdCounter++;

		return {
			idBase: `editor-chart-version-diff-${versionDiffListIdCounter}`,
		};
	},
	data(): Object
	{
		return {
			isDetailsShown: false,
			expandedRows: {},
		};
	},
	computed: {
		...mapState(useVersionHistoryStore, ['getBlockDiffCategory', 'getBlockDifferences']),
		AlertDesign: () => AlertDesign,
		detailsId(): string
		{
			return `${this.idBase}-details`;
		},
		category(): ?string
		{
			return this.getBlockDiffCategory(this.blockId);
		},
		isNew(): boolean
		{
			return this.category === 'new';
		},
		newBlockText(): string
		{
			return getMessage('BIZPROCDESIGNER_EDITOR_VERSION_DIFF_LIST_NEW');
		},
		title(): string
		{
			return getMessage('BIZPROCDESIGNER_EDITOR_VERSION_DIFF_LIST_TITLE');
		},
		detailsToggleText(): string
		{
			return getMessage(
				this.isDetailsShown
					? 'BIZPROCDESIGNER_EDITOR_MESSAGE_COLLAPSE_LINKS'
					: 'BIZPROCDESIGNER_EDITOR_MESSAGE_SHOW_LINKS',
			);
		},
		viewedValueLabel(): string
		{
			return getMessage('BIZPROCDESIGNER_EDITOR_VERSION_DIFF_LIST_VIEWED_VALUE');
		},
		currentValueLabel(): string
		{
			return getMessage('BIZPROCDESIGNER_EDITOR_VERSION_DIFF_LIST_CURRENT_VALUE');
		},
		emptyValueText(): string
		{
			return getMessage('BIZPROCDESIGNER_EDITOR_VERSION_DIFF_LIST_EMPTY_VALUE');
		},
		emptyFragmentText(): string
		{
			return getMessage('BIZPROCDESIGNER_EDITOR_VERSION_DIFF_LIST_EMPTY_FRAGMENT');
		},
		entries(): Array<TemplateChangeEntry>
		{
			return this.getBlockDifferences(this.blockId);
		},
		details(): Array<Object>
		{
			return this.entries
				.map((entry: TemplateChangeEntry, index: number) => ({ entry, index }))
				.filter(({ entry }) => isDetailedChange(entry))
				.map(({ entry, index }) => ({
					id: index,
					title: entry.elementType === 'blockTitle'
						? getMessage('BIZPROCDESIGNER_EDITOR_VERSION_DIFF_LIST_BLOCK_TITLE')
						: entry.settingTitle,
					...buildVersionDiffValuePair(entry.newValue, entry.oldValue),
				}))
			;
		},
		lines(): Array<string>
		{
			return this.entries
				.filter((entry: TemplateChangeEntry) => !isDetailedChange(entry))
				.filter((entry: TemplateChangeEntry) => (
					entry.elementType !== 'blockSettings' || this.details.length === 0
				))
				.map((entry: TemplateChangeEntry) => buildChangePhrase(entry, DIFF_CHANGE_PHRASE_PREFIX))
			;
		},
		auxiliaryLines(): Array<string>
		{
			return this.details.length === 0
				? []
				: this.entries
					.filter((entry: TemplateChangeEntry) => entry.elementType === 'blockSettings')
					.map(() => getMessage('BIZPROCDESIGNER_EDITOR_VERSION_DIFF_CHANGE_BLOCK_SETTINGS_OTHER'))
			;
		},
	},
	watch: {
		blockId(): void
		{
			this.isDetailsShown = false;
			this.expandedRows = {};
		},
		entries(): void
		{
			this.isDetailsShown = false;
			this.expandedRows = {};
		},
	},
	methods: {
		toggleDetails(): void
		{
			this.isDetailsShown = !this.isDetailsShown;
		},
		isExpanded(rowId: number): boolean
		{
			return this.expandedRows[rowId] === true;
		},
		toggleExpanded(rowId: number): void
		{
			this.expandedRows[rowId] = !this.isExpanded(rowId);
		},
		getValueParts(detail: Object, valueKey: 'viewed' | 'current'): Array<Object>
		{
			const value = detail[valueKey];

			return this.isExpanded(detail.id) ? value.fullParts : value.previewParts;
		},
		getToggleText(rowId: number): string
		{
			return getMessage(
				this.isExpanded(rowId)
					? 'BIZPROCDESIGNER_EDITOR_VERSION_DIFF_LIST_COLLAPSE_VALUE'
					: 'BIZPROCDESIGNER_EDITOR_VERSION_DIFF_LIST_EXPAND_VALUE',
			);
		},
		getValuesId(rowId: number): string
		{
			return `${this.idBase}-values-${rowId}`;
		},
	},
	template: `
		<Alert
			v-if="category"
			class="editor-chart-version-diff-list"
			:design="AlertDesign.tintedWarning"
		>
			<template v-if="isNew">{{ newBlockText }}</template>
			<template v-else>
				<div class="editor-chart-version-diff-list__summary">
					<span class="editor-chart-version-diff-list__title">{{ title }}</span>
					<button
						type="button"
						class="editor-chart-version-diff-list__show-more"
						:aria-expanded="isDetailsShown ? 'true' : 'false'"
						:aria-controls="isDetailsShown ? detailsId : null"
						data-testid="bizprocdesigner-editor-version-diff-details-toggle"
						@click="toggleDetails"
					>{{ detailsToggleText }}</button>
				</div>
				<div
					v-if="isDetailsShown"
					:id="detailsId"
					class="editor-chart-version-diff-list__content"
					data-testid="bizprocdesigner-editor-version-diff-details"
				>
					<div class="editor-chart-version-diff-list__details">
						<section
							v-for="detail in details"
							:key="detail.id"
							class="editor-chart-version-diff-list__detail"
							data-testid="bizprocdesigner-editor-version-diff-detail"
						>
							<h4 class="editor-chart-version-diff-list__detail-title">{{ detail.title }}</h4>
							<div
								:id="getValuesId(detail.id)"
								class="editor-chart-version-diff-list__values"
							>
								<div class="editor-chart-version-diff-list__value-row">
									<div class="editor-chart-version-diff-list__value-label">{{ viewedValueLabel }}</div>
									<div
										class="editor-chart-version-diff-list__value"
										data-testid="bizprocdesigner-editor-version-diff-viewed-value"
									>
										<mark v-if="detail.viewed.isEmpty">{{ emptyValueText }}</mark>
										<template
											v-else
											v-for="(part, index) in getValueParts(detail, 'viewed')"
											:key="index"
										>
											<mark v-if="part.changed" :class="{ '--empty': part.empty }">
												{{ part.empty ? emptyFragmentText : part.text }}
											</mark>
											<template v-else>{{ part.text }}</template>
										</template>
									</div>
								</div>
								<div class="editor-chart-version-diff-list__value-row">
									<div class="editor-chart-version-diff-list__value-label">{{ currentValueLabel }}</div>
									<div
										class="editor-chart-version-diff-list__value"
										data-testid="bizprocdesigner-editor-version-diff-current-value"
									>
										<mark v-if="detail.current.isEmpty">{{ emptyValueText }}</mark>
										<template
											v-else
											v-for="(part, index) in getValueParts(detail, 'current')"
											:key="index"
										>
											<mark v-if="part.changed" :class="{ '--empty': part.empty }">
												{{ part.empty ? emptyFragmentText : part.text }}
											</mark>
											<template v-else>{{ part.text }}</template>
										</template>
									</div>
								</div>
							</div>
							<button
								v-if="detail.isCollapsible"
								type="button"
								class="editor-chart-version-diff-list__value-toggle"
								:aria-expanded="isExpanded(detail.id) ? 'true' : 'false'"
								:aria-controls="getValuesId(detail.id)"
								data-testid="bizprocdesigner-editor-version-diff-value-toggle"
								@click="toggleExpanded(detail.id)"
							>{{ getToggleText(detail.id) }}</button>
						</section>
					</div>
					<ul
						v-if="lines.length > 0"
						class="editor-chart-version-diff-list__items"
						data-testid="bizprocdesigner-editor-version-diff-list"
					>
						<li v-for="(line, index) in lines" :key="index">{{ line }}</li>
					</ul>
					<div
						v-for="(line, index) in auxiliaryLines"
						:key="index"
						class="editor-chart-version-diff-list__auxiliary"
						data-testid="bizprocdesigner-editor-version-diff-auxiliary"
					>{{ line }}</div>
				</div>
			</template>
		</Alert>
	`,
};
