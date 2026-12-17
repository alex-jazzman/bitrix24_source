import { Event, Loc, Tag, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { BitrixVue } from 'ui.vue3';
import type { VueCreateAppResult } from 'ui.vue3';

import { Core } from 'booking.core';
import { EventName, Model } from 'booking.const';
import { locMixin } from 'booking.component.mixin.loc-mixin';
import { ResourceCreationWizardModel, WizardMode, type WizardModeType } from 'booking.model.resource-creation-wizard';
import { SidePanelInstance } from 'booking.lib.side-panel-instance';
import { App } from './components/app';

type ResourceId = number | null;

type OpenOptions = {
	mode?: WizardModeType,
	resourceId?: ResourceId,
	sourceResourceId?: ResourceId,
};

export class ResourceCreationWizard
{
	static #width: number = 600;

	#application: VueCreateAppResult | null = null;

	#createdResourceId: ResourceId = null;

	static makeName(resourceId: string = 'new'): string
	{
		return `booking:resource-creation-wizard:${resourceId || 'new'}`;
	}

	static #makeTitle(mode: WizardModeType, resourceId: ResourceId): string | null
	{
		if (mode === WizardMode.Copy)
		{
			return Loc.getMessage('BRCW_TITLE_COPY');
		}

		if (mode !== WizardMode.Edit)
		{
			return Loc.getMessage('BRCW_TITLE');
		}

		const resource = Core.getStore()?.getters[`${Model.Resources}/getById`]?.(resourceId);

		return Type.isStringFilled(resource?.name) ? resource.name : null;
	}

	#mountContent(container: HTMLElement): void
	{
		const application = BitrixVue.createApp(App, Core.getParams());

		application.mixin(locMixin);
		// @chef-ignore Vue3 plugin API, not browser .use()
		application.use(Core.getStore());
		application.mount(container);

		this.#application = application;
	}

	async #initCore(variables: OpenOptions): Promise<void>
	{
		try
		{
			await Core.init();
			await Core.addDynamicModule(
				ResourceCreationWizardModel
					.create()
					.setVariables(variables),
			);
		}
		catch (error)
		{
			console.error('Init Resource creation wizard error', error);
		}
	}

	#makeContainer(): HTMLElement
	{
		return Tag.render`
			<div id="booking-resource-creation-wizard-app" class="booking-resource-creation-wizard-app"></div>
		`;
	}

	open({ mode = WizardMode.Create, resourceId = null, sourceResourceId = null }: OpenOptions = {}): void
	{
		SidePanelInstance.open(ResourceCreationWizard.makeName(resourceId), {
			width: ResourceCreationWizard.#width,
			title: ResourceCreationWizard.#makeTitle(mode, resourceId),
			cacheable: false,
			events: {
				onClose: this.closeSidePanel.bind(this),
				onCloseComplete: this.#announceCreatedResource.bind(this),
			},
			contentCallback: async () => {
				await this.#initCore({ mode, resourceId, sourceResourceId });
				this.subscribe();

				const container = this.#makeContainer();
				this.#mountContent(container);

				return container;
			},
		});
	}

	async closeSidePanel(): Promise<void>
	{
		this.unsubscribe();
		this.#application.unmount();
		this.#application = null;

		await Core.removeDynamicModule(Model.ResourceCreationWizard);
	}

	subscribe(): void
	{
		Event.EventEmitter.subscribe(
			EventName.CloseWizard,
			this.close,
		);
	}

	unsubscribe(): void
	{
		Event.EventEmitter.unsubscribe(
			EventName.CloseWizard,
			this.close,
		);
	}

	close = (event: BaseEvent): void => {
		this.#createdResourceId = event?.getData?.()?.createdResourceId ?? null;

		SidePanelInstance.close();
	};

	#announceCreatedResource(): void
	{
		if (this.#createdResourceId === null)
		{
			return;
		}

		const id = this.#createdResourceId;
		this.#createdResourceId = null;

		Event.EventEmitter.emit(EventName.ResourceCreated, { id });
	}
}
