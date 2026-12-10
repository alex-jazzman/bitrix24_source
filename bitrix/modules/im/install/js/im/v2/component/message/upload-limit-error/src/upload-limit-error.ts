import { Extension, Loc, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { defineComponent, type PropType } from 'ui.vue3';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { RichLoc } from 'ui.vue3.components.rich-loc';
import { HeadlineXs, TextSm } from 'ui.system.typography.vue';

import { BaseMessage } from 'im.v2.component.message.base';
import { DialogScrollThreshold, EventType } from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { Notifier } from 'im.v2.lib.notifier';
import { UploadManager } from 'im.v2.lib.uploading';
import { type ImModelMessage } from 'im.v2.model';
import { UploadingService } from 'im.v2.provider.service.uploading';

import { PromoterLifecycleMethods } from './classes/promoter-lifecycle';

import './css/upload-limit-error.css';

const INFO_HELPER_EXTENSION = 'ui.info-helper';
const TEST_IDS = {
	root: 'im-upload-limit-error',
	tariffLink: 'im-upload-limit-error-tariff-link',
	retryButton: 'im-upload-limit-error-retry-button',
};

type UploadLimitComponentParams = {
	batchId?: string,
};

type PopupCloseHandler = (event: { getTarget: () => unknown }) => void;

// @vue/component
export const UploadLimitErrorMessage = defineComponent({
	name: 'ImUploadLimitErrorMessage',
	components: {
		BaseMessage,
		HeadlineXs,
		RichLoc,
		TextSm,
		UiButton,
	},
	props: {
		item: {
			type: Object as PropType<ImModelMessage>,
			required: true,
		},
		dialogId: {
			type: String,
			required: true,
		},
	},
	setup()
	{
		return {
			AirButtonStyle,
			ButtonSize,
			TEST_IDS,
		};
	},
	data(): { isRetrying: boolean, popupCloseHandler: PopupCloseHandler | null }
	{
		return {
			isRetrying: false,
			popupCloseHandler: null,
		};
	},
	computed: {
		message(): ImModelMessage
		{
			return this.item;
		},
		batchId(): string
		{
			const params = this.message.componentParams as UploadLimitComponentParams;
			const batchId = params?.batchId;

			return Type.isStringFilled(batchId) ? batchId : '';
		},
		infoHelperCode(): string
		{
			const code = UploadingService.getInstance().getSendBatch(this.batchId)?.getInfoHelperCode();

			return Type.isStringFilled(code) ? code : '';
		},
		hasTariffLink(): boolean
		{
			const settings = Extension.getSettings(INFO_HELPER_EXTENSION);

			return this.infoHelperCode !== '' && settings.get('popupProviderEnabled', false) === true;
		},
		title(): string
		{
			return Loc.getMessage('IM_MESSAGE_UPLOAD_LIMIT_ERROR_TITLE') ?? '';
		},
		description(): string
		{
			return Loc.getMessage('IM_MESSAGE_UPLOAD_LIMIT_ERROR_DESCRIPTION') ?? '';
		},
		retryButtonText(): string
		{
			return Loc.getMessage('IM_MESSAGE_UPLOAD_LIMIT_ERROR_RETRY') ?? '';
		},
	},
	mounted(): void
	{
		// the banner is an async component, so on a chat that opens with it as the last
		// message it mounts after the list has already settled; without a repeated scroll
		// the taller row leaves the retry button below the bottom of the list
		EventEmitter.emit(EventType.dialog.scrollToBottom, {
			chatId: this.message.chatId,
			threshold: DialogScrollThreshold.halfScreenUp,
			animation: false,
		});
	},
	beforeUnmount(): void
	{
		this.unbindPopupClose();
	},
	methods: {
		...PromoterLifecycleMethods,
		async handleRetry(): Promise<void>
		{
			if (this.isRetrying || !Type.isStringFilled(this.batchId))
			{
				return;
			}

			this.isRetrying = true;
			try
			{
				await UploadingService.getInstance().retryBatch(
					this.batchId,
					async (params) => (new UploadManager()).upload(params),
				);
			}
			catch (error)
			{
				Logger.error('UploadLimitErrorMessage: failed to retry the send batch', error);
				Notifier.onDefaultError();
			}
			finally
			{
				this.isRetrying = false;
			}
		},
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
	`,
});
