import { FadeAnimation } from 'im.v2.component.animation';
import { ChatHeader, UserCounter } from 'im.v2.component.content.elements';
import { LineLoader } from 'im.v2.component.elements.loader';
import { type ImModelChat } from 'im.v2.model';

import '../css/header.css';

// The title of the process stays the title of the chat for the messenger and the mobile client, while the
// card it is embedded in names the conversation by its kind, the way the chat of a task does.
// @vue/component
export const WorkflowChatHeader = {
	name: 'WorkflowChatHeader',
	components: { ChatHeader, UserCounter, LineLoader, FadeAnimation },
	props:
	{
		dialogId: {
			type: String,
			default: '',
		},
	},
	computed:
	{
		dialog(): ImModelChat
		{
			return this.$store.getters['chats/get'](this.dialogId, true);
		},
		isInited(): boolean
		{
			return this.dialog.inited;
		},
		isMuted(): boolean
		{
			return this.dialog.isMuted;
		},
	},
	methods:
	{
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<ChatHeader :dialogId="dialogId">
			<template #left>
				<div class="bx-im-workflow-chat-header__left_container">
					<div class="bx-im-workflow-chat-header__avatar"></div>
					<div class="bx-im-workflow-chat-header__info">
						<div class="bx-im-workflow-chat-header__title" data-testid="workflow-chat-header-title">
							{{ loc('IM_WORKFLOW_CHAT_HEADER_TITLE') }}
							<span
								v-if="isMuted"
								class="bx-im-workflow-chat-header__muted-icon"
								data-testid="workflow-chat-header-muted-icon"
								role="img"
								:aria-label="loc('IM_WORKFLOW_CHAT_HEADER_MUTED_ICON')"
							></span>
						</div>
						<LineLoader v-if="!isInited" :width="50" :height="16" />
						<FadeAnimation :duration="100">
							<UserCounter v-if="isInited" :dialogId="dialogId" />
						</FadeAnimation>
					</div>
				</div>
			</template>
		</ChatHeader>
	`,
};
