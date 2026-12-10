import { TextXs, Text2Xs } from 'ui.system.typography.vue';

import { AgendaVariant } from '../lib/agenda-const';

import { AgendaItem } from './agenda-item';

// @vue/component
export const AgendaGroup = {
	name: 'ReplicationAgendaGroup',
	components: {
		TextXs,
		Text2Xs,
		AgendaItem,
	},
	props: {
		title: {
			type: String,
			required: true,
		},
		items: {
			type: Array,
			default: () => [],
		},
		scope: {
			type: String,
			required: true,
		},
		variant: {
			type: String,
			default: AgendaVariant.Panel,
		},
		canOpenRule: {
			type: Boolean,
			default: false,
		},
		card: {
			type: Boolean,
			default: false,
		},
		showHeader: {
			type: Boolean,
			default: true,
		},
		isToday: {
			type: Boolean,
			default: false,
		},
		isFuture: {
			type: Boolean,
			default: false,
		},
		tzOffset: {
			type: Number,
			default: 0,
		},
	},
	emits: ['open'],
	computed: {
		// the bare number next to the title says nothing to a screen reader (WCAG 1.3.1),
		// so the count is spelled out in the accessible name of the group heading
		headerLabel(): string
		{
			const count = this.loc('TASKS_V2_REPLICATION_AGENDA_GROUP_COUNT', {
				'#COUNT#': this.items.length,
			});

			return `${this.title}, ${count}`;
		},
	},
	methods: {
		itemKey(item: Object, index: number): string
		{
			return item.taskId ? `t${item.taskId}` : `${item.templateId}-${item.when}-${index}`;
		},
	},
	template: `
		<div
			class="tasks-replication-agenda-group"
			data-testid="tasks-replication-agenda-group"
			:class="{ '--card': card }"
			:data-agenda-group-today="isToday ? 'true' : undefined"
			:data-agenda-group-future="isFuture ? 'true' : undefined"
		>
			<div v-if="showHeader" class="tasks-replication-agenda-group__header">
				<TextXs tag="h3" accent :aria-label="headerLabel">{{ title }}</TextXs>
				<Text2Xs class="tasks-replication-agenda-group__count" aria-hidden="true">{{ items.length }}</Text2Xs>
			</div>
			<div class="tasks-replication-agenda-group__list">
				<AgendaItem
					v-for="(item, index) in items"
					:key="itemKey(item, index)"
					:item="item"
					:scope="scope"
					:variant="variant"
					:canOpenRule="canOpenRule"
					:tzOffset="tzOffset"
					@open="$emit('open', $event)"
				/>
			</div>
		</div>
	`,
};
