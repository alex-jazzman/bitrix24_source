import { Tag, Loc, Dom, Cache, Event, Text } from 'main.core';
import { Layout } from 'ui.sidepanel.layout';

import { CompanyConnectPage } from 'humanresources.hcmlink.company-connect-page';
import type { CompanyData, CompanyManagerOptions } from './types';
import { CompanyTileMenu, TILE_MENU_SELECTOR } from './component/company-tile-menu/company-tile-menu';
import { DisconnectDialog } from './component/disconnect-dialog/disconnect-dialog';
import { type DisconnectDialogRequest, DisconnectIntegration } from './feature/disconnect-integration/disconnect-integration';

import "./style.css";

const maxCounterValue = 99;

export class CompaniesManager {
	#companies: Array<CompanyData>;
	#canDisconnect: boolean;

	#root: HTMLElement | null;
	#container: HTMLElement | null;
	#connectedListContainer: HTMLElement | null = null;
	#tiles: Map<number, HTMLElement> = new Map();
	#tileMenus: Map<number, CompanyTileMenu> = new Map();

	#cache = new Cache.MemoryCache();

	// The confirmation is chosen here, not by the scenario: the list owns the interface it shows.
	// The tile menu button disappears together with its tile, so the dialog falls back to the block
	// the tile belonged to; the section root outlives every block and closes the last case.
	#disconnectIntegration: DisconnectIntegration = new DisconnectIntegration({
		showDialog: (request: DisconnectDialogRequest): void => {
			DisconnectDialog.show({
				...request,
				resolveFocusFallback: (): HTMLElement | null => (
					this.#connectedListContainer?.isConnected === true ? this.#connectedListContainer : this.#container
				),
			});
		},
	});

	constructor(options: CompanyManagerOptions)
	{
		this.#companies = options.companies ?? [];
		// The server decides who may disconnect; the tile only shows or hides the action by its answer.
		this.#canDisconnect = options.canDisconnect === true;
	}

	renderTo(root: HTMLElement): void
	{
		this.#root = root;

		this.#container = Tag.render`
			<div class="hr-hcmlink-company-manager-container">
				<div class="hr-hcmlink-company-manager-header">
					<div class="hr-hcmlink-company-manager-header__title">
						${Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_TITLE')}
					</div>
					<div class="hr-hcmlink-company-manager-header__hint">
						${Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_HINT')}
					</div>
				</div>
				${this.#getConnectCompanyList()}
				${this.#companies.length ? this.#getConnectedCompanyList() : ''}
			</div>
		`;

		if (BX.UI.Hint)
		{
			BX.UI.Hint.init(this.#container);
		}

		Dom.append(this.#container, this.#root);
	}

	#getConnectCompanyList(): HTMLElement
	{
		return this.#cache.remember('connect-company-list', () =>
			Tag.render`
				<div class="hr-hcmlink-company-manager-list-container --connect">
					<div class="hr-hcmlink-company-manager-list__title">
						${Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_INTEGRATION_TITLE')}
					</div>
					<div class="hr-hcmlink-company-manager-list">
						${this.#getConnectCompanyItem()}
					</div>
				</div>
			`
		);
	}

	#getConnectCompanyItem(): HTMLElement
	{
		return this.#cache.remember('connect-company-item', () => {
			const element = Tag.render`
				<div class="hr-hcmlink-company-manager-list__item --connect">
					<div class="hr-hcmlink-company-manager-list__item-content">
						<div class="hr-hcmlink-company-manager-list__item-title">
							${Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_CONNECT')}
						</div>
					</div>
				</div>
			`;

			Event.bind(element, 'click', () => this.#connectCompany());

			return element;
		});
	}

	#getConnectedCompanyList(): HTMLElement
	{
		const elements = this.#companies.map(
			(item: CompanyData) => this.#makeConnectedCompanyItem(item)
		);

		this.#connectedListContainer = Tag.render`
			<div class="hr-hcmlink-company-manager-list-container" data-testid="hcmlink-companies-connected-list">
				<div class="hr-hcmlink-company-manager-list__title">
					${Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_MY_COMPANIES')}
				</div>
				<div class="hr-hcmlink-company-manager-list">
					${elements}
				</div>
			</div>
		`;

		return this.#connectedListContainer;
	}

	#makeConnectedCompanyItem(company: CompanyData): HTMLElement
	{
		const item = Tag.render`
			<div class="hr-hcmlink-company-manager-list__item" data-testid="hcmlink-company-tile">
				<div class="hr-hcmlink-company-manager-list__item-content">
					<div class="hr-hcmlink-company-manager-list__item-title">
						<div class="hr-hcmlink-company-manager-list__item-title-text"
							title="${Text.encode(company.title)}"
						>
							${Text.encode(company.title)}
						</div>
					</div>
				</div>
			</div>
		`;

		if (this.#canDisconnect)
		{
			Dom.prepend(this.#makeTileMenu(company), item);
			Dom.addClass(item, '--with-tile-menu');
		}

		if (company.notMappedCount > 0)
		{
			let value = company.notMappedCount;
			if (company.notMappedCount > maxCounterValue)
			{
				value = maxCounterValue + '+';
			}

			Dom.prepend(this.#makeCounter(value), item);
		}

		this.#tiles.set(company.id, item);

		Event.bind(item, 'click', (event: MouseEvent) => {
			if (event.target.closest(TILE_MENU_SELECTOR))
			{
				return;
			}

			this.#openCompany(company.id);
		});

		return item;
	}

	#makeTileMenu(company: CompanyData): HTMLElement
	{
		const menu = new CompanyTileMenu({
			companyId: company.id,
			companyTitle: company.title,
			onSelect: this.#onDisconnectSelected,
		});

		this.#tileMenus.set(company.id, menu);

		return menu.render();
	}

	// Passed by reference to every tile menu, so it has to be an arrow field.
	#onDisconnectSelected = (companyId: number, companyTitle: string, triggerElement: HTMLElement): void => {
		this.#disconnectIntegration.execute({
			companyId,
			companyTitle,
			triggerElement,
			onDisconnected: this.#removeCompany,
		});
	};

	// The only place the list is mutated: the slider is not reloaded. Calling it twice for the same
	// company does nothing, so a retry after a failure is safe.
	#removeCompany = (companyId: number): void => {
		const tile = this.#tiles.get(companyId);
		if (!tile)
		{
			return;
		}

		// The menu popup lives in the popup manager, not in the tile: removing the tile alone would
		// leave it there, holding this manager through its handlers.
		this.#tileMenus.get(companyId)?.destroy();
		this.#tileMenus.delete(companyId);

		Dom.remove(tile);
		this.#tiles.delete(companyId);
		this.#companies = this.#companies.filter((item: CompanyData) => item.id !== companyId);

		if (this.#companies.length === 0)
		{
			// The block is not rendered at all for an empty list - leaving a titled block with nothing
			// under it would be a state the section never shows otherwise.
			Dom.remove(this.#connectedListContainer);
			this.#connectedListContainer = null;
		}
	};

	#makeCounter(value: string): HTMLElement
	{
		return Tag.render`
			<div class="hr-hcmlink-company-manager-list__item-counter ui-counter ui-counter-danger"
				data-hint="${Loc.getMessage('HUMANRESOURCES_HCMLINK_COMPANY_LIST_NOT_SYNCED_HINT')}"
				data-hint-no-icon
			>
    			<div class="ui-counter-inner">${value}</div>
			</div>
		`;
	}

	#reload(): void
	{
		top.BX.SidePanel.Instance.getSliderByWindow(window)?.reload();
	}

	#connectCompany(): void
	{
		BX.SidePanel.Instance.open('humanresources:hcmlink-connect-slider', {
			contentCallback: () => {
				return Layout.createContent({
					extensions: ['humanresources.hcmlink.company-connect-page'],
					design: {
						section: false,
						margin: true,
					},
					content() {
						return new CompanyConnectPage().getLayout();
					},
					buttons() {
						return [];
					},
				});
			},
			animationDuration: 200,
			width: 920,
			cacheable: false,
			events: {
				onClose: (): void => this.#reload(),
			},
		});
	}

	#openCompany(companyId: number): void
	{
		BX.SidePanel.Instance.open(`/bitrix/components/bitrix/humanresources.hcmlink.mapped.users/slider.php?entity_id=${companyId}`, {
			cacheable: false,
			width: 900,
			animationDuration: 200,
			events: {
				onClose: (): void => this.#reload(),
			},
		});
	}
}