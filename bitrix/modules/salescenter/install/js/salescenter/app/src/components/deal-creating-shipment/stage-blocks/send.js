import {Loc} from 'main.core';
import { SendStageMixin } from '../../stage-blocks/send-stage-mixin';

export default {
	mixins: [SendStageMixin],
	props: {
		buttonEnabled: {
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
								${Loc.getMessage('SALESCENTER_CREATE_SHIPMENT')}
							</button>
						</div>
					</div>
				</div>
			</div>
		</div>
	`
}
