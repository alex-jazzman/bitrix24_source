import
{
	Loc,
}
	from 'main.core';
export const QuickTypes = {
	name: 'CrmTimelineNavigationQuickTypes',
	props:
	{
		rows:
		{
			type: Array,
			default: () => [],
		},
		selected:
		{
			type: Array,
			default: () => [],
		},
		technicalPresent:
		{
			type: Boolean,
			default: false,
		},
	},
	emits: ['toggle'],
	methods:
	{
		loc(code)
		{
			return Loc.getMessage(code);
		},
		rowKeys(row)
		{
			return [row.key];
		},
		state(row)
		{
			return this.selected.includes(row.key);
		},
		onKeydown(event)
		{
			const controls = [...this.$el.querySelectorAll('[role="checkbox"]')];
			const index = controls.indexOf(event.currentTarget);
			let next = index;
			switch (event.key)
			{
				case 'ArrowDown':
				{
					next = Math.min(index + 1, controls.length - 1);
					break;
				}

				case 'ArrowUp':
				{
					next = Math.max(index - 1, 0);
					break;
				}

				case 'Home':
				{
					next = 0;
					break;
				}

				case 'End':
				{
					next = controls.length - 1;
					break;
				}

				default:
				{
					return;
				}
			}
			event.preventDefault();
			controls[next]?.focus();
		},
	},
	template: `
		<div class="crm-timeline-navigation__type-list">
			<template v-for="row in rows" :key="row.key">
				<button
					type="button" role="checkbox" class="crm-timeline-navigation__type-row"
					:aria-checked="String(state(row))" @keydown="onKeydown" @click="$emit('toggle', rowKeys(row))"
				>
					<span class="ui-icon-set" :class="'--' + row.icon" aria-hidden="true"></span>
					{{ row.title }}
				</button>
			</template>
			<button
				v-if="technicalPresent || selected.includes('technical')" type="button" role="checkbox"
				class="crm-timeline-navigation__type-row --technical"
				:aria-checked="selected.includes('technical') ? 'true' : 'false'"
				@keydown="onKeydown" @click="$emit('toggle', ['technical'])"
			>{{ loc('CRM_TIMELINE_NAV_TECHNICAL') }}</button>
		</div>
	`,
};
