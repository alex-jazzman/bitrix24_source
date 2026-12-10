import { Outline } from 'ui.icon-set.api.vue';
import { Loc } from 'main.core';

import { IconButton } from '../../../../shared/ui';
import { ACTIVATION_STATUS } from '../../../../shared/constants';
import './activation-top-btn.css';

type ActivationTopBtnSetup = {
	iconSet: { [string]: string },
};

// @vue/component
export const ActivationTopBtn = {
	name: 'ActivationTopBtn',
	components: {
		IconButton,
	},
	props: {
		/** @type Block */
		block: {
			type: Object,
			required: true,
		},
		size: {
			type: Number,
			default: 18,
		},
	},
	emits: ['changeActivation'],
	setup(): ActivationTopBtnSetup
	{
		return {
			iconSet: Outline,
		};
	},
	computed: {
		activationName(): string
		{
			return this.block.activity.Activated === ACTIVATION_STATUS.ACTIVE
				? Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_PAUSE_ARIA_LABEL')
				: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_RESUME_ARIA_LABEL');
		},
		activationIcon(): string
		{
			return this.block.activity.Activated === ACTIVATION_STATUS.ACTIVE
				? this.iconSet.PAUSE_L
				: this.iconSet.PLAY_L;
		},
	},
	template: `
		<IconButton
			:icon-name="activationIcon"
			:aria-label="activationName"
			:size="size"
			@click="$emit('changeActivation')"
		/>
	`,
};
