import
{
	Loc,
}
	from 'main.core';
import
{
	QuickTypes,
}
	from './quick-types';
export const FilterPopup = {
	name: 'CrmTimelineNavigationFilterPopup',
	components:
	{
		QuickTypes,
	},
	props:
	{
		id:
		{
			type: String,
			required: true,
		},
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
		loading:
		{
			type: Boolean,
			default: false,
		},
		error:
		{
			type: Object,
			default: null,
		},
		technicalPresent:
		{
			type: Boolean,
			default: false,
		},
	},
	emits: ['close', 'retry', 'toggle'],
	watch:
	{
		rows()
		{
			this.focusFirstType();
		},
	},
	mounted()
	{
		this.$refs.dialog.focus();
		if (this.rows.length > 0 && !this.loading)
		{
			this.focusFirstType();
		}
	},
	methods:
	{
		loc(code)
		{
			return Loc.getMessage(code);
		},
		focusFirstType()
		{
			this.$nextTick(() => {
				const dialog = this.$refs.dialog;
				if (this.rows.length > 0 && (!document.activeElement || dialog.contains(document.activeElement)))
				{
					dialog.querySelector('.crm-timeline-navigation__type-row:not(.--technical)')?.focus();
				}
			});
		},
		onKeydown(event)
		{
			if (event.key === 'Escape')
			{
				event.preventDefault();
				event.stopPropagation();
				this.$emit('close');

				return;
			}

			if (event.key !== 'Tab')
			{
				return;
			}
			const controls = [...this.$refs.dialog.querySelectorAll('button:not([disabled]), input:not([disabled])')];
			const first = controls[0];
			const last = controls.at(-1);
			if (event.shiftKey && document.activeElement === first)
			{
				event.preventDefault();
				last?.focus();
			}
			else if (!event.shiftKey && document.activeElement === last)
			{
				event.preventDefault();
				first?.focus();
			}
		},
	},
	template: `
		<div
			:id="id" ref="dialog" role="dialog" aria-modal="true" tabindex="-1"
			class="crm-timeline-navigation__dialog" :aria-label="loc('CRM_TIMELINE_NAV_TYPES_ARIA_DIALOG')"
			:aria-busy="loading ? 'true' : 'false'" @keydown="onKeydown"
		>
			<div class="crm-timeline-navigation__dialog-head">
				<strong>{{ loc('CRM_TIMELINE_NAV_TYPES_CHIP_ALL') }}</strong>
				<button
					type="button"
					:aria-label="loc('CRM_TIMELINE_NAV_CLOSE_ARIA_LABEL')"
					@click="$emit('close')"
				>×</button>
			</div>
			<p v-if="loading" role="status">{{ loc('CRM_TIMELINE_NAV_LOADING') }}</p>
			<div v-else-if="error" role="status">
				{{ loc('CRM_TIMELINE_NAV_ERROR') }}
				<button type="button" @click="$emit('retry')">
					{{ loc('CRM_TIMELINE_NAV_RETRY') }}
				</button>
			</div>
			<p v-else-if="rows.length === 0">{{ loc('CRM_TIMELINE_NAV_EMPTY') }}</p>
			<QuickTypes
				v-else
				v-bind="$props"
				@toggle="$emit('toggle', $event)"
			/>
		</div>
	`,
};
