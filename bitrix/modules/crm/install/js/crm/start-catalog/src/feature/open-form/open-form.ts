import { Loc, Type } from 'main.core';

import { FormEmbedService } from '../../infrastructure/service/form-embed/form-embed';
import { type FormEmbedFailure } from '../../infrastructure/service/form-embed/types';
import { FormInstance } from '../form-instance/form-instance';
import { FormTicket } from '../form-ticket/form-ticket';
import { type EntryContext, SubmittedItem } from '../submitted-item/submitted-item';

/**
 * What the use case needs of the surface it fills. The layer itself is a matter of the interface,
 * so the application hands it over ready.
 */
export type FormSurface = {
	isOpen: () => boolean,
	open: (opener: HTMLElement | null) => void,
	renderEmbed: (html: string) => Promise<void>,
	renderError: (message: string, url: string | null) => void,
	subscribe: (eventName: string, handler: () => void) => void,
};

/** What the page refreshes after a successful form submission once the layer is closed. */
export type SurfaceRefresh = {
	execute: (entityTypeId: number, context: EntryContext) => void,
};

type Opening = {
	entityTypeId: number,
	context: EntryContext,
	watching: Promise<boolean>,
};

export class OpenForm
{
	#surface: FormSurface;
	#service: FormEmbedService;
	#submittedItem: SubmittedItem;
	#refresh: SurfaceRefresh | null;
	#generation: number = 0;
	#opening: Opening | null = null;
	#detachTicket: (() => void) | null = null;
	#formInstance: FormInstance | null = null;

	constructor(
		surface: FormSurface,
		service: FormEmbedService = new FormEmbedService(),
		submittedItem: SubmittedItem = new SubmittedItem(),
		refresh: SurfaceRefresh | null = null,
	)
	{
		this.#surface = surface;
		this.#service = service;
		this.#submittedItem = submittedItem;
		this.#refresh = refresh;

		this.#surface.subscribe('onClose', () => this.#handleClose());
	}

	async execute(
		entityTypeId: number,
		opener: HTMLElement | null = null,
		context: EntryContext = {},
	): Promise<void>
	{
		if (this.#surface.isOpen())
		{
			return;
		}

		// a closed layer may still be answered for, so every opening drops the answers of the previous ones
		this.#generation += 1;
		const generation = this.#generation;
		const opening: Opening = { entityTypeId, context, watching: Promise.resolve(false) };
		this.#opening = opening;
		this.#surface.open(opener);

		try
		{
			const embed = await this.#service.get(entityTypeId, context);
			if (!this.#isCurrent(generation))
			{
				return;
			}

			// the form takes the ticket the moment it is built, so the ticket waits for it before the snippet
			this.#attachTicket(embed.formId, embed.ticket);
			opening.watching = this.#submittedItem.track(embed.formId);
			await this.#surface.renderEmbed(embed.html);
		}
		catch (reason)
		{
			if (!this.#isCurrent(generation))
			{
				return;
			}

			const failure = reason as FormEmbedFailure;
			this.#surface.renderError(
				OpenForm.#getMessage(failure),
				failure?.url ?? OpenForm.#getRowUrl(opener),
			);
		}
	}

	#isCurrent(generation: number): boolean
	{
		return generation === this.#generation && this.#surface.isOpen();
	}

	#attachTicket(formId: number, ticket: string): void
	{
		this.#detachTicket?.();
		this.#detachTicket = formId > 0 && Type.isStringFilled(ticket)
			? FormTicket.attach(formId, ticket)
			: null
		;
		this.#formInstance?.release();
		this.#formInstance = formId > 0 ? FormInstance.attach(formId) : null;
	}

	#handleClose(): void
	{
		const opening = this.#opening;
		this.#opening = null;
		this.#generation += 1;
		this.#detachTicket?.();
		this.#detachTicket = null;
		// the form may be being sent right now: its item gets the context all the same
		const whenSent = this.#formInstance?.release() ?? null;
		this.#formInstance = null;
		this.#submittedItem.stop(whenSent);

		if (opening !== null)
		{
			void this.#refreshAfterClose(opening);
		}
	}

	async #refreshAfterClose(opening: Opening): Promise<void>
	{
		const sentSuccessfully = await opening.watching;
		if (sentSuccessfully)
		{
			this.#refresh?.execute(opening.entityTypeId, opening.context);
		}
	}

	static #getMessage(failure: FormEmbedFailure): string
	{
		return Type.isStringFilled(failure?.message)
			? failure.message
			: Loc.getMessage('CRM_START_CATALOG_FORM_EMBED_FAILED') ?? ''
		;
	}

	/**
	 * The row of the catalog stays an ordinary link to the section of the smart process, so its own
	 * address is where the employee goes when the refusal names no page of its own.
	 */
	static #getRowUrl(opener: HTMLElement | null): string | null
	{
		const url = opener?.getAttribute('href');

		return Type.isStringFilled(url) ? url : null;
	}
}
