import { BaseChatContent } from 'im.v2.component.content.elements';
import { ChatDialog } from 'im.v2.component.dialog.chat';
import { ChatTextarea } from 'im.v2.component.textarea';

import { WorkflowChatHeader } from './components/header';

// @vue/component
export const WorkflowChatContent = {
	name: 'WorkflowChatContent',
	components: { BaseChatContent, WorkflowChatHeader, ChatDialog, ChatTextarea },
	props:
	{
		dialogId: {
			type: String,
			default: '',
		},
		withSidebar: {
			type: Boolean,
			default: true,
		},
	},
	template: `
		<BaseChatContent :dialogId="dialogId" :withSidebar="withSidebar">
			<template #header>
				<WorkflowChatHeader :dialogId="dialogId" />
			</template>
			<template #dialog>
				<ChatDialog
					:dialogId="dialogId"
					:key="dialogId"
					:reloadOnExit="false"
					:directForward="true"
				/>
			</template>
			<template #textarea>
				<ChatTextarea
					:dialogId="dialogId"
					:key="dialogId"
					:withMarket="true"
					:withAutoFocus="false"
					:withKeyboardNavigation="true"
				/>
			</template>
		</BaseChatContent>
	`,
};
