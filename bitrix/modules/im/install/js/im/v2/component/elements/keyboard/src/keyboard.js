import { type JsonObject } from 'main.core';
import { type EventEmitter } from 'main.core.events';

import { KeyboardButtonType, KeyboardButtonContext, type KeyboardButtonConfig } from 'im.v2.const';
import { Analytics } from 'im.v2.lib.analytics';

import { ActionManager } from './classes/action-manager';
import { BotService } from './classes/bot-service';
import { KeyboardButton } from './components/keyboard-button';
import { KeyboardSeparator } from './components/keyboard-separator';
import { type ActionEvent, type CustomCommandEvent } from './types/events';

import './keyboard.css';

export const Keyboard = {
	props: {
		buttons: {
			type: Array,
			required: true,
		},
		dialogId: {
			type: String,
			required: true,
		},
		messageId: {
			type: [Number, String],
			required: true,
		},
	},
	components: { KeyboardButton, KeyboardSeparator },
	data(): JsonObject
	{
		return {
			keyboardBlocked: false,
		};
	},
	emits: ['click'],
	watch: {
		buttons()
		{
			this.keyboardBlocked = false;
		},
	},
	computed: {
		ButtonType: () => KeyboardButtonType,
		preparedButtons(): KeyboardButtonConfig[]
		{
			return this.buttons.filter((button: KeyboardButtonConfig) => {
				return button.context !== KeyboardButtonContext.mobile;
			});
		},
	},
	methods: {
		onButtonActionClick(event: ActionEvent)
		{
			this.getActionManager().handleAction(event);
			this.$emit('click', event);
		},
		onButtonCustomCommandClick(event: CustomCommandEvent)
		{
			this.getBotService().sendCommand(event);
			this.$emit('click', event);
		},
		onButtonLinkClick(button: KeyboardButtonConfig): void
		{
			if (!button.link || this.keyboardBlocked || button.disabled || button.wait)
			{
				return;
			}

			Analytics.getInstance().messageKeyboard.onLinkClick(this.dialogId);
		},
		getActionManager(): ActionManager
		{
			if (!this.actionManager)
			{
				this.actionManager = new ActionManager({
					dialogId: this.dialogId,
					context: { emitter: this.getEmitter() },
				});
			}

			return this.actionManager;
		},
		getBotService(): BotService
		{
			if (!this.botService)
			{
				this.botService = new BotService({
					messageId: this.messageId,
					dialogId: this.dialogId,
				});
			}

			return this.botService;
		},
		getEmitter(): EventEmitter
		{
			return this.$Bitrix.eventEmitter;
		},
	},
	template: `
		<div class="bx-im-keyboard__container">
			<template v-for="button in preparedButtons">
				<KeyboardButton
					v-if="button.type === ButtonType.button"
					:config="button"
					:keyboardBlocked="keyboardBlocked"
					@blockKeyboard="keyboardBlocked = true"
					@action="onButtonActionClick"
					@customCommand="onButtonCustomCommandClick"
					@click="onButtonLinkClick(button)"
					@auxclick.middle="onButtonLinkClick(button)"
				/>
				<KeyboardSeparator v-else-if="button.type === ButtonType.newLine" />
			</template>
		</div>
	`,
};
