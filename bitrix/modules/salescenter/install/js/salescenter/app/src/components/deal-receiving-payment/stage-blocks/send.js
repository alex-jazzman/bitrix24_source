import {Loc} from 'main.core';
import { SendStageMixin } from '../../stage-blocks/send-stage-mixin';

export default {
	mixins: [SendStageMixin],
	props: {
		buttonLabel: {
			type: String,
			required: true,
		},
		buttonEnabled: {
			type: Boolean,
			required: true,
		},
		showWhatClientSeesControl: {
			type: Boolean,
			required: true,
		},
	},
	computed: {
		buttonClass()
		{
			return {'salescenter-app-payment-by-sms-item-disabled': this.buttonEnabled === false};
		},
	},
	methods: {
		showWhatClientSees(event)
		{
			BX.Salescenter.Manager.openWhatClientSee(event);
		},
		submit(event)
		{
			this.$emit('on-submit', event);
		},
	},
	template: `
		<div
			:class="buttonClass"
			class="salescenter-app-payment-by-sms-item-show salescenter-app-payment-by-sms-item salescenter-app-payment-by-sms-item-send"
			role="group"
			:aria-labelledby="sendStageLabelledBy"
		>
			<div class="salescenter-app-payment-by-sms-item-counter">
				<div class="salescenter-app-payment-by-sms-item-counter-rounder"></div>
				<div class="salescenter-app-payment-by-sms-item-counter-line"></div>
				<div class="salescenter-app-payment-by-sms-item-counter-number"></div>
			</div>
			<visually-hidden :id="sendStageTitleId">{{ sendStageTitle }}</visually-hidden>
			<visually-hidden :id="statusId" v-if="stageStatusText">{{ stageStatusText }}</visually-hidden>
			<div class="">
				<div class="salescenter-app-payment-by-sms-item-container">
					<div class="salescenter-app-payment-by-sms-item-container-payment">
						<div class="salescenter-app-payment-by-sms-item-container-payment-inline">
							<button
								type="button"
								v-bind="sendButtonAttrs"
								:class="sendButtonClass"
								@click="submit($event)"
								class="ui-btn ui-btn-lg ui-btn-success ui-btn-round"
							>
								{{buttonLabel}}
							</button>
							<div
								v-if="showWhatClientSeesControl"
								@click="showWhatClientSees"
								@keydown.enter.prevent="showWhatClientSees"
								@keydown.space.prevent="showWhatClientSees"
								class="salescenter-app-add-item-link salescenter-a11y-focusable"
								role="button"
								tabindex="0"
							>
								${Loc.getMessage('SALESCENTER_SEND_ORDER_BY_SMS_SENDER_TEMPLATE_WHAT_DOES_CLIENT_SEE')}
							</div>
						</div>
					</div>
				</div>
			</div>
		</div>
	`
}
