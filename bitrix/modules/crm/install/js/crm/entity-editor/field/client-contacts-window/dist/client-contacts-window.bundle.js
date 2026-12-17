/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
(function (exports, main_core, ui_buttons, ui_dialogs_messagebox) {
	'use strict';

	class ContactsWindow {
		#total;
		#windowIds;
		#loadedIds;
		#knownBoundIds = new Set();
		#returnedBoundIds = [];
		#companyChange = null;
		constructor(total, windowIds, loadedIds) {
			this.#total = total;
			this.#windowIds = windowIds;
			this.#loadedIds = loadedIds;
		}
		static fromClientInfo(clientInfo) {
			if (!main_core.Type.isPlainObject(clientInfo)) {
				return null;
			}
			const info = clientInfo;
			const meta = info.CONTACTS_WINDOW;
			if (!main_core.Type.isPlainObject(meta) || meta.ENABLED !== true) {
				return null;
			}
			const windowIds = ContactsWindow.#normalizeIds(meta.IDS);
			const contactData = main_core.Type.isArray(info.CONTACT_DATA) ? info.CONTACT_DATA : [];
			const dataIds = new Set();
			contactData.forEach(data => {
				if (main_core.Type.isPlainObject(data)) {
					dataIds.add(main_core.Text.toInteger(data.id));
				}
			});
			return new ContactsWindow(Math.max(main_core.Text.toInteger(meta.TOTAL), 0), windowIds, windowIds.filter(id => dataIds.has(id)));
		}
		static #normalizeIds(ids) {
			if (!main_core.Type.isArray(ids)) {
				return [];
			}
			const result = new Set();
			ids.forEach(value => {
				const id = main_core.Text.toInteger(value);
				if (id > 0) {
					result.add(id);
				}
			});
			return [...result];
		}
		getTotal() {
			return this.#total;
		}
		getWindowIds() {
			return [...this.#windowIds];
		}
		getLoadedIds() {
			return [...this.#loadedIds];
		}
		hasInvisible() {
			return this.#total > this.#windowIds.length;
		}
		markAlreadyBound(id) {
			const contactId = main_core.Text.toInteger(id);
			if (contactId > 0 && !this.#windowIds.includes(contactId)) {
				this.#knownBoundIds.add(contactId);
			}
		}
		getKnownBoundIds() {
			return [...this.#knownBoundIds];
		}
		applyCompanyChange(mode, companyContactIds, alreadyBoundIds) {
			const contactIds = ContactsWindow.#normalizeIds(companyContactIds);
			const contactIdSet = new Set(contactIds);
			const boundIds = new Set(ContactsWindow.#normalizeIds(alreadyBoundIds));
			const returnedIds = [...contactIds.filter(id => boundIds.has(id)), ...[...boundIds].filter(id => !contactIdSet.has(id))].filter(id => !this.#windowIds.includes(id));
			returnedIds.forEach(id => this.#knownBoundIds.add(id));
			this.#returnedBoundIds = returnedIds;
			this.#companyChange = {
				mode: this.hasInvisible() && mode === 'all' ? 'all' : 'window',
				contactIds
			};
		}
		getReturnedBoundIds() {
			return [...this.#returnedBoundIds];
		}
		getCompanyChange() {
			if (this.#companyChange === null) {
				return null;
			}
			return {
				mode: this.#companyChange.mode,
				contactIds: [...this.#companyChange.contactIds]
			};
		}
	}

	function collectShownContacts(boxes) {
		if (!main_core.Type.isArray(boxes)) {
			return [];
		}
		const result = [];
		const seenIds = new Set();
		let index = 0;
		boxes.forEach(box => {
			const entity = box.getEntity();
			if (!entity) {
				return;
			}
			const id = entity.getId();
			if (id <= 0 || !seenIds.has(id)) {
				result.push({
					id,
					index
				});
				if (id > 0) {
					seenIds.add(id);
				}
			}
			index++;
		});
		return result;
	}
	function getAddedContacts(contactsWindow, shown) {
		const windowIds = new Set(contactsWindow.getWindowIds());
		return shown.filter(contact => !windowIds.has(contact.id));
	}
	function getRemovedIds(contactsWindow, shown) {
		const shownIds = new Set(shown.map(contact => contact.id));
		return contactsWindow.getLoadedIds().filter(id => !shownIds.has(id));
	}
	function resolveCompanyShownIds(contactsWindow, shownBefore) {
		const companyChange = contactsWindow.getCompanyChange();
		if (companyChange === null) {
			return [];
		}
		const result = [...companyChange.contactIds];
		if (companyChange.mode === 'window') {
			const knownBoundIds = new Set(contactsWindow.getKnownBoundIds());
			const resultIds = new Set(result);
			shownBefore.forEach(contact => {
				if (knownBoundIds.has(contact.id) && !resultIds.has(contact.id)) {
					result.push(contact.id);
					resultIds.add(contact.id);
				}
			});
		}
		return result;
	}
	function getCompanyChangeState(contactsWindow, shown, companyChange) {
		const shownIds = new Set(shown.filter(contact => contact.id > 0).map(contact => contact.id));
		const knownBoundIds = new Set(contactsWindow.getKnownBoundIds());
		const isWindowMode = companyChange.mode === 'window';
		const contactIds = companyChange.contactIds.filter(id => shownIds.has(id));
		const contactIdSet = new Set(contactIds);
		const removed = isWindowMode ? contactsWindow.getReturnedBoundIds().filter(id => !shownIds.has(id)) : [];
		const added = shown.filter(contact => {
			return !contactIdSet.has(contact.id) && !(isWindowMode && knownBoundIds.has(contact.id));
		});
		let hidden = 0;
		if (isWindowMode) {
			const shownKnownBound = [...shownIds].filter(id => knownBoundIds.has(id));
			const invisibleCount = contactsWindow.getTotal() - contactsWindow.getWindowIds().length;
			hidden = invisibleCount - shownKnownBound.length - removed.length;
		}
		return {
			mode: companyChange.mode,
			contactIds,
			removed,
			added,
			hidden
		};
	}
	function toAddedValues(added) {
		return added.map(contact => {
			return contact.id > 0 ? contact.id : `new:${contact.index}`;
		});
	}
	function computeCounters(contactsWindow, shown, companyChange) {
		if (companyChange !== null) {
			const {
				hidden
			} = getCompanyChangeState(contactsWindow, shown, companyChange);
			return {
				total: shown.length + hidden,
				hidden
			};
		}
		const knownBoundIds = new Set(contactsWindow.getKnownBoundIds());
		const added = getAddedContacts(contactsWindow, shown);
		const newlyBound = added.filter(contact => !knownBoundIds.has(contact.id));
		const shownKnownBound = added.filter(contact => contact.id > 0 && knownBoundIds.has(contact.id));
		return {
			total: contactsWindow.getTotal() - getRemovedIds(contactsWindow, shown).length + newlyBound.length,
			hidden: contactsWindow.getTotal() - contactsWindow.getWindowIds().length - shownKnownBound.length
		};
	}
	function buildContactChanges(contactsWindow, shown, companyChange) {
		if (companyChange !== null) {
			const state = getCompanyChangeState(contactsWindow, shown, companyChange);
			return {
				removed: state.removed,
				added: toAddedValues(state.added),
				companyChange: {
					mode: state.mode,
					contactIds: state.contactIds,
					windowIds: contactsWindow.getWindowIds()
				}
			};
		}
		return {
			removed: getRemovedIds(contactsWindow, shown),
			added: toAddedValues(getAddedContacts(contactsWindow, shown)),
			companyChange: null
		};
	}

	const EXTENSION_NAME = 'crm.entity-editor.field.client-contacts-window';
	const CONTACTS_TAB_ID = 'tab_client_contacts';
	const DETAIL_CONTAINER_SELECTOR = '[data-role="crm-item-detail-container"]';
	class WindowFooter {
		#onOpenTab;
		#container;
		#label;
		#button;
		constructor(options) {
			this.#onOpenTab = options?.onOpenTab ?? (() => {
				main_core.onCustomEvent(window, 'OpenEntityDetailTab', [CONTACTS_TAB_ID]);
				this.#focusContactsTab();
			});
			this.#label = this.#renderLabel('');
			this.#button = main_core.Tag.render`
			<button
				type="button"
				class="ui-link ui-link-secondary ui-link-dashed crm-entity-editor-client-contacts-window__more"
				data-editor-control-type="button"
			>${this.#label}</button>
		`;
			this.#container = main_core.Tag.render`
			<div class="crm-entity-editor-client-contacts-window">${this.#button}</div>
		`;
			main_core.Dom.style(this.#container, 'display', 'none');
			main_core.Event.bind(this.#button, 'click', this.#handleMoreClick);
		}
		render() {
			return this.#container;
		}
		update(counters) {
			if (counters.hidden <= 0) {
				main_core.Dom.style(this.#container, 'display', 'none');
				return;
			}
			const text = main_core.Loc.getMessage('CRM_CLIENT_CONTACTS_WINDOW_MORE', {
				'#COUNT#': this.#formatCount(counters.hidden)
			}) ?? '';
			const label = this.#renderLabel(text);
			main_core.Dom.replace(this.#label, label);
			this.#label = label;
			main_core.Dom.style(this.#container, 'display', null);
		}
		destroy() {
			main_core.Event.unbind(this.#button, 'click', this.#handleMoreClick);
			main_core.Dom.remove(this.#container);
		}
		#focusContactsTab() {
			const root = this.#container.closest(DETAIL_CONTAINER_SELECTOR) ?? this.#container.ownerDocument;
			const menuItem = root.querySelector(`.main-buttons-item[data-id="${CONTACTS_TAB_ID}"]`);
			if (menuItem === null || !main_core.Dom.hasClass(menuItem, 'main-buttons-item-active')) {
				return;
			}
			const link = menuItem.querySelector('.main-buttons-item-link');
			if (link !== null && this.#isVisibleMenuItem(menuItem) && link.getClientRects().length > 0) {
				link.focus();
				return;
			}
			const content = root.querySelector(`[data-tab-id="${CONTACTS_TAB_ID}"]`);
			if (content !== null) {
				if (!content.hasAttribute('tabindex')) {
					main_core.Dom.attr(content, 'tabindex', '-1');
				}
				content.scrollIntoView({
					block: 'nearest'
				});
				content.focus({
					preventScroll: true
				});
			}
		}
		#isVisibleMenuItem(menuItem) {
			return menuItem.offsetTop === 0 && !main_core.Dom.hasClass(menuItem, '--hidden');
		}
		#formatCount(count) {
			const locale = main_core.Extension.getSettings(EXTENSION_NAME).get('locale', null);
			if (!main_core.Type.isStringFilled(locale) || !main_core.Type.isFunction(globalThis.Intl?.NumberFormat)) {
				return String(count);
			}
			try {
				return new Intl.NumberFormat(locale).format(count);
			} catch {
				return String(count);
			}
		}
		#renderLabel(text) {
			return main_core.Tag.render`
			<span class="crm-entity-editor-client-contacts-window__more-text">${main_core.Text.encode(text)}</span>
		`;
		}
		#handleMoreClick = () => {
			this.#onOpenTab();
		};
	}

	class CompanyChangeQuestion {
		static ask() {
			return new Promise(resolve => {
				let isSettled = false;
				const settle = answer => {
					if (isSettled) {
						return;
					}
					isSettled = true;
					resolve(answer);
				};
				const popupId = `crm-client-contacts-window-company-change-${main_core.Text.getRandom().toLowerCase()}`;
				const messageBox = ui_dialogs_messagebox.MessageBox.create({
					title: main_core.Loc.getMessage('CRM_CLIENT_CONTACTS_WINDOW_COMPANY_CHANGE_TITLE'),
					message: main_core.Text.encode(main_core.Loc.getMessage('CRM_CLIENT_CONTACTS_WINDOW_COMPANY_CHANGE_TEXT') ?? ''),
					yesCaption: main_core.Loc.getMessage('CRM_CLIENT_CONTACTS_WINDOW_UNBIND_ALL'),
					noCaption: main_core.Loc.getMessage('CRM_CLIENT_CONTACTS_WINDOW_KEEP_INVISIBLE'),
					buttons: ui_dialogs_messagebox.MessageBoxButtons.YES_NO,
					useAirDesign: true,
					onYes: () => {
						settle('all');
						return true;
					},
					onNo: () => {
						settle('window');
						return true;
					},
					popupOptions: {
						id: popupId,
						ariaDescribedBy: `popup-window-content-${popupId}`,
						focusTrap: {
							initialFocus: 'container'
						},
						closeIcon: true,
						closeByEsc: true,
						events: {
							onClose: () => settle(null)
						}
					}
				});
				messageBox.show();
			});
		}
	}

	class CompanyChangeFlow {
		#window;
		#ask;
		#load;
		#attempt = 0;
		constructor(options) {
			this.#window = options.window;
			this.#ask = options.ask;
			this.#load = options.load;
		}
		getWindow() {
			return this.#window;
		}
		async start(companyId) {
			this.#attempt++;
			const attempt = this.#attempt;
			const isStale = () => attempt !== this.#attempt;
			let mode = 'window';
			if (this.#window.hasInvisible()) {
				const answer = await this.#ask();
				if (isStale()) {
					return {
						status: 'stale'
					};
				}
				if (answer === null) {
					return {
						status: 'cancelled'
					};
				}
				mode = answer;
			}
			let result = null;
			try {
				result = await this.#load(companyId);
			} catch {
				return {
					status: isStale() ? 'stale' : 'failed'
				};
			}
			if (isStale()) {
				return {
					status: 'stale'
				};
			}
			const entityInfos = main_core.Type.isArray(result?.entityInfos) ? result.entityInfos : [];
			const contactIds = entityInfos.map(info => {
				return main_core.Type.isPlainObject(info) ? main_core.Text.toInteger(info.id) : 0;
			});
			this.#window.applyCompanyChange(mode, contactIds, main_core.Type.isArray(result?.alreadyBoundIds) ? result.alreadyBoundIds : []);
			return {
				status: 'applied',
				entityInfos
			};
		}
	}

	exports.CompanyChangeFlow = CompanyChangeFlow;
	exports.CompanyChangeQuestion = CompanyChangeQuestion;
	exports.ContactsWindow = ContactsWindow;
	exports.WindowFooter = WindowFooter;
	exports.buildContactChanges = buildContactChanges;
	exports.collectShownContacts = collectShownContacts;
	exports.computeCounters = computeCounters;
	exports.resolveCompanyShownIds = resolveCompanyShownIds;

})(this.BX.Crm.ClientContactsWindow = this.BX.Crm.ClientContactsWindow || {}, BX, BX.UI, BX.UI.Dialogs);
//# sourceMappingURL=client-contacts-window.bundle.js.map
