import { Event, Text, Type } from 'main.core';

/**
 * The runtime of the form announces every form it has built to the whole page and hands the form
 * itself over with it: the only moment the form is reachable before the employee sends it.
 */
const FORM_INIT_EVENT = 'b24:form:init';

/**
 * The property travels with the sent form to the module, which keeps the receipt of the sending
 * under the key of the ticket.
 */
const TICKET_PROPERTY = 'crmStartCatalogTicket';

type FormInstance = {
	identification?: { id?: number | string } | null,
	setProperty?: (key: string, value: string) => void,
};

type FormInitEvent = CustomEvent<{ object?: FormInstance | null }>;

/**
 * The ticket the module gave out for this opening of the layer. The form sends it along with its own
 * fields, so the module learns which sending is the one the layer has shown.
 */
export class FormTicket
{
	static attach(formId: number, ticket: string): () => void
	{
		const listener: EventListener = (event): void => {
			const form = (event as FormInitEvent).detail?.object;
			if (
				!Type.isObject(form)
				|| !Type.isFunction(form.setProperty)
				|| Text.toInteger(form.identification?.id) !== formId
			)
			{
				return;
			}

			form.setProperty(TICKET_PROPERTY, ticket);
		};

		Event.bind(window, FORM_INIT_EVENT, listener);

		return (): void => {
			Event.unbind(window, FORM_INIT_EVENT, listener);
		};
	}
}
