/* eslint-disable */
this.BX = this.BX || {};
this.BX.Mail = this.BX.Mail || {};
(function (exports, main_core, main_core_events) {
	'use strict';

	const SLIDER_MESSAGE_EVENT = 'SidePanel.Slider:onMessage';
	// Sent by mail.connecting.config-form once a changed image of a mailbox is stored.
	const MAILBOX_AVATAR_CHANGED_MESSAGE = 'mail-mailbox-avatar-changed';
	const CURRENT_AVATAR_TEST_ID = 'mail-mailbox-selector-current-avatar';

	// A selector drawn again into the same root takes the place of the previous one, so only one of them listens.
	const avatarChangeUnsubscribers = new WeakMap();

	/**
	 * The image goes into a src attribute, so any other address a slider message names is dropped.
	 * Returns null for an address that is not taken, an empty string for a mailbox left without an image.
	 */
	function toAvatarUrl(value) {
		if (value === null || value === '') {
			return '';
		}
		if (!main_core.Type.isStringFilled(value)) {
			return null;
		}
		try {
			return new URL(value, window.location.href).origin === window.location.origin ? value : null;
		} catch {
			return null;
		}
	}
	class MailboxSelector {
		constructor(config = {
			root: null,
			popupMenuId: 'mail-msg-list-mailbox-menu',
			selectorConfig: null
		}) {
			this.mailboxPopupMenuId = config.popupMenuId || 'mail-msg-list-mailbox-menu';
			this.isAllMailMode = config.selectorConfig && config.selectorConfig.isAllMailMode === true;
			this.virtualFolderKey = config.selectorConfig && config.selectorConfig.virtualFolderKey || 'all_messages';
			this.hideClassName = 'main-ui-hide';
			this.mailboxMenuToggle = null;
			this.unreadMarker = null;
			this.#renderTitleButton(config.root, config.selectorConfig);
			this.initMailboxes(config.selectorConfig);
			this.bindToggle();
			this.subscribeToOpenMessage();
			this.#subscribeToAvatarChange(config.root);
		}
		#renderTitleButton(root, selectorConfig) {
			if (!root || !selectorConfig) {
				return;
			}
			const titleText = this.isAllMailMode ? main_core.Loc.getMessage('MAIL_CLIENT_ALL_MAIL') : selectorConfig.titleText || '';
			const hoverText = this.isAllMailMode ? main_core.Loc.getMessage('MAIL_CLIENT_ALL_MAIL') : selectorConfig.titleHoverText || '';
			const mailboxId = Number(selectorConfig.currentMailboxId) || 0;
			const unseenInOthers = Number(selectorConfig.unseenCountInOtherMailboxes) || 0;
			const markerHidden = this.isAllMailMode || unseenInOthers <= 0 ? 'mail-hidden-element' : '';
			const avatar = this.isAllMailMode ? null : this.#renderMailboxAvatar(selectorConfig.currentMailboxAvatarUrl, CURRENT_AVATAR_TEST_ID);
			const button = main_core.Tag.render`
			<button class="mailbox-panel ui-btn ui-btn-light-border --air ui-btn-no-caps --style-outline mail-btn-dropdown"
				data-role="mailbox-current-title"
				data-mailbox-id="${mailboxId}"
				data-testid="mail-mailbox-selector-button"
				title="${hoverText}">
				<span class="mail-btn-dropdown-title">
					${avatar}
					<span class="mail-btn-dropdown-title-mail-name" title="${titleText}">${titleText}</span>
				</span>
				<span class="ui-icon-set --chevron-down-m mail-btn-dropdown-arrow" aria-hidden="true"></span>
				<span class="unread-message-marker-for-all-mailboxes ${markerHidden}" data-role="unreadMessageMailboxesMarker" aria-hidden="true"></span>
			</button>
		`;
			main_core.Dom.clean(root);
			main_core.Dom.append(button, root);
			this.mailboxMenuToggle = button;
			this.unreadMarker = button.querySelector('[data-role="unreadMessageMailboxesMarker"]');
		}

		/**
		 * Avatars of the menu items wait for the menu to show them: the protected URL answers with no-store,
		 * and the menu is rebuilt on every counter change, so eager items would request every mailbox anew.
		 */
		#renderMailboxAvatar(avatarUrl, testId, {
			bindFallback = true,
			lazy = false
		} = {}) {
			if (!avatarUrl) {
				return null;
			}
			const image = main_core.Tag.render`
			<img class="mail-mailbox-avatar" data-testid="${testId}" alt="" aria-hidden="true"
				loading="${lazy ? 'lazy' : 'eager'}" decoding="async">
		`;
			main_core.Dom.attr(image, 'src', avatarUrl);
			if (bindFallback) {
				this.#bindAvatarFallback(image);
			}
			return image;
		}
		#bindAvatarFallback(image) {
			if (image.dataset.avatarFallbackBound === 'true') {
				return;
			}
			main_core.Dom.attr(image, 'data-avatar-fallback-bound', 'true');
			main_core.Event.bindOnce(image, 'error', () => main_core.Dom.remove(image));
		}
		#bindMenuAvatarFallbacks(container) {
			container?.querySelectorAll('[data-testid^="mail-mailbox-selector-menu-avatar-"]').forEach(image => this.#bindAvatarFallback(image));
		}

		/**
		 * The settings of the current mailbox open in a slider over this page, and neither a save of the same
		 * mailbox nor a refresh of the account photo reloads the page, so the stored image is taken from the message.
		 */
		#subscribeToAvatarChange(root) {
			if (!root || !this.mailboxMenuToggle) {
				return;
			}
			avatarChangeUnsubscribers.get(root)?.();
			const button = this.mailboxMenuToggle;
			const unsubscribe = () => {
				main_core_events.EventEmitter.unsubscribe(SLIDER_MESSAGE_EVENT, listener);
				if (avatarChangeUnsubscribers.get(root) === unsubscribe) {
					avatarChangeUnsubscribers.delete(root);
				}
			};
			const listener = event => {
				// A button taken off the page belongs to a selector nobody sees any more.
				if (!button.isConnected) {
					unsubscribe();
					return;
				}
				const [message] = event.getCompatData();
				if (message?.getEventId?.() === MAILBOX_AVATAR_CHANGED_MESSAGE) {
					this.#applyAvatarChange(message.getData());
				}
			};
			main_core_events.EventEmitter.subscribe(SLIDER_MESSAGE_EVENT, listener);
			avatarChangeUnsubscribers.set(root, unsubscribe);
		}
		#applyAvatarChange(data) {
			const mailboxId = Number(data?.mailboxId) || 0;
			const avatarUrl = toAvatarUrl(data?.avatarUrl);
			if (mailboxId <= 0 || String(mailboxId) !== this.getCurrentMailboxId() || avatarUrl === null) {
				return;
			}
			if (!this.isAllMailMode) {
				this.#replaceCurrentAvatar(avatarUrl);
			}
			this.#replaceMenuAvatar(String(mailboxId), avatarUrl);
		}
		#replaceCurrentAvatar(avatarUrl) {
			const title = this.mailboxMenuToggle.querySelector('.mail-btn-dropdown-title');
			if (!title) {
				return;
			}
			main_core.Dom.remove(title.querySelector(`[data-testid="${CURRENT_AVATAR_TEST_ID}"]`));
			const image = this.#renderMailboxAvatar(avatarUrl, CURRENT_AVATAR_TEST_ID);
			if (image) {
				main_core.Dom.prepend(image, title);
			}
		}
		#replaceMenuAvatar(mailboxId, avatarUrl) {
			const item = this.mailboxMenu.find(candidate => candidate?.dataset?.mailboxId === mailboxId);
			if (!item) {
				return;
			}

			// The item is kept as markup built by #renderMailboxItem; an inert template neither runs nor loads it.
			const testId = `mail-mailbox-selector-menu-avatar-${mailboxId}`;
			const template = document.createElement('template');
			template.innerHTML = item.html;
			main_core.Dom.remove(template.content.querySelector(`[data-testid="${testId}"]`));
			const wrapper = template.content.querySelector('.mail-menu-popup-item-text-wrapper');
			const image = this.#renderMailboxAvatar(avatarUrl, testId, {
				bindFallback: false,
				lazy: true
			});
			if (wrapper && image) {
				main_core.Dom.prepend(image, wrapper);
			}
			item.html = template.innerHTML;
			BX.Main.MenuManager.destroy(this.mailboxPopupMenuId);
		}
		subscribeToOpenMessage() {
			BX.addCustomEvent('mail:openMessageForView', event => {
				const messageId = event && event['id'];
				if (!messageId) {
					return;
				}
				const cell = document.querySelector('.mail-msg-list-cell-' + messageId);
				if (!cell) {
					return;
				}
				const row = BX.findParent(cell, {
					tagName: 'tr'
				});
				if (!row || !row.dataset || !row.dataset.id) {
					return;
				}
				if (BX.Mail.Home.MessageList?.shouldRefuseMigrationActionForMessageIds?.([row.dataset.id]) === true) {
					return;
				}
				if (row.getElementsByClassName('mail-msg-list-cell-unseen').length === 0) {
					return;
				}
				this.handleMessagesAction([row.dataset.id], 'markAsSeen');
			});
		}
		initMailboxes(selectorConfig) {
			this.mailboxesUnseen = {};
			this.allMailMenuIndex = -1;
			if (!selectorConfig) {
				this.mailboxMenu = [];
				if (BX.Main && BX.Main.MenuManager) {
					BX.Main.MenuManager.destroy(this.mailboxPopupMenuId);
				}
				return;
			}
			this.isAllMailMode = selectorConfig.isAllMailMode === true;
			this.virtualFolderKey = selectorConfig.virtualFolderKey || this.virtualFolderKey;
			const items = [];
			items.push(this.#renderAllMailItem(selectorConfig));
			this.allMailMenuIndex = items.length - 1;
			items.push({
				delimiter: true
			});
			for (const mailbox of selectorConfig.mailboxes || []) {
				items.push(this.#renderMailboxItem(mailbox));
				this.mailboxesUnseen[mailbox.id] = Number(mailbox.unseen) || 0;
			}
			items.push({
				delimiter: true
			});
			items.push(this.#renderAddMailboxItem(selectorConfig.addMailbox));
			this.mailboxMenu = items;
			if (BX.Main && BX.Main.MenuManager) {
				BX.Main.MenuManager.destroy(this.mailboxPopupMenuId);
			}
		}
		#renderAllMailItem(config) {
			const count = Number(config.globalUnseenCounter) || 0;
			const counterClass = count > 0 ? 'js-unseen-mailbox' : this.hideClassName;
			const wrapper = main_core.Tag.render`
			<span class="mail-menu-popup-item-text-wrapper">
				<span class="main-buttons-item-text">${main_core.Loc.getMessage('MAIL_CLIENT_ALL_MAIL')}</span>
			</span>
		`;
			const counter = main_core.Tag.render`<span class="main-buttons-item-counter ${counterClass}">${count}</span>`;
			return {
				html: wrapper.outerHTML + ' ' + counter.outerHTML,
				dataset: {
					isAllMail: true,
					unseen: count,
					sliderIgnoreAutobinding: 'true'
				},
				className: this.isAllMailMode ? 'menu-popup-item-take' : 'dummy',
				href: config.allMailHref
			};
		}
		#renderMailboxItem(mailbox) {
			const count = Number(mailbox.unseen) || 0;
			const counterClass = count > 0 ? 'js-unseen-mailbox' : this.hideClassName;
			const wrapper = main_core.Tag.render`
			<span class="mail-menu-popup-item-text-wrapper">
				${this.#renderMailboxAvatar(mailbox.avatarUrl, `mail-mailbox-selector-menu-avatar-${mailbox.id}`, {
			bindFallback: false,
			lazy: true
		})}
				<span class="main-buttons-item-text">${main_core.Text.encode(mailbox.name)}</span>
			</span>
		`;
			if (mailbox.isLocked) {
				main_core.Dom.append(main_core.Tag.render`<span class="mail-connect-lock-icon"></span>`, wrapper);
			}
			const counter = main_core.Tag.render`<span class="main-buttons-item-counter ${counterClass}">${count}</span>`;
			return {
				html: wrapper.outerHTML + ' ' + counter.outerHTML,
				dataset: {
					/*
					 * Stringify so item.dataset.mailboxId === mailboxId works against the string keys
					 * we get from `for (const id in this.mailboxesUnseen)` and from DOM dataset reads.
					 */
					mailboxId: String(mailbox.id),
					unseen: count,
					sliderIgnoreAutobinding: 'true'
				},
				className: !this.isAllMailMode && mailbox.isCurrent ? 'menu-popup-item-take' : 'dummy',
				href: mailbox.href
			};
		}
		#renderAddMailboxItem(addMailbox) {
			if (!addMailbox) {
				return {
					delimiter: true
				};
			}
			if (addMailbox.isLocked) {
				const lockNode = main_core.Tag.render`
				<div id="mail-connect-mailbox-add-lock-item">
					<span class="mail-connect-lock-text">${main_core.Loc.getMessage('MAIL_CLIENT_MAILBOX_ADD')}</span>
					<span class="mail-connect-lock-icon"></span>
				</div>
			`;
				return {
					html: lockNode.outerHTML,
					className: 'dummy',
					dataset: {
						isLocked: true
					},
					onclick: 'showMailboxLimitSlider()'
				};
			}
			const textNode = main_core.Tag.render`<span class="main-buttons-item-text">${main_core.Loc.getMessage('MAIL_CLIENT_MAILBOX_ADD')}</span>`;
			return {
				text: main_core.Loc.getMessage('MAIL_CLIENT_MAILBOX_ADD'),
				html: textNode.outerHTML,
				className: 'dummy',
				href: addMailbox.href
			};
		}
		bindToggle() {
			if (this.mailboxMenuToggle) {
				BX.bind(this.mailboxMenuToggle, 'click', this.onMailboxMenuClick.bind(this));
			}
		}
		onMailboxMenuClick() {
			const popup = BX.Main.MenuManager.create(this.mailboxPopupMenuId, this.mailboxMenuToggle, this.mailboxMenu, {
				events: {
					onPopupFirstShow: () => {
						this.#bindMenuAvatarFallbacks(popup.getMenuContainer?.());
						popup.getMenuItems().forEach(menuItem => {
							if (menuItem.options.dataset?.isLocked !== true) {
								BX.Event.bind(menuItem.getContainer(), 'click', () => {
									popup.close();
								});
							}
						});
					}
				}
			});
			const menuContainer = popup.getMenuContainer?.();
			if (menuContainer) {
				main_core.Dom.attr(menuContainer, 'data-testid', 'mail-mailbox-selector-menu');
			}
			popup.popupWindow.isShown() ? popup.close() : popup.show();
		}
		getCurrentMailboxId() {
			return this.mailboxMenuToggle && this.mailboxMenuToggle.dataset && this.mailboxMenuToggle.dataset.mailboxId ? this.mailboxMenuToggle.dataset.mailboxId : null;
		}
		handleMessagesAction(rowIds, action) {
			if (rowIds && rowIds['for_all_user_mailboxes'] && action === 'markAsSeen') {
				this.#zeroAllMailboxesUnseen();
				return;
			}
			this.#applyCountersDeltas(this.#groupDeltasByMailbox(rowIds, action));
		}
		#zeroAllMailboxesUnseen() {
			const deltas = {};
			for (const mailboxId in this.mailboxesUnseen) {
				if (!Object.prototype.hasOwnProperty.call(this.mailboxesUnseen, mailboxId)) {
					continue;
				}
				const oldCount = Number(this.mailboxesUnseen[mailboxId]) || 0;
				if (oldCount > 0) {
					deltas[mailboxId] = -oldCount;
				}
			}
			this.#applyCountersDeltas(deltas);
		}
		#groupDeltasByMailbox(rowIds, action) {
			if (!Array.isArray(rowIds)) {
				return {};
			}
			const deltas = {};
			const sign = action === 'markAsUnseen' ? 1 : -1;
			for (const compositeId of rowIds) {
				const id = String(compositeId);
				const dashAt = id.lastIndexOf('-');
				if (dashAt < 0 || dashAt === id.length - 1) {
					continue;
				}
				const mailboxId = id.substring(dashAt + 1);
				deltas[mailboxId] = (deltas[mailboxId] || 0) + sign;
			}
			return deltas;
		}
		#applyCountersDeltas(deltas) {
			if (!deltas) {
				return;
			}
			let totalDelta = 0;
			for (const mailboxId in deltas) {
				if (!Object.prototype.hasOwnProperty.call(deltas, mailboxId)) {
					continue;
				}
				const delta = Number(deltas[mailboxId]) || 0;
				if (!delta) {
					continue;
				}
				totalDelta += delta;
				const oldCount = Number(this.mailboxesUnseen[mailboxId] || 0);
				const newCount = Math.max(0, oldCount + delta);
				this.mailboxesUnseen[mailboxId] = newCount;
				this.#updateMailboxMenuItemHtml(mailboxId, newCount);
			}
			if (totalDelta !== 0) {
				const newTotal = this.#sumMailboxesUnseen();
				this.updateAllMailBadge(newTotal);
				if (this.isAllMailMode) {
					BX.Mail.Home.Counters.setCounters([{
						path: this.virtualFolderKey,
						count: newTotal
					}]);
					BX.Mail.Home.mailboxCounters.setCounters([{
						path: 'unseenCountInAllMailboxes',
						count: newTotal
					}]);
				}
			}
			BX.Main.MenuManager.destroy(this.mailboxPopupMenuId);
			this.syncTopLevelCounter();
		}
		#sumMailboxesUnseen() {
			let sum = 0;
			for (const id in this.mailboxesUnseen) {
				if (Object.prototype.hasOwnProperty.call(this.mailboxesUnseen, id)) {
					sum += Number(this.mailboxesUnseen[id]) || 0;
				}
			}
			return sum;
		}
		updatePerMailboxBadges(mailboxesUnseen) {
			if (!mailboxesUnseen) {
				return;
			}
			for (let i = 0; i < this.mailboxMenu.length; i++) {
				const item = this.mailboxMenu[i];
				if (!item || !item.dataset || !item.dataset.mailboxId) {
					continue;
				}
				const id = item.dataset.mailboxId;
				if (mailboxesUnseen[id] === undefined) {
					continue;
				}
				this.mailboxMenu[i] = this.setMailboxTitleMenuUnseenCounter(item, Number(mailboxesUnseen[id]));
				this.mailboxesUnseen[id] = mailboxesUnseen[id];
			}
			BX.Main.MenuManager.destroy(this.mailboxPopupMenuId);
			this.syncTopLevelCounter();
		}
		updateAllMailBadge(count) {
			if (this.allMailMenuIndex < 0 || !this.mailboxMenu[this.allMailMenuIndex]) {
				return;
			}
			this.mailboxMenu[this.allMailMenuIndex] = this.setMailboxTitleMenuUnseenCounter(this.mailboxMenu[this.allMailMenuIndex], count);
			BX.Main.MenuManager.destroy(this.mailboxPopupMenuId);
		}
		setMailboxTitleMenuUnseenCounter(mailboxMenuItem, count) {
			let className = this.hideClassName;
			if (count > 0) {
				className = '';
				if (typeof mailboxMenuItem.dataset.path !== 'undefined') {
					if (mailboxMenuItem.unseen == 0) {
						className += ' mail-msg-list-menu-child-counter';
					}
					if (!mailboxMenuItem.dataset.isCounted) {
						className += ' mail-msg-list-menu-fake-counter';
					}
				}
			}
			const counterClass = className ? `main-buttons-item-counter ${className}` : 'main-buttons-item-counter';
			const counterHtml = main_core.Tag.render`<span class="${counterClass}">${count}</span>`.outerHTML;
			const existingCounterPattern = /<span class="main-buttons-item-counter[\w -]*">[0-9]+<\/span>/;
			if (existingCounterPattern.test(mailboxMenuItem.html)) {
				mailboxMenuItem.html = mailboxMenuItem.html.replace(existingCounterPattern, counterHtml);
			} else {
				mailboxMenuItem.html += '&nbsp;' + counterHtml;
			}
			mailboxMenuItem.dataset.unseen = count;
			return mailboxMenuItem;
		}
		updateUnreadMessageMailboxesMarker(totalNumberOfUnreadLetters) {
			if (!this.unreadMarker) {
				return;
			}
			if (totalNumberOfUnreadLetters) {
				this.unreadMarker.classList.remove('mail-hidden-element');
			} else {
				this.unreadMarker.classList.add('mail-hidden-element');
			}
		}
		setInitialState(unseenCountInOtherMailboxes) {
			const count = Number(unseenCountInOtherMailboxes) || 0;
			this.updateUnreadMessageMailboxesMarker(count);

			/*
			 * In all-mail mode the parameter doesn't carry per-mailbox unseen for the current mailbox —
			 * writing it would clobber the cache seeded from selectorConfig and undercount the badge.
			 */
			if (!this.isAllMailMode) {
				const currentMailboxId = this.getCurrentMailboxId();
				if (currentMailboxId) {
					this.mailboxesUnseen[currentMailboxId] = count;
				}
			}
			this.syncTopLevelCounter();
		}
		syncTopLevelCounter() {
			const unseen = BX.Mail.Home && BX.Mail.Home.mailboxCounters ? BX.Mail.Home.mailboxCounters.getTotalCounter() : 0;
			if (typeof top.B24 === 'object' && typeof top.B24.updateCounters === 'function') {
				top.B24.updateCounters({
					mail_unseen: unseen
				});
			}
			if (typeof top.BXIM === 'object' && typeof top.BXIM.notify === 'object') {
				if (typeof top.BXIM.notify.counters === 'object') {
					top.BXIM.notify.counters.mail_unseen = unseen;
				}
				if (typeof top.BXIM.notify.updateNotifyMailCount === 'function') {
					top.BXIM.notify.updateNotifyMailCount(unseen);
				}
			}
		}
		#updateMailboxMenuItemHtml(mailboxId, newCount) {
			for (let i = 0; i < this.mailboxMenu.length; i++) {
				const item = this.mailboxMenu[i];
				if (item && item.dataset && item.dataset.mailboxId === mailboxId) {
					this.mailboxMenu[i] = this.setMailboxTitleMenuUnseenCounter(item, newCount);
					return;
				}
			}
		}
	}

	exports.MailboxSelector = MailboxSelector;

})(this.BX.Mail.Client = this.BX.Mail.Client || {}, BX, BX.Event);
//# sourceMappingURL=mailboxselector.bundle.js.map
