import
{
	Loc,
}
	from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

const SEARCH_APPLY_DELAY = 350;

export const SearchField = {
	name: 'CrmTimelineNavigationSearchField',
	components: { BIcon },
	props:
	{
		modelValue:
		{
			type: String,
			default: '',
		},
		loading:
		{
			type: Boolean,
			default: false,
		},
	},
	emits: ['apply', 'clear'],
	data()
	{
		return {
			value: this.modelValue,
			composing: false,
			applyTimer: null,
			appliedValue: this.normalize(this.modelValue),
		};
	},
	watch:
	{
		modelValue(value)
		{
			if (!this.composing)
			{
				this.cancelApply();
				this.value = value;
				this.appliedValue = this.normalize(value);
			}
		},
	},
	beforeUnmount()
	{
		this.cancelApply();
	},
	methods:
	{
		loc(code)
		{
			return Loc.getMessage(code);
		},
		normalize(value)
		{
			return String(value ?? '').trim();
		},
		cancelApply()
		{
			if (this.applyTimer !== null)
			{
				clearTimeout(this.applyTimer);
				this.applyTimer = null;
			}
		},
		apply()
		{
			this.cancelApply();
			const value = this.normalize(this.value);
			if (value === this.appliedValue)
			{
				return;
			}

			this.appliedValue = value;
			this.$emit('apply', value);
		},
		scheduleApply()
		{
			this.cancelApply();
			if (this.composing || this.normalize(this.value) === this.appliedValue)
			{
				return;
			}

			this.applyTimer = setTimeout(() => this.apply(), SEARCH_APPLY_DELAY);
		},
		applyInput()
		{
			if (this.composing)
			{
				return;
			}

			if (this.normalize(this.value) === '')
			{
				this.apply();

				return;
			}

			this.scheduleApply();
		},
		onInput(event)
		{
			this.value = event.target.value;
			this.applyInput();
		},
		onCompositionStart()
		{
			this.cancelApply();
			this.composing = true;
		},
		onCompositionEnd(event)
		{
			this.composing = false;
			this.value = event.target.value;
			this.applyInput();
		},
		onKeydown(event)
		{
			if (event.key === 'Enter' && !this.composing && !event.isComposing)
			{
				event.preventDefault();
				this.apply();
			}
		},
		clear()
		{
			this.cancelApply();
			this.value = '';
			if (this.appliedValue !== '')
			{
				this.appliedValue = '';
				this.$emit('clear');
			}
			this.$nextTick(() => this.$refs.input?.focus());
		},
	},
	setup()
	{
		return { Outline };
	},
	template: `
		<div class="crm-timeline-navigation__search">
			<input
				ref="input"
				type="search"
				:value="value"
				:placeholder="loc('CRM_TIMELINE_NAV_SEARCH_PLACEHOLDER')"
				:aria-label="loc('CRM_TIMELINE_NAV_SEARCH_ARIA_LABEL')"
				@input="onInput"
				@compositionstart="onCompositionStart"
				@compositionend="onCompositionEnd"
				@keydown="onKeydown"
			>
			<button
				v-if="value"
				type="button"
				class="crm-timeline-navigation__icon-button"
				:aria-label="loc('CRM_TIMELINE_NAV_SEARCH_CLEAR_ARIA_LABEL')"
				@click="clear"
			><BIcon :name="Outline.CROSS_M" :size="20"/></button>
			<span class="crm-timeline-navigation__field-indicator" aria-hidden="true">
				<span v-if="loading" class="crm-timeline-navigation__spinner"></span>
			</span>
		</div>
	`,
};
