import { Event, Text, Type } from 'main.core';

const FORM_INIT_EVENT = 'b24:form:init';
const FORM_SENT_EVENT = 'b24:form:send:success';
const FORM_FAILED_EVENT = 'b24:form:send:error';

/**
 * A response of the form that keeps no result ends the sending without any event, so the instance is
 * asked about it now and then.
 */
const SENDING_CHECK_INTERVAL = 1000;

/**
 * The script of the form loads on its own and may build the form after the layer is closed.
 */
const LATE_INIT_TIMEOUT = 60000;

type FormInstanceObject = {
	identification?: { id?: number | string } | null,
	node?: Element | null,
	loading?: boolean,
	destroy?: () => void,
};

type SubmitResponse = {
	pay?: boolean,
	redirect?: { url?: string | null, delay?: number } | null,
};

type FormEvent = CustomEvent<{ object?: FormInstanceObject | null, data?: SubmitResponse | null }>;

/**
 * The instance of the form the layer has built. The runtime of the form keeps every instance until it
 * is destroyed, and the layer builds a new one on every opening, so the instance is destroyed with the
 * layer - once the sending already started is over, since the item the form creates still has to get
 * its context.
 *
 * The form is shown over a page of the portal, so the page the form sends to after a successful sending
 * is not followed: it would take the employee away and break off the context of the item. The form of
 * the same id embedded anywhere else is left as it is.
 */
export class FormInstance
{
	#formId: number;
	#form: FormInstanceObject | null = null;
	#isReleased: boolean = false;
	#finishSending: (() => void) | null = null;
	#sendingCheck: number | null = null;
	#lateInitTimeout: number | null = null;

	static attach(formId: number): FormInstance
	{
		return new FormInstance(formId);
	}

	constructor(formId: number)
	{
		this.#formId = formId;

		Event.bind(window, FORM_INIT_EVENT, this.#handleInit);
		Event.bind(window, FORM_SENT_EVENT, this.#handleSent);
		Event.bind(window, FORM_FAILED_EVENT, this.#handleFailed);
	}

	/**
	 * The layer is closed. The instance is destroyed at once, or - when the form is being sent - the
	 * promise returned is resolved once the sending is over and the instance is destroyed. A form built
	 * later than the layer was closed is destroyed as soon as the runtime has drawn it.
	 */
	release(): Promise<void> | null
	{
		if (this.#isReleased)
		{
			return null;
		}

		this.#isReleased = true;

		const form = this.#form;
		if (form === null)
		{
			this.#unbindSending();
			this.#lateInitTimeout = setTimeout(() => this.#unbindInit(), LATE_INIT_TIMEOUT);

			return null;
		}

		this.#unbindInit();
		if (form.loading !== true)
		{
			this.#unbindSending();
			FormInstance.#destroy(form);

			return null;
		}

		return new Promise((resolve: () => void) => {
			this.#finishSending = (): void => {
				this.#finishSending = null;
				clearInterval(this.#sendingCheck ?? undefined);
				this.#sendingCheck = null;
				this.#unbindSending();

				// the runtime finishes the answer to the sending right after the event, so it is left to do it
				void Promise.resolve().then(() => {
					FormInstance.#destroy(form);
					resolve();
				});
			};

			this.#sendingCheck = setInterval(() => {
				if (form.loading !== true)
				{
					this.#finishSending?.();
				}
			}, SENDING_CHECK_INTERVAL);
		});
	}

	#handleInit: EventListener = (event): void => {
		const form = (event as FormEvent).detail?.object;
		if (!Type.isObject(form) || Text.toInteger(form.identification?.id) !== this.#formId)
		{
			return;
		}

		const node = form.node;
		if (this.#isReleased)
		{
			// a form built into the layer after it was closed; the form of a new opening is on the page
			if (Type.isElementNode(node) && !node.isConnected)
			{
				clearTimeout(this.#lateInitTimeout ?? undefined);
				this.#lateInitTimeout = null;
				this.#unbindInit();

				// the runtime announces the form before it draws and registers it, so it can be destroyed only after
				setTimeout(() => FormInstance.#destroy(form), 0);
			}

			return;
		}

		// a form left behind by a closed layer is not the form of this one
		if (this.#form === null && !(Type.isElementNode(node) && !node.isConnected))
		{
			this.#form = form;
		}
	};

	#handleSent: EventListener = (event): void => {
		const detail = (event as FormEvent).detail;
		if (this.#form === null || detail?.object !== this.#form)
		{
			return;
		}

		// the runtime reads the address of the transition from the response right after the event
		const response = detail?.data;
		if (Type.isObject(response) && response.pay !== true && Type.isStringFilled(response.redirect?.url))
		{
			response.redirect = { ...response.redirect, url: '' };
		}

		this.#finishSending?.();
	};

	#handleFailed: EventListener = (event): void => {
		if (this.#form !== null && (event as FormEvent).detail?.object === this.#form)
		{
			this.#finishSending?.();
		}
	};

	#unbindInit(): void
	{
		Event.unbind(window, FORM_INIT_EVENT, this.#handleInit);
	}

	#unbindSending(): void
	{
		Event.unbind(window, FORM_SENT_EVENT, this.#handleSent);
		Event.unbind(window, FORM_FAILED_EVENT, this.#handleFailed);
	}

	static #destroy(form: FormInstanceObject): void
	{
		if (!Type.isFunction(form.destroy))
		{
			return;
		}

		try
		{
			form.destroy();
		}
		catch
		{
			// the instance is gone either way: the layer it was drawn in is no longer on the page
		}
	}
}
