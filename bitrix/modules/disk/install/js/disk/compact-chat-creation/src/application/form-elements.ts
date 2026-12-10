import { Runtime, Type } from 'main.core';
import { type Component } from 'ui.vue3';

/**
 * The fields of the chat forms of the messenger the dialog is built of, used as they are.
 */
export type FormElements = {
	TitleInput: Component,
	ChatMembersSelector: Component,
};

type FormElementsExports = Partial<Record<keyof FormElements, unknown>>;
type ApplicationCoreExports = { Core?: { ready?: () => Promise<unknown> } };

const FORM_ELEMENTS_EXTENSION = 'im.v2.component.content.chat-forms.elements';
const APPLICATION_CORE_EXTENSION = 'im.v2.application.core';

/**
 * Loads the form elements of the messenger and starts its application core, which they read on a page
 * without the messenger.
 *
 * @returns `null` when the messenger does not provide them
 */
export async function loadFormElements(): Promise<FormElements | null>
{
	try
	{
		const elements = await Runtime.loadExtension(FORM_ELEMENTS_EXTENSION) as FormElementsExports;
		const { Core } = await Runtime.loadExtension(APPLICATION_CORE_EXTENSION) as ApplicationCoreExports;
		const { TitleInput, ChatMembersSelector } = elements;
		if (!Type.isObject(TitleInput) || !Type.isObject(ChatMembersSelector) || !Type.isFunction(Core?.ready))
		{
			return null;
		}

		await Core.ready();

		return { TitleInput: TitleInput as Component, ChatMembersSelector: ChatMembersSelector as Component };
	}
	catch
	{
		return null;
	}
}
