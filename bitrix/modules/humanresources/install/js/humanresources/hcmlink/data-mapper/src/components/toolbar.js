import { Counter } from './counter';
import { Loc } from 'main.core';

import { calcMappedPercent } from '../sync-progress';

import '../styles/toolbar.css';

export const Toolbar = {
	name: 'Toolbar',

	components: {
		Counter,
	},

	emits: [
		'search',
	],

	props: {
		showCounters: {
			required: true,
			type: Boolean,
		},
		mode: {
			required: true,
			type: String,
		},
		countAllPersonsForMap: {
			required: true,
			type: Number,
		},
		countMappedPersons: {
			required: true,
			type: Number,
		},
		countUnmappedPersons: {
			required: true,
			type: Number,
		},
		excludedCount: {
			required: false,
			type: Number,
			default: 0,
		},
		lastJobFinishedAt: {
			required: false,
			type: Date,
			default: null,
		},
	},

	computed: {
		searchPlaceholder(): string
		{
			return this.mode === 'direct'
				? Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_USERS_SEARCH_PLACEHOLDER_DIRECT')
				: Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_USERS_SEARCH_PLACEHOLDER_REVERSE');
		},
		mappedPercent(): Number
		{
			return calcMappedPercent(this.countMappedPersons, this.countUnmappedPersons, this.excludedCount);
		},
		isDone(): boolean
		{
			return this.mappedPercent === 100;
		},
	},

	methods: {
		onSearchPersonName(query): void
		{
			this.$emit('search', query);
		},
	},

	template: `
		<div class="hr-hcmlink-sync__toolbar-row">
			<div class="hr-hcmlink-sync__title-wrapper">
				<div class="hr-hcmlink-sync__title-box">
					<span class="hr-hcmlink-sync__title-item">${Loc.getMessage('HUMANRESOURCES_HCMLINK_MAPPER_SLIDER_TITLE')}</span>
				</div>
			</div>
			<div class="hr-hcmlink-sync__search-container">
				<div v-if="showCounters"
					class="hr-hcmlink-sync__toolbar-bubble hr-hcmlink-sync__toolbar-bubble-right"
					:class="[isDone ? '--done' : '--not-done']"
					data-testid="hr-hcmlink-mapper-sync-percent"
				>
					{{
						$Bitrix.Loc.getMessage(
							'HUMANRESOURCES_HCMLINK_MAPPER_SLIDER_PAGE_MAPPED_TITLE',
							{ '#PERCENT#': mappedPercent }
						)
					}}
				</div>
			</div>
		</div>
		<div v-if="showCounters" class="hr-hcmlink-sync__toolbar-row hr-hcmlink-sync__toolbar-row-counter">
			<Counter
				:countAllPersonsForMap=countAllPersonsForMap
				:countMappedPersons=countMappedPersons
				:countUnmappedPersons=countUnmappedPersons
				:lastJobFinishedAt=lastJobFinishedAt
				:mode=mode
			></Counter>
		</div>
	`,
};
