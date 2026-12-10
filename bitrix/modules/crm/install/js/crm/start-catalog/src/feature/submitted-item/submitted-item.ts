import { Event, Text, Type } from 'main.core';

const FORM_INIT_EVENT = 'b24:form:init';
const FORM_SENT_EVENT = 'b24:form:send:success';

export type EntryContext = Record<string, number | string>;

type FormInstanceObject = {
	identification?: { id?: number | string } | null,
	node?: Element | null,
};

type FormEvent = CustomEvent<{ object?: FormInstanceObject | null }>;

export class SubmittedItem
{
	#stopWatch: ((whenSent: Promise<void> | null) => void) | null = null;

	track(formId: number): Promise<boolean>
	{
		this.stop();

		return new Promise((resolve: (sentSuccessfully: boolean) => void) => {
			let form: FormInstanceObject | null = null;
			let sentSuccessfully = false;
			let isWatching = true;
			let isListening = true;
			let isSettled = false;

			const settleWhenDone = (): void => {
				if (isSettled || isWatching || isListening)
				{
					return;
				}

				isSettled = true;
				resolve(sentSuccessfully);
			};

			const handleInit: EventListener = (event): void => {
				const candidate = (event as FormEvent).detail?.object;
				if (
					form !== null
					|| !Type.isObject(candidate)
					|| Text.toInteger(candidate.identification?.id) !== formId
				)
				{
					return;
				}

				const node = candidate.node;
				if (Type.isElementNode(node) && !node.isConnected)
				{
					return;
				}

				form = candidate;
			};

			const handleSuccess: EventListener = (event): void => {
				if (form !== null && (event as FormEvent).detail?.object === form)
				{
					sentSuccessfully = true;
				}
			};

			const stopListening = (): void => {
				Event.unbind(window, FORM_INIT_EVENT, handleInit);
				Event.unbind(window, FORM_SENT_EVENT, handleSuccess);
				isListening = false;
				settleWhenDone();
			};

			const stopWatch = (whenSent: Promise<void> | null): void => {
				isWatching = false;
				Event.unbind(window, FORM_INIT_EVENT, handleInit);

				if (whenSent === null)
				{
					stopListening();
				}
				else
				{
					void whenSent.finally(stopListening);
				}
			};

			this.#stopWatch = stopWatch;
			Event.bind(window, FORM_INIT_EVENT, handleInit);
			Event.bind(window, FORM_SENT_EVENT, handleSuccess);
		});
	}

	/**
	 * @param whenSent resolves once an already-started sending is over, or null when none is in progress
	 */
	stop(whenSent: Promise<void> | null = null): void
	{
		const stopWatch = this.#stopWatch;
		this.#stopWatch = null;
		stopWatch?.(whenSent);
	}
}
