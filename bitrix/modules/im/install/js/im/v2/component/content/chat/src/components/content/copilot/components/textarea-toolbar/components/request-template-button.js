import { Runtime } from 'main.core';
import { Outline as OutlineIcons } from 'ui.icon-set.api.core';
import { ChipDesign, ChipSize, Chip } from 'ui.system.chip.vue';

import { CHAT_SURFACE, ChatSurface } from 'im.v2.const';
import { Logger } from 'im.v2.lib.logger';
import { SendingService } from 'im.v2.provider.service.sending';

import { ToolbarHint } from './toolbar-hint';

const LIBRARY_EXTENSION = 'aiassistant.request-template-library';

// @vue/component
export const RequestTemplateButton = {
	name: 'RequestTemplateButton',
	components: { Chip, ToolbarHint },
	inject: {
		// the sidebar widget provides its surface; the main messenger provides nothing
		[CHAT_SURFACE]: { from: CHAT_SURFACE, default: ChatSurface.main },
	},
	props: {
		dialogId: {
			type: String,
			required: true,
		},
		isExpanded: {
			type: Boolean,
			default: true,
		},
	},
	data(): { isOpening: boolean }
	{
		return { isOpening: false };
	},
	computed: {
		OutlineIcons: () => OutlineIcons,
		ChipDesign: () => ChipDesign,
		ChipSize: () => ChipSize,
		chipText(): string
		{
			return this.loc('IM_CONTENT_COPILOT_REQUEST_TEMPLATE_BUTTON');
		},
		hintText(): string
		{
			return this.loc('IM_CONTENT_COPILOT_REQUEST_TEMPLATE_HINT');
		},
		isHintEnabled(): boolean
		{
			return !this.isExpanded;
		},
		// the start screen has no chat yet: the send has nowhere to go until the first message makes one
		isTempChat(): boolean
		{
			return this.$store.getters['copilot/chats/isTempChat'](this.dialogId);
		},
		isLaunchAllowed(): boolean
		{
			return !this.isTempChat;
		},
	},
	// the library lives in popups outside the chat, so a chat that goes away must take its own away too
	beforeUnmount()
	{
		this.library?.closeFor(this);
	},
	methods: {
		// The chip stays in place on the start screen - the toolbar must not jump under the hand - but
		// the tap does nothing there. The library is opened once per tap: a second tap while the
		// extension is still loading is ignored, and the library itself keeps a single window.
		onClick()
		{
			if (!this.isLaunchAllowed || this.isOpening)
			{
				return;
			}

			void this.openRequestTemplateLibrary();
		},
		// single entry point of the library: the library itself lives in the aiassistant module
		openRequestTemplateLibrary(): Promise
		{
			this.isOpening = true;

			return Runtime.loadExtension(LIBRARY_EXTENSION).then(({ RequestTemplateLibrary }) => {
				this.isOpening = false;
				this.library = RequestTemplateLibrary;
				RequestTemplateLibrary.open({
					source: this.chatSurface,
					targetNode: this.$refs.chip?.$el,
					owner: this,
					onLaunch: (record) => this.launchRequestTemplate(record),
				});
			}).catch((error) => {
				this.isOpening = false;
				Logger.error('RequestTemplateButton: error loading request template library', error);
			});
		},
		// Launching is an ordinary message: the instruction is visible in the chat while the key, type
		// and version travel in the parameters, so the assistant knows where the request came from.
		launchRequestTemplate(
			record: { id: string, type: string, version: number, instruction: string, section?: string },
		): void
		{
			// the library could have been opened before the chat of the start screen was made
			if (!this.isLaunchAllowed)
			{
				return;
			}

			// the section travels within the same mark; an unknown one leaves the mark without the field
			const template = { id: record.id, type: record.type, version: record.version };
			if (record.section)
			{
				template.section = record.section;
			}

			void SendingService.getInstance().sendAiRequestTemplate({
				dialogId: this.dialogId,
				text: record.instruction,
				template,
			});
		},
		loc(phraseCode: string): string
		{
			return this.$Bitrix.Loc.getMessage(phraseCode);
		},
	},
	template: `
		<ToolbarHint
			:text="hintText"
			:hintEnabled="isHintEnabled"
		>
			<Chip
				ref="chip"
				data-testid="copilot-request-template-chip"
				:text="chipText"
				:collapsed="!isExpanded"
				:icon="OutlineIcons.BOOK_OPEN"
				:rounded="true"
				:size="ChipSize.Sm"
				:design="ChipDesign.Outline"
				:trimmable="true"
				@click="onClick"
			/>
		</ToolbarHint>
	`,
};
