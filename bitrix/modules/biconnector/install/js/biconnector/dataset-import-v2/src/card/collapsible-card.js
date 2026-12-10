import { Hint } from 'ui.hint';
import { bindFocusHint } from '../lib/focus-hint';

export const CollapsibleCard = {
	props: {
		id: {
			type: String,
			required: true,
		},
		title: {
			type: String,
			required: true,
		},
		hint: {
			type: String,
			default: '',
		},
		iconClass: {
			type: String,
			default: '--o-database',
		},
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	mounted()
	{
		this.initHint();
	},
	updated()
	{
		this.initHint();
	},
	beforeUnmount()
	{
		this.unbindFocusHint();
	},
	methods:
	{
		initHint()
		{
			if (this.hint && !this.disabled && this.$el)
			{
				Hint.init(this.$el);
			}
			this.syncFocusHint();
		},
		syncFocusHint()
		{
			const holder = this.$refs.hintHolder ?? null;
			if (holder === this.focusHintHolder && this.title === this.focusHintOwner)
			{
				return;
			}

			this.unbindFocusHint();
			if (holder)
			{
				this.focusHintHolder = holder;
				this.focusHintOwner = this.title;
				this.focusHintUnbind = bindFocusHint(holder, this.title);
			}
		},
		unbindFocusHint()
		{
			this.focusHintUnbind?.();
			this.focusHintUnbind = null;
			this.focusHintHolder = null;
			this.focusHintOwner = null;
		},
	},
	// language=Vue
	template: `
		<section
			class="biconnector-dataset-import-v2-card"
			:class="{ 'biconnector-dataset-import-v2-card--disabled': disabled }"
			:data-card-id="id"
		>
			<header class="biconnector-dataset-import-v2-card__header">
				<span
					class="biconnector-dataset-import-v2-card__icon ui-icon-set"
					:class="iconClass"
					aria-hidden="true"
				></span>
				<span
					class="biconnector-dataset-import-v2-card__title ui-typography-text-md"
					role="heading"
					aria-level="2"
				>{{ title }}</span>
				<button
					v-if="hint && !disabled"
					ref="hintHolder"
					type="button"
					class="biconnector-dataset-import-v2-card__title-hint"
					:data-hint="hint"
					data-hint-outline
				></button>
				<span v-if="!disabled" class="biconnector-dataset-import-v2-card__header-extra">
					<slot name="header-extra" />
				</span>
			</header>
			<div v-if="!disabled" class="biconnector-dataset-import-v2-card__body">
				<slot />
			</div>
		</section>
	`,
};
