import { Uri } from 'main.core';
import { SidePanel as SidePanelMain } from 'main.sidepanel';

import { CrmEntity, Module } from 'booking.const';
import type { DealData } from 'booking.model.bookings';
import type { ClientData } from 'booking.model.clients';

import { DealCreationOutcome } from './const';
import type { CreateCrmDealParams, CreateDealByHandParams, DealCreationOffer } from './types';

const SidePanel = SidePanelMain || BX.SidePanel;

export class DealHelper
{
	// Only an item that knows its resource can offer a category: everyone else
	// sends the user to the CRM deal form, where the category is picked by hand.
	supportsCategorySelection(): boolean
	{
		return false;
	}

	/**
	 * What the controls that create a deal by hand - the button of the card block and the crm badge -
	 * need before they are drawn. Without a category to choose there is nothing to forbid: the crm
	 * form decides for itself who may create a deal.
	 */
	async getCreationOffer(): Promise<DealCreationOffer>
	{
		return { canCreate: true, hasCategoryMenu: false, categories: [] };
	}

	/**
	 * Creating a deal by hand, the single path behind every control that offers it. An item without
	 * a resource of its own has no category to choose, so it goes to the crm form, as before.
	 */
	async createDealByHand({ onOutcome = () => {} }: CreateDealByHandParams = {}): Promise<void>
	{
		this.createDeal();

		onOutcome(DealCreationOutcome.Done);
	}

	createDeal(): void
	{
		throw new Error('You must implement createDeal() method.');
	}

	openDealSidePanel({ deal, onClose }: { deal: DealData, onClose: (DealData | null) => void }): void
	{
		SidePanel.Instance.open(`/crm/deal/details/${deal.value}/`, {
			events: {
				onClose: () => onClose(deal),
			},
		});
	}

	createCrmDeal({
		itemId,
		itemIdQueryParamName,
		queryParams = {},
		clients,
		onLoad,
		onClose,
	}: CreateCrmDealParams): void
	{
		const createDealUrl = new Uri('/crm/deal/details/0/');
		createDealUrl.setQueryParam(itemIdQueryParamName, itemId);

		Object.keys(queryParams).forEach((queryParamsKey: string) => {
			createDealUrl.setQueryParam(queryParamsKey, queryParams[queryParamsKey]);
		});

		clients.forEach((client: ClientData) => {
			const paramName = {
				[CrmEntity.Contact]: 'contact_id',
				[CrmEntity.Company]: 'company_id',
			}[client.type.code];

			createDealUrl.setQueryParam(paramName, client.id);
		});

		SidePanel.Instance.open(createDealUrl.toString(), {
			events: {
				onLoad: ({ slider }) => {
					slider.getWindow().BX.Event.EventEmitter.subscribe('onCrmEntityCreate', (event) => {
						const [data] = event.getData();
						onLoad({
							isDeal: data.entityTypeName === CrmEntity.Deal,
							isCanceled: data.isCanceled,
							itemIdFromQuery: parseInt(new Uri(data.sliderUrl).getQueryParam(itemIdQueryParamName), 10),
							dealData: this.mapEntityInfoToDeal(data.entityInfo),
						});
					});
				},
				onClose: () => onClose(),
			},
		});
	}

	mapEntityInfoToDeal(info: Object): DealData
	{
		return {
			moduleId: Module.Crm,
			entityTypeId: info.typeName,
			value: info.id,
			data: [],
		};
	}
}
