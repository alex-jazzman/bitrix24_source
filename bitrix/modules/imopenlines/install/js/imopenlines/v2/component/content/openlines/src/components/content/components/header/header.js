import 'ui.notification';
import { type JsonObject } from 'main.core';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { BIcon, Outline as OutlineIcons, Main as MainIcons } from 'ui.icon-set.api.vue';

import { ChatHeader } from 'im.v2.component.content.elements';
import { Notifier } from 'im.v2.lib.notifier';
import { type ImModelChat } from 'im.v2.model';

import { type ImolModelSession } from 'imopenlines.v2.model';
import { SessionFinishService } from 'imopenlines.v2.provider.service';

import { SessionCloseGuard } from '../../classes/session-close-guard';
import { AddToChat } from '../entity-selector/add-to-chat/add-to-chat';
import { ChatTransfer } from '../entity-selector/chat-transfer/chat-transfer';

import './css/header.css';

// @vue/component
export const OpenLinesHeader = {
	name: 'OpenLinesHeader',
	components: { ChatHeader, ChatTransfer, AddToChat, BIcon },
	props:
	{
		dialogId: {
			type: String,
			required: true,
		},
	},
	data(): JsonObject
	{
		return {
			showChatTransferPopup: false,
			showAddToChatPopup: false,
		};
	},
	computed:
	{
		OutlineIcons: () => OutlineIcons,
		MainIcons: () => MainIcons,
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		session(): ImolModelSession
		{
			return this.$store.getters['openLines/sessions/getByChatId'](this.dialog.chatId, true);
		},
		isClosed(): boolean
		{
			return this.session ? this.session.isClosed : false;
		},
		isOwner(): boolean
		{
			return this.$store.getters['openLines/sessions/isOwner'](this.dialogId);
		},
		isCurrentOperatorBot(): boolean
		{
			return this.$store.getters['openLines/sessions/isCurrentOperatorBot'](this.dialogId);
		},
		hasAnotherOperator(): boolean
		{
			return this.$store.getters['openLines/sessions/hasAnotherOperator'](this.dialogId);
		},
		canFinishChat(): boolean
		{
			return this.isOwner || this.hasAnotherOperator;
		},
	},
	methods:
	{
		onFinish(): void
		{
			if (this.isOwner)
			{
				this.finishOwnChat();

				return;
			}

			this.showFinishAnotherChatConfirm();
		},
		finishOwnChat(): void
		{
			void this.getSessionCloseGuard().finishChat(this.dialogId)
				.then((isFinished: boolean) => {
					if (isFinished)
					{
						this.notifyChatClosed();
					}
				})
				.catch(() => Notifier.onDefaultError());
		},
		finishAnotherChat(): void
		{
			void this.getSessionFinishService().finishAnotherChat(this.dialogId)
				.then(() => this.notifyChatClosed())
				.catch(() => Notifier.onDefaultError());
		},
		showFinishAnotherChatConfirm(): void
		{
			const message = this.isCurrentOperatorBot
				? this.loc('IMOL_CONTENT_HEADER_FINISH_CONFIRM_TEXT')
				: this.loc('IMOL_CONTENT_HEADER_FINISH_CONFIRM_TEXT_OPERATOR');

			MessageBox.show({
				title: this.loc('IMOL_CONTENT_HEADER_FINISH_CONFIRM_TITLE'),
				message,
				modal: true,
				buttons: MessageBoxButtons.OK_CANCEL,
				okCaption: this.loc('IMOL_CONTENT_HEADER_FINISH_CONFIRM_OK'),
				cancelCaption: this.loc('IMOL_CONTENT_HEADER_FINISH_CONFIRM_CANCEL'),
				onOk: (messageBox) => {
					this.finishAnotherChat();
					messageBox.close();
				},
				onCancel: (messageBox) => {
					messageBox.close();
				},
			});
		},
		notifyChatClosed(): void
		{
			BX.UI.Notification.Center.notify({
				content: this.loc('IMOL_CONTENT_HEADER_FINISH_NOTIFICATION'),
			});
		},
		openChatTransferPopup()
		{
			this.showChatTransferPopup = true;
		},
		openAddToChatPopup()
		{
			this.showAddToChatPopup = true;
		},
		closeAddToChatPopup()
		{
			this.showAddToChatPopup = false;
		},
		getSessionFinishService(): SessionFinishService
		{
			if (!this.sessionFinishService)
			{
				this.sessionFinishService = new SessionFinishService();
			}

			return this.sessionFinishService;
		},
		getSessionCloseGuard(): SessionCloseGuard
		{
			if (!this.sessionCloseGuard)
			{
				this.sessionCloseGuard = new SessionCloseGuard();
			}

			return this.sessionCloseGuard;
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<div class="bx-imol-header-button_container">
			<ChatHeader
				:dialogId="dialogId"
				:withCallButton="false"
				:withSearchButton="true"
			>
				<template #add-to-chat-button>
					<button
						:title="loc('IMOL_CONTENT_HEADER_BUTTON_ADD_TO_CHAT')"
						:class="{'--active': showAddToChatPopup}"
						class="bx-imol-header-button_container-item bx-imol-header-button__icon-container"
						@click="openAddToChatPopup"
						ref="add-to-chat"
					>
						<BIcon :name="MainIcons.PERSON_PLUS" />
					</button>
					<AddToChat
						:bindElement="$refs['add-to-chat'] || {}"
						:dialogId="dialogId"
						:showPopup="showAddToChatPopup"
						@close="closeAddToChatPopup"
					/>
				</template>
				<template v-if="!isClosed" #before-actions>
					<ul class="bx-imol-header-button_container-list">
						<li v-if="canFinishChat" class="bx-imol-header-button_container-item">
							<button
								:title="loc('IMOL_CONTENT_HEADER_BUTTON_FINISH')"
								class="bx-imol-header-button__icon-container"
								data-testid="openlines-header-finish-btn"
								@click="onFinish"
							>
								<BIcon :name="OutlineIcons.CIRCLE_CHECK" class="bx-imol-header-button__icon" />
							</button>
						</li>
						<li v-if="isOwner" class="bx-imol-header-button_container-item">
							<button
								:title="loc('IMOL_CONTENT_BUTTON_TRANSFER')"
								:class="{'--active': showChatTransferPopup}"
								class="bx-imol-header-button__icon-container"
								@click="openChatTransferPopup"
								ref="transfer-chat"
							>
								<BIcon :name="OutlineIcons.FORWARD" class="bx-imol-header-button__icon" />
							</button>
						</li>
					</ul>
				</template>
			</ChatHeader>
			<ChatTransfer
				:bindElement="$refs['transfer-chat'] || {}"
				:dialogId="dialogId"
				:showPopup="showChatTransferPopup"
				:popupConfig="{offsetTop: 15, offsetLeft: -300}"
				@close="showChatTransferPopup = false"
			/>
		</div>
	`,
};
