import { defineComponent } from 'ui.vue3';

import { type LocFunction } from 'call.plugin.loc';

import '../../css/chat-panel-loader.css';

// The wait of the right column while the chat is raised. Not the skeleton of the list: a column of a chat
// drawn with the tiles of rows reads as a second list. The form follows the wait of the messenger -- a
// turning ring with a caption -- but the component is ours: the one of the messenger is internal to im.
// The caption repeats its wording, so our wait and the one of the messenger right behind it read as one.
export const ChatPanelLoader = defineComponent({
	name: 'CallSyncCallsChatPanelLoader',
	inject: {
		loc: {
			default:
				(): LocFunction => (key: string): string => key,
		},
	},
	methods: {
		getMessage(messageId: string): string
		{
			return (this.loc as LocFunction)(messageId);
		},
	},
	// Nothing here takes the focus: the reader keeps the row they pressed. The ring is decoration. The wait
	// is said by the live region of the host, outside of the busy column: a region in here would be silenced.
	template: /* HTML */ `
		<div class="call-sync-calls-chat-panel-loader" data-testid="call-sync-calls-chat-panel-loader">
			<div class="call-sync-calls-chat-panel-loader__ring" aria-hidden="true"/>
			<p class="call-sync-calls-chat-panel-loader__text">{{ getMessage('CALL_SYNC_CALLS_CHAT_LOADING') }}</p>
		</div>
	`,
});
