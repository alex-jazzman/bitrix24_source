import { Loc, Text } from 'main.core';
import { Switcher } from 'ui.vue3.components.switcher';
import { TextXl } from 'ui.system.typography.vue';

import { buildAccessibleSwitcherOptions } from '../consts';

// @vue/component
export const PublicAccessHeader = {
	name: 'PublicAccessHeader',
	components: { Switcher, TextXl },
	props: {
		isActive: { type: Boolean, required: true },
		isDisabled: { type: Boolean, default: false },
		isToggleBlocked: { type: Boolean, default: false },
	},
	emits: ['toggle', 'blockedToggle'],
	data()
	{
		const titleId = `disk-sharing-public-access-title-${Text.getRandom()}`;

		return {
			titleId,
			switcherOptions: buildAccessibleSwitcherOptions(titleId),
		};
	},
	methods: {
		handleToggle(value)
		{
			// the wrapper has already rolled the widget back to isActive, so a blocked
			// attempt only has to leave isActive untouched upstream
			if (this.isToggleBlocked)
			{
				this.$emit('blockedToggle', value);

				return;
			}

			this.$emit('toggle', value);
		},
	},
	template: `
		<div class="access-public-block__header">
			<Switcher
				class="access-public-block__switcher"
				data-testid="disk-sharing-access-public-switcher"
				:isChecked="isActive"
				:isDisabled="isDisabled"
				:options="switcherOptions"
				@check="handleToggle(true)"
				@uncheck="handleToggle(false)"
			/>
			<TextXl
				tag="div"
				:id="titleId"
				className="access-public-block__title"
			>
				${Loc.getMessage('DISK_SHARING_ACCESS_POPUP_PUBLIC_SWITCHER_ACTION')}
			</TextXl>
		</div>
	`,
};
