import { Dom, Event, Loc, Tag, Text as TextFormat } from 'main.core';
import { type Loader } from 'main.loader';
import { FeatureStorage } from 'sign.feature-storage';
import { EntityType, MemberRole, type MemberRoleType } from 'sign.type';
import { Api, type CountMember, type PreviewResponse, type Selection } from 'sign.v2.api';
import { HandOutRecipients } from 'sign.v2.b2e.hand-out-recipients';
import { UserPartyCounters } from 'sign.v2.b2e.user-party-counters';
import { UserPartyPopup } from 'sign.v2.b2e.user-party-popup';
import { UserPartyRefused } from 'sign.v2.b2e.user-party-refused';
import { Helpdesk } from 'sign.v2.helper';
import { Dialog, TagSelector, type TagItem } from 'ui.entity-selector';
import 'ui.icon-set.main';

import {
	type PreselectedSignerEntity,
	type UserPartyOptions,
	type UserPartyHandOutContext,
	type UserPartyRecipientSelection,
} from './type';
import { type CardItem } from './types/card-item';

import './style.css';

export type UserPartyConfig = {
	region: string,
	b2eSignersLimitCount: number,
}

export type {
	CardItem,
	PreselectedSignerEntity,
	UserPartyHandOutContext,
	UserPartyRecipientSelection,
};

type UserPartyDependencies = {
	createApi?: () => Api,
	createUserPartyCounters?: (options: Object) => UserPartyCounters,
	createTagSelector?: (options: Object) => TagSelector,
	createUserPartyRefused?: () => UserPartyRefused,
	createHandOutRecipients?: () => HandOutRecipients,
};

const Mode = Object.freeze({
	view: 'view',
	edit: 'edit',
});

const avatarLinks = {
	user: '/bitrix/js/sign/v2/b2e/user-party/images/user.svg',
	department: '/bitrix/js/sign/v2/b2e/user-party/images/department.svg',
	document: '/bitrix/js/sign/v2/b2e/user-party/images/sign-document.svg',
	signersList: '/bitrix/js/sign/v2/b2e/user-party/images/signers-list.svg',
};

const HelpdeskCodes = Object.freeze({
	SignEdmWithEmployees: '19740792',
});

export class UserParty
{
	#api: Api;

	#ui = {
		container: null,
		itemContainer: null,
		header: null,
		description: null,
		userPartyCounterContainer: null,
		showMoreSignersContainer: null,
	};

	#items: Map<String, CardItem> = new Map();
	#preselectedUserData: Array<Object> = [];
	#userCount: Number = 0;

	#viewMode = Mode.edit;

	#tagSelector: ?TagSelector = null;
	#loader: ?Loader = null;
	#userPartyCounters: UserPartyCounters = null;

	#documentUid: string = null;

	#userPartyPopup: UserPartyPopup = null;

	#counterDelayTimeout: ?number = null;
	#role: MemberRoleType = MemberRole.signer;

	#userPartyRefused: UserPartyRefused;
	#handOutRecipients: ?HandOutRecipients = null;
	#handOutContext: UserPartyHandOutContext = {};
	#recipientPreview: ?PreviewResponse = null;
	#recipientPending: boolean = false;
	#recipientError: mixed = null;
	#handOutEnabled: boolean = false;
	#disposed: boolean = false;
	#counterGeneration: number = 0;
	#refusedChangeHandler: ?Function = null;
	#handOutChangeHandler: ?Function = null;
	#handOutPreviewHandler: ?Function = null;
	#dependencies: UserPartyDependencies;

	constructor(options: UserPartyOptions, dependencies: UserPartyDependencies = {})
	{
		this.#dependencies = dependencies;
		this.#api = dependencies.createApi?.() ?? new Api();
		this.#viewMode = options.mode;
		this.#role = options.role ?? MemberRole.signer;
		this.#handOutEnabled = options.handOutEnabled === true && this.#viewMode === Mode.edit;
		this.#init(options);
	}

	#init(options: UserPartyOptions): void
	{
		if (this.#viewMode === Mode.view)
		{
			this.#ui.container = this.getLayout(options.region);

			return;
		}

		const { b2eSignersLimitCount, preselectedSigners, region } = options;
		const counterOptions = {
			userCountersLimit: b2eSignersLimitCount,
		};
		this.#userPartyCounters = this.#dependencies.createUserPartyCounters?.(counterOptions)
			?? new UserPartyCounters(counterOptions)
		;
		if (this.#handOutEnabled)
		{
			this.#updateLocalCounter(0);
		}

		this.#userPartyRefused = this.#dependencies.createUserPartyRefused?.() ?? new UserPartyRefused();
		this.#refusedChangeHandler = () => {
			this.#updateEditModeCounter();
		};
		this.#userPartyRefused.subscribe('onChange', this.#refusedChangeHandler);

		if (this.#handOutEnabled)
		{
			this.#handOutRecipients = this.#dependencies.createHandOutRecipients?.() ?? new HandOutRecipients();
			this.#handOutChangeHandler = () => this.#handleHandOutChange();
			this.#handOutPreviewHandler = (event) => this.#handleHandOutPreview(event);
			this.#handOutRecipients.subscribe('change', this.#handOutChangeHandler);
			this.#handOutRecipients.subscribe('previewChanged', this.#handOutPreviewHandler);
		}

		this.#ui.container = this.getLayout(region);

		const tabs = [];
		const entities = [
			{
				id: 'user',
				options: { intranetUsersOnly: true },
			},
			{
				id: 'structure-node',
				options: {
					selectMode: 'usersAndDepartments',
					fillRecentTab: true,
					allowFlatDepartments: true,
				},
			},
			{
				id: 'signers-list',
			},
		];

		if (FeatureStorage.isDocumentsInSignersSelectorEnabled())
		{
			entities.push({ id: 'sign-document' });
		}

		const preselectedItems = (preselectedSigners ?? []).map(
			(entity: PreselectedSignerEntity) => [entity.entityType, entity.entityId],
		);

		const tagSelectorOptions = {
			events: {
				onTagRemove: (event) => {
					const { tag } = event.getData();
					this.#removeItem(tag);
				},
				onTagAdd: (event) => {
					const { tag } = event.getData();
					this.#addItem(tag);
				},
			},
			dialogOptions: {
				width: 425,
				height: 363,
				multiple: true,
				targetNode: this.#ui.itemContainer,
				context: 'sign_b2e_user_party',
				tabs,
				entities,
				dropdownMode: false,
				hideOnDeselect: false,
				preselectedItems,
			},
		};
		this.#tagSelector = this.#dependencies.createTagSelector?.(tagSelectorOptions)
			?? new TagSelector(tagSelectorOptions)
		;
		this.#tagSelector.renderTo(this.#ui.itemContainer);

		if (preselectedItems.length > 0)
		{
			// the dialog resolves the preselected entities and the selector shows them as cards;
			// further editing of the signers stays the usual selector interaction
			this.#tagSelector.getDialog()?.load();
		}
	}

	getLayout(region: string): HTMLElement
	{
		if (this.#ui.container)
		{
			return this.#ui.container;
		}

		this.#ui.itemContainer = Tag.render`
			<div class="sign-document-b2e-user-party__item-list"></div>
		`;
		if (this.#viewMode !== Mode.edit)
		{
			Dom.addClass(this.#ui.itemContainer, '--view');

			const link = Tag.render`
				<a href="#">${Loc.getMessage('SIGN_USER_PARTY_VIEW_SHOW_MORE', {
					'#EMPLOYEE_COUNT#': '<span class="--count-placeholder">…</span>',
				})}</a>
			`;

			this.#userPartyPopup = this.#createUserPartyPopup(link);

			Event.bind(link, 'click', (event) => {
				this.#userPartyPopup.setDocumentUid(this.#documentUid).show();
				event.preventDefault();
			});

			this.#ui.showMoreSignersContainer = Tag.render`
				<div class="sign-document-b2e-user-party__item-show_more">
					${link}
				</div>
			`;
			Dom.hide(this.#ui.showMoreSignersContainer);
			Dom.append(this.#ui.showMoreSignersContainer, this.#ui.itemContainer);

			return this.#ui.itemContainer;
		}

		this.#ui.description = this.#renderDescription(region);

		const layout = Tag.render`
			<div>
				<div class="sign-b2e-settings__header-wrapper">
					<h1 class="sign-b2e-settings__header">${Loc.getMessage('SIGN_USER_PARTY_HEADER')}</h1>
					${this.userPartyCounters.getLayout()}
				</div>
				<div class="sign-b2e-settings__item">
					${this.#renderTitle()}
					${this.#ui.itemContainer}
					${this.#ui.description}
					${this.userPartyRefused.render() ?? ''}
				</div>
			</div>
		`;
		if (this.#handOutRecipients)
		{
			Dom.append(
				this.#handOutRecipients.getLayout(),
				layout.querySelector('.sign-b2e-settings__item'),
			);
		}

		return layout;
	}

	#renderTitle(): HTMLElement
	{
		return Tag.render`
			<p class="sign-b2e-settings__item_title">
				${Loc.getMessage('SIGN_USER_PARTY_ITEM_TITLE')}
			</p>
		`;
	}

	#renderDescription(region: string): HTMLElement
	{
		const descriptionMessage = region === 'ru'
			? Helpdesk.replaceLink(Loc.getMessage('SIGN_USER_PARTY_DESCRIPTION'), HelpdeskCodes.SignEdmWithEmployees)
			: Loc.getMessage('SIGN_USER_PARTY_DESCRIPTION_WITHOUT_LINK')
		;

		return Tag.render`
			<p class="sign-document-b2e-user-party__description">
				${descriptionMessage}
			</p>
		`;
	}

	#createUserPartyPopup(bindElement: HTMLElement): UserPartyPopup
	{
		const isDepartmentsVisible = this.#role === MemberRole.signer;

		return new UserPartyPopup({
			bindElement,
			isDepartmentsVisible,
			role: this.#role,
		});
	}

	async load(ids: number[]): Promise<void>
	{
		const { dialog } = this.#tagSelector;
		dialog.preselectedItems = ids.map((userId) => ['user', userId]);
		if (ids.length === 0)
		{
			this.#tagSelector.removeTags();

			return;
		}

		const promise = new Promise((resolve) => {
			dialog.subscribeOnce('onLoad', resolve);
		});
		dialog.load();
		await promise;
	}

	async setUserIds(usersData: [Object]): void
	{
		this.#clean();

		const maxShownItems = this.#getViewModeItemsCount();

		this.#userCount = usersData.length;
		this.#preselectedUserData = usersData
			.sort((a, b) => (a.entityType === 'structure-node' ? -1 : 1))
			.slice(0, maxShownItems)
		;

		const membersResponse = await this.#api.getMembersForDocument(
			this.#documentUid,
			1,
			maxShownItems,
			this.#role,
		);

		// filter out refused signers
		if (this.#role === MemberRole.signer)
		{
			const knownUsers = new Set(membersResponse.members.map((member) => member.userId));
			this.#preselectedUserData = this.#preselectedUserData.filter((item) => {
				return item.entityType === EntityType.USER
					? knownUsers.has(item.entityId)
					: true
				;
			});
		}

		// add signers from lists, departments, etc.
		if (this.#preselectedUserData.length < maxShownItems)
		{
			const preselectedIds = new Set(
				usersData
					.filter((item) => item.entityType === EntityType.USER)
					.map((item) => item.entityId),
			);
			const addMembers = membersResponse.members
				.filter((member) => !preselectedIds.has(member.userId))
				.slice(0, maxShownItems - this.#preselectedUserData.length)
			;
			this.#preselectedUserData = [...this.#preselectedUserData, ...addMembers.map((member) => {
				return { entityType: 'user', entityId: member.userId };
			})];
		}

		// workaround because prepend is used in the interface instead of append
		this.#preselectedUserData.reverse();

		await this.#loadPreselectedUsersData();
		this.#displayShowMoreBtn();
	}

	async #displayShowMoreBtn(): void
	{
		let isShowMoreBtn = false;
		let showMoreCount = 0;
		const shownUsers = this.#preselectedUserData
			.reduce((count, item) => (item.entityType === 'user' ? count + 1 : count), 0)
		;

		if (this.#role === MemberRole.signer && this.#userCount === 0 && shownUsers === 0)
		{
			this.#ui.showMoreSignersContainer.querySelector('.--count-placeholder').textContent = 0;
			Dom.hide(this.#ui.showMoreSignersContainer);

			return;
		}

		if (this.#role === MemberRole.signer)
		{
			const signersCountResponse = await this.#api.getUniqUserCountForDocument(
				this.#documentUid,
				false,
			);
			showMoreCount = signersCountResponse.count - shownUsers;
			isShowMoreBtn = showMoreCount > 0;
		}
		else if (this.#userCount > this.#getViewModeItemsCount())
		{
			isShowMoreBtn = true;
			showMoreCount = this.#userCount - this.#getViewModeItemsCount();
		}

		if (isShowMoreBtn)
		{
			this.#ui.showMoreSignersContainer.querySelector('.--count-placeholder').textContent = showMoreCount;
			Dom.show(this.#ui.showMoreSignersContainer);
		}
		else
		{
			this.#ui.showMoreSignersContainer.querySelector('.--count-placeholder').textContent = 0;
			Dom.hide(this.#ui.showMoreSignersContainer);
		}
	}

	async #loadPreselectedUsersData(): Promise<void>
	{
		this.#showLoader();

		await new Promise((resolve) => {
			const dialog = new Dialog({
				entities: [
					{ id: 'user' },
				],
				events: {
					onLoad: () => {
						dialog.getSelectedItems().forEach((item) => {
							this.#addItem(item);
						});
						resolve();
					},
				},
				preselectedItems: this.#preselectedUserData.map((entity) => {
					return [entity.entityType, entity.entityId];
				}),
			});
			dialog.load();
		});

		this.#hideLoader();
	}

	#showLoader(): void
	{
		Dom.style(this.#ui.itemContainer, 'display', 'none');
		this.#getLoader().show();
	}

	#hideLoader(): void
	{
		Dom.style(this.#ui.itemContainer, 'display', 'flex');
		this.#getLoader().hide();
	}

	#getLoader(): Loader
	{
		if (this.#loader)
		{
			return this.#loader;
		}

		this.#loader = new BX.Loader({
			target: this.#ui.container,
			mode: 'inline',
			size: 40,
		});

		return this.#loader;
	}

	#removeItem(tag: TagItem): void
	{
		const itemKey = this.#makeItemMapKeyByTag(tag);
		const item = this.#items.get(itemKey);
		if (item?.container)
		{
			Dom.remove(item.container);
		}

		this.#items.delete(itemKey);

		this.#updateEditModeCounter();
	}

	#addItem(tag: TagItem): void
	{
		const item = {
			id: tag.id,
			title: tag?.title.text,
			name: tag.customData?.get('name'),
			lastName: tag.customData?.get('lastName'),
			avatar: tag?.avatar,
			entityId: tag.id,
			entityType: tag?.entityId,
		};

		const container = this.#viewMode === Mode.view
			? this.#createItemLayout(item)
			: null
		;
		if (container)
		{
			Dom.prepend(container, this.#ui.itemContainer);
		}

		item.container = container;
		this.#items.set(this.#makeItemMapKeyByTag(tag), item);

		this.#updateEditModeCounter();
	}

	#updateEditModeCounter(): void
	{
		if (this.#viewMode === Mode.edit)
		{
			const selectedMembers = this.#getSignerSelections();
			if (!this.#handOutEnabled)
			{
				this.#updateCounterWithDelay(selectedMembers);

				return;
			}

			this.#handOutRecipients?.setExcludedHint(0);
			void this.#refreshHandOutContext();
			if (this.#handOutRecipients?.getSelection().enabled)
			{
				this.#cancelLegacyCounter();

				return;
			}

			this.#updateCounterWithDelay(selectedMembers);
		}
	}

	#getSignerSelections(): Selection[]
	{
		return this.#tagSelector.getTags().map((member) => {
			return {
				entityId: member.id,
				entityType: member.entityId,
			};
		});
	}

	#updateCounterWithDelay(selectedMembers: CountMember[]): void
	{
		clearTimeout(this.#counterDelayTimeout);
		this.#counterGeneration += 1;
		const generation = this.#counterGeneration;
		if (selectedMembers.length === 0)
		{
			this.#updateLocalCounter(0);

			return;
		}

		this.#counterDelayTimeout = setTimeout(async () => {
			const response = await this.#api.getUniqUserCountForMembers(
				selectedMembers,
				this.isRejectExcludedEnabled(),
			);
			if (this.#disposed || (this.#handOutEnabled && generation !== this.#counterGeneration))
			{
				return;
			}

			if (this.#handOutEnabled)
			{
				this.#handOutRecipients?.setExcludedHint(response.excludedCount);
				this.#userPartyCounters?.updateComposition({
					signerCount: response.count,
					handOutCount: 0,
					enabled: true,
					pending: false,
					error: null,
				});
			}
			else
			{
				this.#userPartyCounters?.update(response.count);
			}
		}, 100);
	}

	#updateLocalCounter(signerCount: number): void
	{
		if (!this.#handOutEnabled)
		{
			this.#userPartyCounters?.update(signerCount);

			return;
		}

		this.#userPartyCounters?.updateComposition({
			signerCount,
			handOutCount: 0,
			enabled: true,
			pending: false,
			error: null,
		});
	}

	#cancelLegacyCounter(): void
	{
		clearTimeout(this.#counterDelayTimeout);
		this.#counterGeneration += 1;
	}

	async #refreshHandOutContext(): Promise<void>
	{
		if (this.#disposed || !this.#handOutRecipients)
		{
			return;
		}

		await this.#handOutRecipients.setContext(
			this.#getSignerSelections(),
			this.isRejectExcludedEnabled(),
			this.#handOutContext,
		);
	}

	#handleHandOutChange(): void
	{
		if (this.#disposed || !this.#handOutRecipients)
		{
			return;
		}

		if (!this.#handOutRecipients.getSelection().enabled)
		{
			this.#updateCounterWithDelay(this.#getSignerSelections());

			return;
		}

		this.#cancelLegacyCounter();
		this.#updateCompositionCounter();
	}

	#handleHandOutPreview(event): void
	{
		if (this.#disposed)
		{
			return;
		}

		const { preview, pending, error } = event.getData();
		this.#recipientPreview = preview;
		this.#recipientPending = pending;
		this.#recipientError = error;
		this.#updateCompositionCounter();
	}

	#updateCompositionCounter(): void
	{
		if (!this.#handOutRecipients?.getSelection().enabled)
		{
			return;
		}

		this.#userPartyCounters.updateComposition({
			signerCount: this.#recipientPreview?.signerCount ?? 0,
			handOutCount: this.#recipientPreview?.handOutCount ?? 0,
			enabled: true,
			pending: this.#recipientPending,
			error: this.#recipientError,
		});
	}

	validate(): boolean
	{
		this.closeCounterGuide();
		const handOutSelection = this.#handOutRecipients?.getSelection() ?? null;
		const isHandOutActive = handOutSelection?.enabled === true;
		const isHandOutValid = !isHandOutActive || this.#handOutRecipients.validate();
		const isValid = isHandOutActive
			? isHandOutValid
				&& this.#recipientPreview !== null
				&& !this.#recipientPending
				&& this.#recipientError === null
				&& (this.#recipientPreview.signerCount > 0 || this.#recipientPreview.handOutCount > 0)
			: this.#items.size > 0 && this.#userPartyCounters.getCount() > 0
		;
		const tagSelectorContainer = this.#tagSelector.getOuterContainer();
		if (isValid)
		{
			Dom.removeClass(tagSelectorContainer, '--invalid');
		}
		else
		{
			Dom.addClass(tagSelectorContainer, '--invalid');
		}

		return isValid;
	}

	isRejectExcludedEnabled(): boolean
	{
		return this.#userPartyRefused.shouldRemoveRefused();
	}

	getEntities(): Array<CardItem>
	{
		return [...this.#items.values()];
	}

	async setHandOutContext(context: UserPartyHandOutContext): Promise<void>
	{
		if (!this.#handOutRecipients || this.#disposed)
		{
			return;
		}

		this.#handOutContext = { ...context };
		await this.#refreshHandOutContext();
	}

	getRecipientSelection(): ?UserPartyRecipientSelection
	{
		if (!this.#handOutRecipients)
		{
			return null;
		}

		return {
			...this.#handOutRecipients.getSelection(),
			deliveryMethods: this.#handOutRecipients.getDeliveryMethods(),
		};
	}

	getRecipientPreview(): ?PreviewResponse
	{
		return this.#recipientPreview;
	}

	async refreshRecipientPreview(): Promise<void>
	{
		if (!this.#handOutRecipients || this.#disposed)
		{
			return;
		}

		await this.#handOutRecipients.refreshPreview();
	}

	destroy(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		this.#cancelLegacyCounter();
		if (this.#refusedChangeHandler)
		{
			this.#userPartyRefused?.unsubscribe('onChange', this.#refusedChangeHandler);
		}

		if (this.#handOutRecipients)
		{
			this.#handOutRecipients.unsubscribe('change', this.#handOutChangeHandler);
			this.#handOutRecipients.unsubscribe('previewChanged', this.#handOutPreviewHandler);
			this.#handOutRecipients.destroy();
		}
		this.#tagSelector?.getDialog()?.destroy();
		this.closeCounterGuide();
		Dom.remove(this.#ui.container);
	}

	/**
	 * Drops a signer picked by name, so that a second pass of the step does not put him back.
	 *
	 * A signer that came from a department, a signers list or another document has no tag of his own:
	 * the selection stores the source, the server expands it, and nothing here can subtract a single
	 * user from it. Such a signer stays in the selection, and the answer tells the caller so.
	 *
	 * @return {boolean} whether the signer was picked by name and left the selection
	 */
	removeUser(userId: number): boolean
	{
		const id = Number(userId);
		if (this.#viewMode !== Mode.edit || !Number.isInteger(id) || id <= 0)
		{
			return false;
		}

		const tag = { id, entityId: EntityType.USER };
		if (!this.#items.has(this.#makeItemMapKeyByTag(tag)))
		{
			return false;
		}

		// The selector owns the tag: removing it there fires onTagRemove, and #removeItem() takes the
		// card and the counter down the usual way.
		this.#tagSelector.removeTag(tag);

		return !this.#items.has(this.#makeItemMapKeyByTag(tag));
	}

	resetUserPartyPopup(): void
	{
		this.#userPartyPopup.resetData();
	}

	setDocumentUid(uid: string): void
	{
		this.#documentUid = uid;
	}

	getPreselectedUserData(): Object[]
	{
		return this.#preselectedUserData;
	}

	#createItemLayout(item: CardItem): HTMLElement
	{
		switch (item.entityType)
		{
			case 'structure-node':
				return this.#createDepartmentItemLayout(item);
			case 'sign-document':
				return this.#createDocumentItemLayout(item);
			case 'signers-list':
				return this.#createSignersListItemLayout(item);
			default:
				return this.#createUserItemLayout(item);
		}
	}

	#createDepartmentItemLayout(item: CardItem): HTMLElement
	{
		const title = TextFormat.encode(item.title);

		return Tag.render`
			<div class="sign-document-b2e-user-party__item-list_item --department">
				<div>
					<img
						class="sign-document-b2e-user-party__item-list_item-avatar"
						title="${title}" src='${avatarLinks.department}' alt="avatar"
					/>
				</div>
				<div title="${title}" class="sign-document-b2e-user-party__item-list_item-text">
					${title}
				</div>
			</div>
		`;
	}

	#createDocumentItemLayout(item: CardItem): HTMLElement
	{
		const title = TextFormat.encode(item.title);

		return Tag.render`
			<div class="sign-document-b2e-user-party__item-list_item --document">
				<div>
					<img
						class="sign-document-b2e-user-party__item-list_item-avatar"
						title="${title}" src='${avatarLinks.document}' alt="avatar"
					/>
				</div>
				<div title="${title}" class="sign-document-b2e-user-party__item-list_item-text">
					${title}
				</div>
			</div>
		`;
	}

	#createSignersListItemLayout(item: CardItem): HTMLElement
	{
		const title = TextFormat.encode(item.title);

		return Tag.render`
			<div class="sign-document-b2e-user-party__item-list_item --signers-list">
				<div>
					<img
						class="sign-document-b2e-user-party__item-list_item-avatar"
						title="${title}" src='${avatarLinks.signersList}' alt="avatar"
					/>
				</div>
				<div title="${title}" class="sign-document-b2e-user-party__item-list_item-text">
					${title}
				</div>
			</div>
		`;
	}

	#createUserItemLayout(item: CardItem): HTMLElement
	{
		const title = TextFormat.encode(item.title);
		const itemAvatar = item.avatar || avatarLinks.user;
		const profileLink = `/company/personal/user/${item.entityId}/`;

		return Tag.render`
			<div class="sign-document-b2e-user-party__item-list_item --user">
				<a href="${TextFormat.encode(profileLink)}">
					<img
						class="sign-document-b2e-user-party__item-list_item-avatar"
						title="${title}" src='${TextFormat.encode(itemAvatar)}' alt="avatar"
					/>
				</a>
				<div title="${title}" class="sign-document-b2e-user-party__item-list_item-text">
					${title}
				</div>
			</div>
		`;
	}

	#clean(): void
	{
		this.closeCounterGuide();
		[...this.#items.values()].forEach((item) => Dom.remove(item.container));
		this.#items.clear();
		this.#userPartyCounters?.update(this.#items.size);
	}

	#getViewModeItemsCount(): number
	{
		return 7; // for fixed slider width
	}

	getUniqueUsersCount(): number
	{
		return this.#userPartyCounters?.getCount() ?? 0;
	}

	closeCounterGuide(): void
	{
		this.#userPartyCounters?.closeGuide();
	}

	#makeItemMapKeyByTag(tag: { id: number | string, entityId: string }): string
	{
		const { id, entityId } = tag;

		return `${entityId}_${id}`;
	}

	loadPreselectedSigners(preselectedSigners: PreselectedSignerEntity[]): void
	{
		if (preselectedSigners.length === 0)
		{
			return;
		}

		const dialog = this.#tagSelector.getDialog();
		if (!dialog || dialog.isLoaded() || dialog.isLoading())
		{
			return;
		}

		if (dialog.getPreselectedItems().length === 0)
		{
			dialog.setPreselectedItems(preselectedSigners.map(
				(entity: PreselectedSignerEntity) => [entity.entityType, entity.entityId],
			));
		}

		dialog.load();
	}

	/**
	 * @protected
	 */
	get userPartyCounters(): UserPartyCounters
	{
		return this.#userPartyCounters;
	}

	/**
	 * @protected
	 */
	get userPartyRefused(): UserPartyRefused
	{
		return this.#userPartyRefused;
	}

	/**
	 * @protected
	 */
	get ui(): HTMLDivElement
	{
		return this.#ui;
	}
}
