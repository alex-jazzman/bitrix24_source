import { Loc } from 'main.core';
import { StageA11yMixin, StatusTypes } from 'salescenter.component.stage-block';
import { getSubmitButtonAttrs } from './submit-button-attrs';

/**
 * The final send block is shown as a step without a number and a visible title:
 * it is named by hidden text and reports the unavailable state of the step.
 * The unavailable button follows the submit button of the button panel: it is aria-disabled and out of the Tab order,
 * a click still reaches the form handler, which announces the reasons of the block instead of sending.
 */
const SendStageMixin = {
	mixins: [StageA11yMixin],
	computed: {
		stageStatus()
		{
			return this.buttonEnabled === false ? StatusTypes.disabled : null;
		},
		sendStageTitleId()
		{
			return `${this.blockId}-title`;
		},
		sendStageTitle()
		{
			return Loc.getMessage('SALESCENTER_A11Y_STAGE_SEND_TITLE_ARIA');
		},
		sendButtonAttrs(): Object
		{
			return getSubmitButtonAttrs(this.buttonEnabled !== false);
		},
		sendButtonClass(): Object
		{
			return { 'ui-btn-disabled': this.buttonEnabled === false };
		},
		sendStageLabelledBy()
		{
			return this.stageStatusText
				? `${this.sendStageTitleId} ${this.statusId}`
				: this.sendStageTitleId;
		},
	},
};

export {
	SendStageMixin,
};
