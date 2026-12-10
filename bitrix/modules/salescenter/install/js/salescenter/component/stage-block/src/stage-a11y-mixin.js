import { Loc } from 'main.core';
// registers the <visually-hidden> custom element
import 'ui.a11y';
// loads the phrases of the hidden step state
import 'salescenter.a11y';
import { StatusTypes } from './status-types';

let stageIdCounter = 0;

/**
 * Exposes the status of a step to assistive technologies.
 * The status comes from the injected getStageStatus(); a component may override the stageStatus computed.
 */
const StageA11yMixin = {
	inject: {
		getStageStatus: {
			default: () => () => null,
		},
	},
	data()
	{
		return {
			blockId: `salescenter-stage-block-${++stageIdCounter}`,
		};
	},
	computed: {
		stageStatus()
		{
			return this.getStageStatus();
		},
		isCurrentStage()
		{
			return this.stageStatus === StatusTypes.current;
		},
		stageStatusText()
		{
			if (this.stageStatus === StatusTypes.complete)
			{
				return Loc.getMessage('SALESCENTER_A11Y_STAGE_COMPLETE_ARIA');
			}

			if (this.stageStatus === StatusTypes.disabled)
			{
				return Loc.getMessage('SALESCENTER_A11Y_STAGE_DISABLED_ARIA');
			}

			return '';
		},
		statusId()
		{
			return `${this.blockId}-status`;
		},
	},
};

export {
	StageA11yMixin,
};
