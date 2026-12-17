import { ChatEntityLinkType } from 'im.v2.const';

import { getChatEntityLinkType } from '../helpers/get-chat-entity-link-type';
import { VibecodeApp } from './vibecode-app';

type LinkClickHandler = () => void;

// A click of a link button of the keyboard of a message: the label depends on the entity the chat is linked to,
// a chat linked to nothing in the map sends nothing.
export class MessageKeyboard
{
	#vibecodeApp: VibecodeApp = new VibecodeApp();
	#linkClickHandlers: { [type: string]: LinkClickHandler } = {
		[ChatEntityLinkType.vibecodeApp]: () => this.#vibecodeApp.onOpenFromMessage(),
	};

	onLinkClick(dialogId: string): void
	{
		const type = getChatEntityLinkType(dialogId);
		const handler: ?LinkClickHandler = type ? this.#linkClickHandlers[type] : null;
		handler?.();
	}
}
