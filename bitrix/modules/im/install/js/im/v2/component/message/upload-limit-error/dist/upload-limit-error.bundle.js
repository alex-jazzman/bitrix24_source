/* eslint-disable */
this.BX = this.BX || {};
this.BX.IM = this.BX.IM || {};
this.BX.IM.V2 = this.BX.IM.V2 || {};
this.BX.IM.V2.Component = this.BX.IM.V2.Component || {};
(function (exports, main_core, main_core_events, ui_vue3, ui_vue3_components_button, ui_vue3_components_richLoc, ui_system_typography_vue, im_v2_component_message_base, im_v2_const, im_v2_lib_logger, im_v2_lib_notifier, im_v2_lib_uploading, im_v2_provider_service_uploading, ui_infoHelper) {
	'use strict';

	const POPUP_CLOSE_EVENT = 'BX.Main.Popup:onClose';
	const POPUP_SHOW_EVENT = 'BX.Main.Popup:onShow';
	const PromoterLifecycleMethods = {
		handleTariffClick() {
			const bindElement = this.$refs.tariffLink;
			if (!main_core.Type.isStringFilled(this.infoHelperCode) || !main_core.Type.isElementNode(bindElement)) {
				return;
			}
			const popup = this.showPopupRaised(() => {
				PromoterLifecycleDependencies.getPromoter({
					code: this.infoHelperCode,
					bindElement
				}).show();
			});
			if (popup !== null) {
				this.unbindPopupClose();
				this.bindPopupClose(bindElement, popup);
			}
		},
		handleTariffKeydown(event) {
			if (event.key !== 'Enter' && event.key !== ' ') {
				return;
			}
			event.preventDefault();
			this.handleTariffClick();
		},
		showPopupRaised(show) {
			let shownPopup = null;
			const onShow = event => {
				const popup = event.getTarget();
				const popupContainer = main_core.Type.isFunction(popup?.getPopupContainer) ? popup.getPopupContainer() : null;
				if (!main_core.Type.isElementNode(popupContainer)) {
					return;
				}
				main_core_events.EventEmitter.unsubscribe(POPUP_SHOW_EVENT, onShow);
				shownPopup = popup;
				main_core.ZIndexManager.bringToFront(popupContainer);
			};
			main_core_events.EventEmitter.subscribe(POPUP_SHOW_EVENT, onShow);
			try {
				show();
			} finally {
				main_core_events.EventEmitter.unsubscribe(POPUP_SHOW_EVENT, onShow);
			}
			return shownPopup;
		},
		bindPopupClose(initiator, popup) {
			const onClose = event => {
				if (event.getTarget() !== popup) {
					return;
				}
				main_core_events.EventEmitter.unsubscribe(POPUP_CLOSE_EVENT, onClose);
				this.popupCloseHandler = null;
				if (main_core.Type.isElementNode(initiator) && main_core.Type.isFunction(initiator.focus)) {
					initiator.focus();
				}
			};
			this.popupCloseHandler = onClose;
			main_core_events.EventEmitter.subscribe(POPUP_CLOSE_EVENT, onClose);
		},
		unbindPopupClose() {
			if (!main_core.Type.isFunction(this.popupCloseHandler)) {
				return;
			}
			main_core_events.EventEmitter.unsubscribe(POPUP_CLOSE_EVENT, this.popupCloseHandler);
			this.popupCloseHandler = null;
		}
	};
	const PromoterLifecycleDependencies = {
		getPromoter: options => ui_infoHelper.FeaturePromotersRegistry.getPromoter(options)
	};

	const INFO_HELPER_EXTENSION = 'ui.info-helper';
	const TEST_IDS = {
		root: 'im-upload-limit-error',
		tariffLink: 'im-upload-limit-error-tariff-link',
		retryButton: 'im-upload-limit-error-retry-button'
	};
	const UploadLimitErrorMessage = ui_vue3.defineComponent({
		name: 'ImUploadLimitErrorMessage',
		components: {
			BaseMessage: im_v2_component_message_base.BaseMessage,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			RichLoc: ui_vue3_components_richLoc.RichLoc,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			item: {
				type: Object,
				required: true
			},
			dialogId: {
				type: String,
				required: true
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				TEST_IDS
			};
		},
		data() {
			return {
				isRetrying: false,
				popupCloseHandler: null
			};
		},
		computed: {
			message() {
				return this.item;
			},
			batchId() {
				const params = this.message.componentParams;
				const batchId = params?.batchId;
				return main_core.Type.isStringFilled(batchId) ? batchId : '';
			},
			infoHelperCode() {
				const code = im_v2_provider_service_uploading.UploadingService.getInstance().getSendBatch(this.batchId)?.getInfoHelperCode();
				return main_core.Type.isStringFilled(code) ? code : '';
			},
			hasTariffLink() {
				const settings = main_core.Extension.getSettings(INFO_HELPER_EXTENSION);
				return this.infoHelperCode !== '' && settings.get('popupProviderEnabled', false) === true;
			},
			title() {
				return main_core.Loc.getMessage('IM_MESSAGE_UPLOAD_LIMIT_ERROR_TITLE') ?? '';
			},
			description() {
				return main_core.Loc.getMessage('IM_MESSAGE_UPLOAD_LIMIT_ERROR_DESCRIPTION') ?? '';
			},
			retryButtonText() {
				return main_core.Loc.getMessage('IM_MESSAGE_UPLOAD_LIMIT_ERROR_RETRY') ?? '';
			}
		},
		mounted() {
			main_core_events.EventEmitter.emit(im_v2_const.EventType.dialog.scrollToBottom, {
				chatId: this.message.chatId,
				threshold: im_v2_const.DialogScrollThreshold.halfScreenUp,
				animation: false
			});
		},
		beforeUnmount() {
			this.unbindPopupClose();
		},
		methods: {
			...PromoterLifecycleMethods,
			async handleRetry() {
				if (this.isRetrying || !main_core.Type.isStringFilled(this.batchId)) {
					return;
				}
				this.isRetrying = true;
				try {
					await im_v2_provider_service_uploading.UploadingService.getInstance().retryBatch(this.batchId, async params => new im_v2_lib_uploading.UploadManager().upload(params));
				} catch (error) {
					im_v2_lib_logger.Logger.error('UploadLimitErrorMessage: failed to retry the send batch', error);
					im_v2_lib_notifier.Notifier.onDefaultError();
				} finally {
					this.isRetrying = false;
				}
			}
		},
		template: `
		<BaseMessage
			:item="item"
			:dialogId="dialogId"
			:withError="true"
			:withReactions="false"
			:withContextMenu="false"
			:withRetryButton="false"
		>
			<div
				class="bx-im-message-upload-limit-error__container"
				role="alert"
				:data-testid="TEST_IDS.root"
			>
				<HeadlineXs className="bx-im-message-upload-limit-error__title">
					{{ title }}
				</HeadlineXs>
				<TextSm tag="div" className="bx-im-message-upload-limit-error__description">
					<RichLoc :text="description" placeholder="[tariff]" tag="span">
						<template #tariff="{ text }">
							<span
								v-if="hasTariffLink"
								class="bx-im-message-upload-limit-error__tariff-link"
								ref="tariffLink"
								role="link"
								tabindex="0"
								:data-testid="TEST_IDS.tariffLink"
								@click="handleTariffClick"
								@keydown="handleTariffKeydown"
							>
								{{ text }}
							</span>
							<span v-else>{{ text }}</span>
						</template>
					</RichLoc>
				</TextSm>
				<div class="bx-im-message-upload-limit-error__retry-button">
					<UiButton
						:text="retryButtonText"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.TINTED"
						:loading="isRetrying"
						:dataset="{ testid: TEST_IDS.retryButton }"
						@click="handleRetry"
					/>
				</div>
			</div>
		</BaseMessage>
	`
	});

	exports.UploadLimitErrorMessage = UploadLimitErrorMessage;

})(this.BX.IM.V2.Component.Message = this.BX.IM.V2.Component.Message || {}, BX, BX.Event, BX.Vue3, BX.Vue3.Components, BX.UI.Vue3.Components, BX.UI.System.Typography.Vue, BX.Messenger.v2.Component.Message, BX.Messenger.v2.Const, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib, BX.Messenger.v2.Service, BX.UI);
//# sourceMappingURL=upload-limit-error.bundle.js.map
