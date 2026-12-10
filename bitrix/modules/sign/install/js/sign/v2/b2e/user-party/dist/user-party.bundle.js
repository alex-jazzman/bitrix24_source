/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core, sign_featureStorage, sign_type, sign_v2_api, sign_v2_b2e_handOutRecipients, sign_v2_b2e_userPartyCounters, sign_v2_b2e_userPartyPopup, sign_v2_b2e_userPartyRefused, sign_v2_helper, ui_entitySelector) {
	'use strict';

	const Mode = Object.freeze({
		view: 'view',
		edit: 'edit'
	});
	const avatarLinks = {
		user: '/bitrix/js/sign/v2/b2e/user-party/images/user.svg',
		department: '/bitrix/js/sign/v2/b2e/user-party/images/department.svg',
		document: '/bitrix/js/sign/v2/b2e/user-party/images/sign-document.svg',
		signersList: '/bitrix/js/sign/v2/b2e/user-party/images/signers-list.svg'
	};
	const HelpdeskCodes = Object.freeze({
		SignEdmWithEmployees: '19740792'
	});
	class UserParty {
		#api;
		#ui = {
			container: null,
			itemContainer: null,
			header: null,
			description: null,
			userPartyCounterContainer: null,
			showMoreSignersContainer: null
		};
		#items = new Map();
		#preselectedUserData = [];
		#userCount = 0;
		#viewMode = Mode.edit;
		#tagSelector = null;
		#loader = null;
		#userPartyCounters = null;
		#documentUid = null;
		#userPartyPopup = null;
		#counterDelayTimeout = null;
		#role = sign_type.MemberRole.signer;
		#userPartyRefused;
		#handOutRecipients = null;
		#handOutContext = {};
		#recipientPreview = null;
		#recipientPending = false;
		#recipientError = null;
		#handOutEnabled = false;
		#disposed = false;
		#counterGeneration = 0;
		#refusedChangeHandler = null;
		#handOutChangeHandler = null;
		#handOutPreviewHandler = null;
		#dependencies;
		constructor(options, dependencies = {}) {
			this.#dependencies = dependencies;
			this.#api = dependencies.createApi?.() ?? new sign_v2_api.Api();
			this.#viewMode = options.mode;
			this.#role = options.role ?? sign_type.MemberRole.signer;
			this.#handOutEnabled = options.handOutEnabled === true && this.#viewMode === Mode.edit;
			this.#init(options);
		}
		#init(options) {
			if (this.#viewMode === Mode.view) {
				this.#ui.container = this.getLayout(options.region);
				return;
			}
			const {
				b2eSignersLimitCount,
				preselectedSigners,
				region
			} = options;
			const counterOptions = {
				userCountersLimit: b2eSignersLimitCount
			};
			this.#userPartyCounters = this.#dependencies.createUserPartyCounters?.(counterOptions) ?? new sign_v2_b2e_userPartyCounters.UserPartyCounters(counterOptions);
			if (this.#handOutEnabled) {
				this.#updateLocalCounter(0);
			}
			this.#userPartyRefused = this.#dependencies.createUserPartyRefused?.() ?? new sign_v2_b2e_userPartyRefused.UserPartyRefused();
			this.#refusedChangeHandler = () => {
				this.#updateEditModeCounter();
			};
			this.#userPartyRefused.subscribe('onChange', this.#refusedChangeHandler);
			if (this.#handOutEnabled) {
				this.#handOutRecipients = this.#dependencies.createHandOutRecipients?.() ?? new sign_v2_b2e_handOutRecipients.HandOutRecipients();
				this.#handOutChangeHandler = () => this.#handleHandOutChange();
				this.#handOutPreviewHandler = event => this.#handleHandOutPreview(event);
				this.#handOutRecipients.subscribe('change', this.#handOutChangeHandler);
				this.#handOutRecipients.subscribe('previewChanged', this.#handOutPreviewHandler);
			}
			this.#ui.container = this.getLayout(region);
			const tabs = [];
			const entities = [{
				id: 'user',
				options: {
					intranetUsersOnly: true
				}
			}, {
				id: 'structure-node',
				options: {
					selectMode: 'usersAndDepartments',
					fillRecentTab: true,
					allowFlatDepartments: true
				}
			}, {
				id: 'signers-list'
			}];
			if (sign_featureStorage.FeatureStorage.isDocumentsInSignersSelectorEnabled()) {
				entities.push({
					id: 'sign-document'
				});
			}
			const preselectedItems = (preselectedSigners ?? []).map(entity => [entity.entityType, entity.entityId]);
			const tagSelectorOptions = {
				events: {
					onTagRemove: event => {
						const {
							tag
						} = event.getData();
						this.#removeItem(tag);
					},
					onTagAdd: event => {
						const {
							tag
						} = event.getData();
						this.#addItem(tag);
					}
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
					preselectedItems
				}
			};
			this.#tagSelector = this.#dependencies.createTagSelector?.(tagSelectorOptions) ?? new ui_entitySelector.TagSelector(tagSelectorOptions);
			this.#tagSelector.renderTo(this.#ui.itemContainer);
			if (preselectedItems.length > 0) {
				// the dialog resolves the preselected entities and the selector shows them as cards;
				// further editing of the signers stays the usual selector interaction
				this.#tagSelector.getDialog()?.load();
			}
		}
		getLayout(region) {
			if (this.#ui.container) {
				return this.#ui.container;
			}
			this.#ui.itemContainer = main_core.Tag.render`
			<div class="sign-document-b2e-user-party__item-list"></div>
		`;
			if (this.#viewMode !== Mode.edit) {
				main_core.Dom.addClass(this.#ui.itemContainer, '--view');
				const link = main_core.Tag.render`
				<a href="#">${main_core.Loc.getMessage('SIGN_USER_PARTY_VIEW_SHOW_MORE', {
				'#EMPLOYEE_COUNT#': '<span class="--count-placeholder">…</span>'
			})}</a>
			`;
				this.#userPartyPopup = this.#createUserPartyPopup(link);
				main_core.Event.bind(link, 'click', event => {
					this.#userPartyPopup.setDocumentUid(this.#documentUid).show();
					event.preventDefault();
				});
				this.#ui.showMoreSignersContainer = main_core.Tag.render`
				<div class="sign-document-b2e-user-party__item-show_more">
					${link}
				</div>
			`;
				main_core.Dom.hide(this.#ui.showMoreSignersContainer);
				main_core.Dom.append(this.#ui.showMoreSignersContainer, this.#ui.itemContainer);
				return this.#ui.itemContainer;
			}
			this.#ui.description = this.#renderDescription(region);
			const layout = main_core.Tag.render`
			<div>
				<div class="sign-b2e-settings__header-wrapper">
					<h1 class="sign-b2e-settings__header">${main_core.Loc.getMessage('SIGN_USER_PARTY_HEADER')}</h1>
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
			if (this.#handOutRecipients) {
				main_core.Dom.append(this.#handOutRecipients.getLayout(), layout.querySelector('.sign-b2e-settings__item'));
			}
			return layout;
		}
		#renderTitle() {
			return main_core.Tag.render`
			<p class="sign-b2e-settings__item_title">
				${main_core.Loc.getMessage('SIGN_USER_PARTY_ITEM_TITLE')}
			</p>
		`;
		}
		#renderDescription(region) {
			const descriptionMessage = region === 'ru' ? sign_v2_helper.Helpdesk.replaceLink(main_core.Loc.getMessage('SIGN_USER_PARTY_DESCRIPTION'), HelpdeskCodes.SignEdmWithEmployees) : main_core.Loc.getMessage('SIGN_USER_PARTY_DESCRIPTION_WITHOUT_LINK');
			return main_core.Tag.render`
			<p class="sign-document-b2e-user-party__description">
				${descriptionMessage}
			</p>
		`;
		}
		#createUserPartyPopup(bindElement) {
			const isDepartmentsVisible = this.#role === sign_type.MemberRole.signer;
			return new sign_v2_b2e_userPartyPopup.UserPartyPopup({
				bindElement,
				isDepartmentsVisible,
				role: this.#role
			});
		}
		async load(ids) {
			const {
				dialog
			} = this.#tagSelector;
			dialog.preselectedItems = ids.map(userId => ['user', userId]);
			if (ids.length === 0) {
				this.#tagSelector.removeTags();
				return;
			}
			const promise = new Promise(resolve => {
				dialog.subscribeOnce('onLoad', resolve);
			});
			dialog.load();
			await promise;
		}
		async setUserIds(usersData) {
			this.#clean();
			const maxShownItems = this.#getViewModeItemsCount();
			this.#userCount = usersData.length;
			this.#preselectedUserData = usersData.sort((a, b) => a.entityType === 'structure-node' ? -1 : 1).slice(0, maxShownItems);
			const membersResponse = await this.#api.getMembersForDocument(this.#documentUid, 1, maxShownItems, this.#role);

			// filter out refused signers
			if (this.#role === sign_type.MemberRole.signer) {
				const knownUsers = new Set(membersResponse.members.map(member => member.userId));
				this.#preselectedUserData = this.#preselectedUserData.filter(item => {
					return item.entityType === sign_type.EntityType.USER ? knownUsers.has(item.entityId) : true;
				});
			}

			// add signers from lists, departments, etc.
			if (this.#preselectedUserData.length < maxShownItems) {
				const preselectedIds = new Set(usersData.filter(item => item.entityType === sign_type.EntityType.USER).map(item => item.entityId));
				const addMembers = membersResponse.members.filter(member => !preselectedIds.has(member.userId)).slice(0, maxShownItems - this.#preselectedUserData.length);
				this.#preselectedUserData = [...this.#preselectedUserData, ...addMembers.map(member => {
					return {
						entityType: 'user',
						entityId: member.userId
					};
				})];
			}

			// workaround because prepend is used in the interface instead of append
			this.#preselectedUserData.reverse();
			await this.#loadPreselectedUsersData();
			this.#displayShowMoreBtn();
		}
		async #displayShowMoreBtn() {
			let isShowMoreBtn = false;
			let showMoreCount = 0;
			const shownUsers = this.#preselectedUserData.reduce((count, item) => item.entityType === 'user' ? count + 1 : count, 0);
			if (this.#role === sign_type.MemberRole.signer && this.#userCount === 0 && shownUsers === 0) {
				this.#ui.showMoreSignersContainer.querySelector('.--count-placeholder').textContent = 0;
				main_core.Dom.hide(this.#ui.showMoreSignersContainer);
				return;
			}
			if (this.#role === sign_type.MemberRole.signer) {
				const signersCountResponse = await this.#api.getUniqUserCountForDocument(this.#documentUid, false);
				showMoreCount = signersCountResponse.count - shownUsers;
				isShowMoreBtn = showMoreCount > 0;
			} else if (this.#userCount > this.#getViewModeItemsCount()) {
				isShowMoreBtn = true;
				showMoreCount = this.#userCount - this.#getViewModeItemsCount();
			}
			if (isShowMoreBtn) {
				this.#ui.showMoreSignersContainer.querySelector('.--count-placeholder').textContent = showMoreCount;
				main_core.Dom.show(this.#ui.showMoreSignersContainer);
			} else {
				this.#ui.showMoreSignersContainer.querySelector('.--count-placeholder').textContent = 0;
				main_core.Dom.hide(this.#ui.showMoreSignersContainer);
			}
		}
		async #loadPreselectedUsersData() {
			this.#showLoader();
			await new Promise(resolve => {
				const dialog = new ui_entitySelector.Dialog({
					entities: [{
						id: 'user'
					}],
					events: {
						onLoad: () => {
							dialog.getSelectedItems().forEach(item => {
								this.#addItem(item);
							});
							resolve();
						}
					},
					preselectedItems: this.#preselectedUserData.map(entity => {
						return [entity.entityType, entity.entityId];
					})
				});
				dialog.load();
			});
			this.#hideLoader();
		}
		#showLoader() {
			main_core.Dom.style(this.#ui.itemContainer, 'display', 'none');
			this.#getLoader().show();
		}
		#hideLoader() {
			main_core.Dom.style(this.#ui.itemContainer, 'display', 'flex');
			this.#getLoader().hide();
		}
		#getLoader() {
			if (this.#loader) {
				return this.#loader;
			}
			this.#loader = new BX.Loader({
				target: this.#ui.container,
				mode: 'inline',
				size: 40
			});
			return this.#loader;
		}
		#removeItem(tag) {
			const itemKey = this.#makeItemMapKeyByTag(tag);
			const item = this.#items.get(itemKey);
			if (item?.container) {
				main_core.Dom.remove(item.container);
			}
			this.#items.delete(itemKey);
			this.#updateEditModeCounter();
		}
		#addItem(tag) {
			const item = {
				id: tag.id,
				title: tag?.title.text,
				name: tag.customData?.get('name'),
				lastName: tag.customData?.get('lastName'),
				avatar: tag?.avatar,
				entityId: tag.id,
				entityType: tag?.entityId
			};
			const container = this.#viewMode === Mode.view ? this.#createItemLayout(item) : null;
			if (container) {
				main_core.Dom.prepend(container, this.#ui.itemContainer);
			}
			item.container = container;
			this.#items.set(this.#makeItemMapKeyByTag(tag), item);
			this.#updateEditModeCounter();
		}
		#updateEditModeCounter() {
			if (this.#viewMode === Mode.edit) {
				const selectedMembers = this.#getSignerSelections();
				if (!this.#handOutEnabled) {
					this.#updateCounterWithDelay(selectedMembers);
					return;
				}
				this.#handOutRecipients?.setExcludedHint(0);
				void this.#refreshHandOutContext();
				if (this.#handOutRecipients?.getSelection().enabled) {
					this.#cancelLegacyCounter();
					return;
				}
				this.#updateCounterWithDelay(selectedMembers);
			}
		}
		#getSignerSelections() {
			return this.#tagSelector.getTags().map(member => {
				return {
					entityId: member.id,
					entityType: member.entityId
				};
			});
		}
		#updateCounterWithDelay(selectedMembers) {
			clearTimeout(this.#counterDelayTimeout);
			this.#counterGeneration += 1;
			const generation = this.#counterGeneration;
			if (selectedMembers.length === 0) {
				this.#updateLocalCounter(0);
				return;
			}
			this.#counterDelayTimeout = setTimeout(async () => {
				const response = await this.#api.getUniqUserCountForMembers(selectedMembers, this.isRejectExcludedEnabled());
				if (this.#disposed || this.#handOutEnabled && generation !== this.#counterGeneration) {
					return;
				}
				if (this.#handOutEnabled) {
					this.#handOutRecipients?.setExcludedHint(response.excludedCount);
					this.#userPartyCounters?.updateComposition({
						signerCount: response.count,
						handOutCount: 0,
						enabled: true,
						pending: false,
						error: null
					});
				} else {
					this.#userPartyCounters?.update(response.count);
				}
			}, 100);
		}
		#updateLocalCounter(signerCount) {
			if (!this.#handOutEnabled) {
				this.#userPartyCounters?.update(signerCount);
				return;
			}
			this.#userPartyCounters?.updateComposition({
				signerCount,
				handOutCount: 0,
				enabled: true,
				pending: false,
				error: null
			});
		}
		#cancelLegacyCounter() {
			clearTimeout(this.#counterDelayTimeout);
			this.#counterGeneration += 1;
		}
		async #refreshHandOutContext() {
			if (this.#disposed || !this.#handOutRecipients) {
				return;
			}
			await this.#handOutRecipients.setContext(this.#getSignerSelections(), this.isRejectExcludedEnabled(), this.#handOutContext);
		}
		#handleHandOutChange() {
			if (this.#disposed || !this.#handOutRecipients) {
				return;
			}
			if (!this.#handOutRecipients.getSelection().enabled) {
				this.#updateCounterWithDelay(this.#getSignerSelections());
				return;
			}
			this.#cancelLegacyCounter();
			this.#updateCompositionCounter();
		}
		#handleHandOutPreview(event) {
			if (this.#disposed) {
				return;
			}
			const {
				preview,
				pending,
				error
			} = event.getData();
			this.#recipientPreview = preview;
			this.#recipientPending = pending;
			this.#recipientError = error;
			this.#updateCompositionCounter();
		}
		#updateCompositionCounter() {
			if (!this.#handOutRecipients?.getSelection().enabled) {
				return;
			}
			this.#userPartyCounters.updateComposition({
				signerCount: this.#recipientPreview?.signerCount ?? 0,
				handOutCount: this.#recipientPreview?.handOutCount ?? 0,
				enabled: true,
				pending: this.#recipientPending,
				error: this.#recipientError
			});
		}
		validate() {
			this.closeCounterGuide();
			const handOutSelection = this.#handOutRecipients?.getSelection() ?? null;
			const isHandOutActive = handOutSelection?.enabled === true;
			const isHandOutValid = !isHandOutActive || this.#handOutRecipients.validate();
			const isValid = isHandOutActive ? isHandOutValid && this.#recipientPreview !== null && !this.#recipientPending && this.#recipientError === null && (this.#recipientPreview.signerCount > 0 || this.#recipientPreview.handOutCount > 0) : this.#items.size > 0 && this.#userPartyCounters.getCount() > 0;
			const tagSelectorContainer = this.#tagSelector.getOuterContainer();
			if (isValid) {
				main_core.Dom.removeClass(tagSelectorContainer, '--invalid');
			} else {
				main_core.Dom.addClass(tagSelectorContainer, '--invalid');
			}
			return isValid;
		}
		isRejectExcludedEnabled() {
			return this.#userPartyRefused.shouldRemoveRefused();
		}
		getEntities() {
			return [...this.#items.values()];
		}
		async setHandOutContext(context) {
			if (!this.#handOutRecipients || this.#disposed) {
				return;
			}
			this.#handOutContext = {
				...context
			};
			await this.#refreshHandOutContext();
		}
		getRecipientSelection() {
			if (!this.#handOutRecipients) {
				return null;
			}
			return {
				...this.#handOutRecipients.getSelection(),
				deliveryMethods: this.#handOutRecipients.getDeliveryMethods()
			};
		}
		getRecipientPreview() {
			return this.#recipientPreview;
		}
		async refreshRecipientPreview() {
			if (!this.#handOutRecipients || this.#disposed) {
				return;
			}
			await this.#handOutRecipients.refreshPreview();
		}
		destroy() {
			if (this.#disposed) {
				return;
			}
			this.#disposed = true;
			this.#cancelLegacyCounter();
			if (this.#refusedChangeHandler) {
				this.#userPartyRefused?.unsubscribe('onChange', this.#refusedChangeHandler);
			}
			if (this.#handOutRecipients) {
				this.#handOutRecipients.unsubscribe('change', this.#handOutChangeHandler);
				this.#handOutRecipients.unsubscribe('previewChanged', this.#handOutPreviewHandler);
				this.#handOutRecipients.destroy();
			}
			this.#tagSelector?.getDialog()?.destroy();
			this.closeCounterGuide();
			main_core.Dom.remove(this.#ui.container);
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
		removeUser(userId) {
			const id = Number(userId);
			if (this.#viewMode !== Mode.edit || !Number.isInteger(id) || id <= 0) {
				return false;
			}
			const tag = {
				id,
				entityId: sign_type.EntityType.USER
			};
			if (!this.#items.has(this.#makeItemMapKeyByTag(tag))) {
				return false;
			}

			// The selector owns the tag: removing it there fires onTagRemove, and #removeItem() takes the
			// card and the counter down the usual way.
			this.#tagSelector.removeTag(tag);
			return !this.#items.has(this.#makeItemMapKeyByTag(tag));
		}
		resetUserPartyPopup() {
			this.#userPartyPopup.resetData();
		}
		setDocumentUid(uid) {
			this.#documentUid = uid;
		}
		getPreselectedUserData() {
			return this.#preselectedUserData;
		}
		#createItemLayout(item) {
			switch (item.entityType) {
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
		#createDepartmentItemLayout(item) {
			const title = main_core.Text.encode(item.title);
			return main_core.Tag.render`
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
		#createDocumentItemLayout(item) {
			const title = main_core.Text.encode(item.title);
			return main_core.Tag.render`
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
		#createSignersListItemLayout(item) {
			const title = main_core.Text.encode(item.title);
			return main_core.Tag.render`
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
		#createUserItemLayout(item) {
			const title = main_core.Text.encode(item.title);
			const itemAvatar = item.avatar || avatarLinks.user;
			const profileLink = `/company/personal/user/${item.entityId}/`;
			return main_core.Tag.render`
			<div class="sign-document-b2e-user-party__item-list_item --user">
				<a href="${main_core.Text.encode(profileLink)}">
					<img
						class="sign-document-b2e-user-party__item-list_item-avatar"
						title="${title}" src='${main_core.Text.encode(itemAvatar)}' alt="avatar"
					/>
				</a>
				<div title="${title}" class="sign-document-b2e-user-party__item-list_item-text">
					${title}
				</div>
			</div>
		`;
		}
		#clean() {
			this.closeCounterGuide();
			[...this.#items.values()].forEach(item => main_core.Dom.remove(item.container));
			this.#items.clear();
			this.#userPartyCounters?.update(this.#items.size);
		}
		#getViewModeItemsCount() {
			return 7; // for fixed slider width
		}
		getUniqueUsersCount() {
			return this.#userPartyCounters?.getCount() ?? 0;
		}
		closeCounterGuide() {
			this.#userPartyCounters?.closeGuide();
		}
		#makeItemMapKeyByTag(tag) {
			const {
				id,
				entityId
			} = tag;
			return `${entityId}_${id}`;
		}
		loadPreselectedSigners(preselectedSigners) {
			if (preselectedSigners.length === 0) {
				return;
			}
			const dialog = this.#tagSelector.getDialog();
			if (!dialog || dialog.isLoaded() || dialog.isLoading()) {
				return;
			}
			if (dialog.getPreselectedItems().length === 0) {
				dialog.setPreselectedItems(preselectedSigners.map(entity => [entity.entityType, entity.entityId]));
			}
			dialog.load();
		}

		/**
		 * @protected
		 */
		get userPartyCounters() {
			return this.#userPartyCounters;
		}

		/**
		 * @protected
		 */
		get userPartyRefused() {
			return this.#userPartyRefused;
		}

		/**
		 * @protected
		 */
		get ui() {
			return this.#ui;
		}
	}

	exports.UserParty = UserParty;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX, BX.Sign, BX.Sign, BX.Sign.V2, BX.Sign.V2.B2e, BX.Sign.V2.B2e, BX.Sign.V2.B2e, BX.Sign.V2.B2e, BX.Sign.V2, BX.UI.EntitySelector);
//# sourceMappingURL=user-party.bundle.js.map
