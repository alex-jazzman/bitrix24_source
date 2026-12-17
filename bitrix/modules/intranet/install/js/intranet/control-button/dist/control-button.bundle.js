/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_popup, im_public_iframe) {
	'use strict';

	// The request is not aborted after this time: only the repeated click is let through again
	const SYNC_CALL_REQUEST_RELEASE_TIMEOUT_MS = 30000;
	const VIDEO_CALL_START_ACTION = 'intranet.controlbutton.getVideoCallStart';

	// The outcome of ajax.runAction for a failure without an answer of the controller
	function createNetworkError(reason) {
		return {
			status: 'error',
			data: {
				ajaxRejectData: reason
			},
			errors: [{
				code: 'NETWORK_ERROR',
				message: 'Network error'
			}]
		};
	}
	class ControlButton {
		constructor(params = {}) {
			this.container = params.container;
			// Shared with the per-click operations of subclasses, which inherit this object and must not shadow it.
			this.syncCallState = {
				requestInFlight: false,
				request: null
			};
			if (!main_core.Type.isDomNode(this.container)) {
				return;
			}
			this.entityType = params.entityType || '';
			this.entityId = params.entityId || '';
			if (!this.entityType || !this.entityId) {
				return;
			}
			this.items = params.items || [];
			this.getAdditionalMenuItems = params.getAdditionalMenuItems;
			this.additionalMenuItemIds = [];
			this.mainItem = params.mainItem || 'videocall';
			this.entityData = params.entityData || {};
			let analyticsLabelParam = params.analyticsLabel || {};
			if (this.items.length === 0) {
				switch (this.entityType) {
					case 'task':
						{
							this.items = ['chat', 'videocall', 'blog_post', 'calendar_event'];
							break;
						}
					case 'calendar_event':
						{
							this.items = ['chat', 'videocall', 'blog_post', 'task'];
							break;
						}
					case 'workgroup':
						{
							this.items = ['chat', 'videocall'];
							break;
						}
					default:
						{
							this.items = ['chat', 'videocall', 'blog_post', 'task', 'calendar_event'];
						}
				}
			}
			this.contextBx = window.top.BX || window.BX;
			this.sliderId = `controlButton:${this.entityType + this.entityId}${Math.floor(Math.random() * 1000)}`;
			this.isVideoCallEnabled = Boolean(window.RTCPeerConnection || window.webkitRTCPeerConnection || window.mozRTCPeerConnection);
			this.chatLockCounter = 0;
			if (!main_core.Type.isPlainObject(analyticsLabelParam)) {
				analyticsLabelParam = {};
			}
			this.analyticsLabel = {
				entity: this.entityType,
				...analyticsLabelParam
			};
			this.analytics = params.analytics || {};
			if (!main_core.Type.isPlainObject(this.analytics)) {
				this.analytics = {};
			}
			this.buttonClassName = params.buttonClassName || '';
			this.airDesign = params.airDesign === true;
			this.renderButton();
			this.subscribeEvents();
		}
		destroy() {
			this.contextBx.Event.EventEmitter.unsubscribe('BX.Calendar:onEntrySave', this.onCalendarSave);
			this.contextBx.Event.EventEmitter.unsubscribe('SidePanel.Slider:onMessage', this.onPostSave);
		}
		subscribeEvents() {
			this.contextBx.Event.EventEmitter.subscribe('BX.Calendar:onEntrySave', this.onCalendarSave.bind(this));
			this.contextBx.Event.EventEmitter.subscribe('SidePanel.Slider:onMessage', this.onPostSave.bind(this));
		}
		onCalendarSave(event) {
			if (event instanceof this.contextBx.Event.BaseEvent) {
				const data = event.getData();
				if (data.sliderId === this.sliderId) {
					const params = {
						postEntityType: this.entityType.toUpperCase(),
						sourceEntityType: this.entityType.toUpperCase(),
						sourceEntityId: this.entityId,
						sourceEntityData: this.entityData,
						entityType: 'CALENDAR_EVENT',
						entityId: data.responseData.entryId
					};
					this.addEntityComment(params);
				}
			}
		}
		onPostSave(event) {
			const [sliderEvent] = event.getCompatData();
			if (sliderEvent.getEventId() === 'Socialnetwork.PostForm:onAdd') {
				const data = sliderEvent.getData();
				if (data.originatorSliderId === this.sliderId) {
					const params = {
						postEntityType: this.entityType.toUpperCase(),
						sourceEntityType: this.entityType.toUpperCase(),
						sourceEntityId: this.entityId,
						sourceEntityData: this.entityData,
						entityType: 'BLOG_POST',
						entityId: data.successPostId
					};
					this.addEntityComment(params);
				}
			}
		}
		isMainChatButton() {
			return !this.isVideoCallEnabled || this.mainItem === 'chat';
		}
		renderButton() {
			const isChatButton = this.isMainChatButton();
			const onClickValue = isChatButton ? this.openChat.bind(this) : this.startVideoCall.bind(this);
			const buttonTitle = isChatButton ? main_core.Loc.getMessage('INTRANET_JS_CONTROL_BUTTON_CHAT') : main_core.Loc.getMessage('INTRANET_JS_CONTROL_BUTTON_NAME_MSG_1');
			let buttonClass = '';
			if (this.airDesign) {
				buttonClass = '--air ui-btn-no-caps ui-btn-sm ui-icon-set__scope --style-filled';
				if (isChatButton) {
					buttonClass += ' --with-left-icon ui-btn-icon-chat';
				} else {
					buttonClass += ' --with-left-icon ui-btn-icon-camera';
				}
			} else {
				buttonClass = isChatButton ? 'ui-btn-icon-chat-blue' : 'ui-btn-icon-camera-blue';
				buttonClass += ` intranet-control-btn ui-btn-light-border ui-btn-icon-inline ${this.buttonClassName}`;
			}
			this.button = this.items.length > 1 || main_core.Type.isFunction(this.getAdditionalMenuItems) ? main_core.Tag.render`
					<div class="ui-btn-split ${buttonClass}">
						<button class="ui-btn-main" onclick="${onClickValue}">
							<span class="ui-btn-text">${buttonTitle}</span>
						</button>
						<button class="ui-btn-menu" onclick="${this.showMenu.bind(this)}"></button> 
					</div>
				` : main_core.Tag.render`
					<button class="ui-btn ${buttonClass}" onclick="${onClickValue}">
						<span class="ui-btn-text">${buttonTitle}</span>
					</button>
				`;
			main_core.Dom.append(this.button, this.container);
		}
		showLoader() {
			main_core.Dom.addClass(this.button, 'ui-btn-wait');
		}
		hideLoader() {
			main_core.Dom.removeClass(this.button, 'ui-btn-wait');
		}
		getAvailableItems() {
			return new Promise((resolve, reject) => {
				const availableItems = window.sessionStorage.getItem('b24-controlbutton-available-items');
				if (availableItems) {
					resolve(availableItems);
					return;
				}
				this.showLoader();
				main_core.ajax.runAction('intranet.controlbutton.getAvailableItems', {
					data: {}
				}).then(response => {
					window.sessionStorage.setItem('b24-controlbutton-available-items', response.data);
					this.hideLoader();
					resolve(response.data);
				});
			});
		}
		showMenu() {
			if (this.popupMenu && main_core.Type.isFunction(this.getAdditionalMenuItems)) {
				this.showCachedMenu();
				return Promise.resolve();
			}
			return this.getAvailableItems().then(availableItems => {
				if (this.popupMenu && main_core.Type.isFunction(this.getAdditionalMenuItems)) {
					this.showCachedMenu();
					return;
				}
				this.showMenuWithAvailableItems(availableItems);
			});
		}
		showCachedMenu() {
			this.refreshAdditionalMenuItems();
			this.popupMenu.show();
		}
		showMenuWithAvailableItems(availableItems) {
			this.items = this.items.filter(item => {
				return item && availableItems.includes(item);
			});
			const menuItems = [];
			this.items.forEach(item => {
				// eslint-disable-next-line default-case
				switch (item) {
					case 'videocall':
						if (this.isVideoCallEnabled) {
							menuItems.push({
								text: main_core.Loc.getMessage('INTRANET_JS_CONTROL_BUTTON_VIDEOCALL'),
								className: 'menu-popup-item-videocall',
								onclick: () => {
									this.startVideoCall();
									this.popupMenu.close();
								}
							});
						}
						break;
					case 'chat':
						menuItems.push({
							text: main_core.Loc.getMessage('INTRANET_JS_CONTROL_BUTTON_CHAT'),
							className: 'menu-popup-item-chat',
							onclick: () => {
								this.openChat();
								this.popupMenu.close();
							}
						});
						break;
					case 'task':
						menuItems.push({
							text: main_core.Loc.getMessage('INTRANET_JS_CONTROL_BUTTON_TASK'),
							className: 'menu-popup-item-task',
							onclick: () => {
								this.openTaskSlider();
								this.popupMenu.close();
							}
						});
						break;
					case 'calendar_event':
						menuItems.push({
							text: main_core.Loc.getMessage('INTRANET_JS_CONTROL_BUTTON_MEETING'),
							className: 'menu-popup-item-meeting',
							onclick: () => {
								this.openCalendarSlider();
								this.popupMenu.close();
							}
						});
						break;
					case 'blog_post':
						menuItems.push({
							text: main_core.Loc.getMessage('INTRANET_JS_CONTROL_BUTTON_POST'),
							className: 'menu-popup-item-post',
							onclick: () => {
								this.openPostSlider();
								this.popupMenu.close();
							}
						});
						break;
				}
			});
			this.popupMenu = new main_popup.Menu({
				bindElement: this.button,
				items: menuItems,
				...(main_core.Type.isFunction(this.getAdditionalMenuItems) && {
					focusTrap: {
						initialFocus: 'container'
					},
					closeByEsc: true
				}),
				offsetLeft: 80,
				offsetTop: 5
			});
			this.showCachedMenu();
		}
		updateAdditionalMenuItems() {
			if (this.popupMenu?.isShown()) {
				this.refreshAdditionalMenuItems();
			}
		}
		refreshAdditionalMenuItems() {
			if (!main_core.Type.isFunction(this.getAdditionalMenuItems)) {
				return;
			}
			const menu = this.popupMenu;
			const focusedItem = menu.getFocusedItem();
			const focusedId = focusedItem?.getId();
			const restoreFocus = focusedItem?.getContainer() === this.button.ownerDocument.activeElement && this.additionalMenuItemIds.includes(focusedId);
			for (const id of this.additionalMenuItemIds) {
				menu.removeMenuItem(id, {
					destroyEmptyPopup: false
				});
			}
			this.additionalMenuItemIds = [];
			for (const options of this.getAdditionalMenuItems()) {
				const item = menu.addMenuItem({
					...options,
					onclick: main_core.Type.isFunction(options.onclick) ? (event, selectedItem) => {
						const result = options.onclick.call(menu, event, selectedItem);
						menu.close();
						this.button.querySelector('.ui-btn-menu')?.focus();
						return result;
					} : options.onclick
				}, null);
				if (item) {
					this.additionalMenuItemIds.push(item.getId());
				}
			}
			if (menu.isShown()) {
				menu.getPopupWindow().adjustPosition();
			}
			if (restoreFocus) {
				this.restoreMenuItemFocus(focusedId);
			}
		}
		restoreMenuItemFocus(id) {
			const menu = this.popupMenu;
			const item = menu.getMenuItem(id);
			if (item?.isFocusable() && !item.isDisabled()) {
				item.focus(true);
			} else if (!menu.getNavigation().focusFirst()) {
				menu.getMenuContainer().focus();
			}
		}
		async openChat() {
			this.showLoader();
			const analytics = this.analytics.openChat || {};
			return main_core.ajax.runAction('intranet.controlbutton.getChat', this.getAjaxConfig(analytics)).then(async response => {
				if (response.data) {
					await im_public_iframe.Messenger.openChat(`chat${parseInt(response.data, 10)}`);
				}
				this.chatLockCounter = 0;
				this.hideLoader();
			}, response => {
				if (response.errors[0].code === 'lock_error' && this.chatLockCounter < 4) {
					this.chatLockCounter++;
					return this.openChat();
				} else {
					this.showHintPopup(response.errors[0].message);
					this.hideLoader();
				}
			});
		}
		startVideoCall(videoCallContext = null) {
			if (this.isSyncCallChosen()) {
				if (this.syncCallState?.requestInFlight) {
					return Promise.resolve();
				}

				// Only the request that holds the state releases it, so a late outcome of a request
				// released by timeout does not release the newer one
				const syncCallState = this.syncCallState;
				const request = {
					releaseTimeoutId: null
				};
				const release = () => {
					if (syncCallState.request !== request) {
						return;
					}
					clearTimeout(request.releaseTimeoutId);
					syncCallState.request = null;
					syncCallState.requestInFlight = false;
				};
				syncCallState.request = request;
				syncCallState.requestInFlight = true;
				request.releaseTimeoutId = setTimeout(release, SYNC_CALL_REQUEST_RELEASE_TIMEOUT_MS);
				return this.startSyncVideoCall().finally(release);
			}
			return this.startLegacyVideoCall(videoCallContext);
		}
		isSyncCallChosen() {
			return main_core.Type.isFunction(im_public_iframe.Messenger?.isSyncPrimaryCall) && main_core.Type.isFunction(im_public_iframe.Messenger?.startSyncCall) && Boolean(this.syncCallState) && im_public_iframe.Messenger.isSyncPrimaryCall('chat', {
				beforeRequest: true
			}) === true;
		}
		startSyncVideoCall() {
			// The transport returns BX.Promise: its then() settles only when a callback returns a value,
			// so the outcome is reported through a native promise instead of the transport chain
			return new Promise((resolve, reject) => {
				const settle = handler => response => {
					try {
						resolve(handler(response));
					} catch (error) {
						reject(error);
					}
				};
				this.showLoader();
				const config = {
					data: this.getAjaxConfig().data
				};
				void this.requestSyncVideoCallStart(config).then(settle(response => {
					this.chatLockCounter = 0;
					this.hideLoader();
					const chatId = parseInt(response.data?.chatId, 10);
					if (chatId > 0 && !im_public_iframe.Messenger.startSyncCall(chatId)) {
						this.showHintPopup(main_core.Loc.getMessage('INTRANET_JS_CONTROL_BUTTON_SYNC_CLICK_AGAIN'));
					}
				}), settle(response => {
					const error = response?.errors?.[0];
					if (error?.code === 'lock_error' && this.chatLockCounter < 4) {
						this.chatLockCounter++;
						return this.startSyncVideoCall();
					}
					this.showHintPopup(error?.message);
					this.hideLoader();
					return null;
				}));
			});
		}

		// Safari and any browser on iOS/iPadOS (all of them run on WebKit) only: WebKit does not carry the user
		// gesture through an XMLHttpRequest callback, so window.open of the Sync SDK after runAction is blocked
		// even while navigator.userActivation.isActive is true; a fetch promise keeps the gesture
		// (measured in Safari 26.6, 2026-11-05). Other browsers keep runAction.
		requestSyncVideoCallStart(config) {
			if (main_core.Browser.isSafari() || main_core.Browser.isIOS()) {
				return this.fetchControllerAction(VIDEO_CALL_START_ACTION, config.data);
			}
			return main_core.ajax.runAction(VIDEO_CALL_START_ACTION, config);
		}

		// Repeats ajax.runAction for a controller action over fetch: the same URL, headers and form body,
		// the same outcome objects, one repeat with the new token after invalid_csrf, onAjaxFailure on auth and status
		fetchControllerAction(action, data, isCsrfRetry = false) {
			const url = `/bitrix/services/main/ajax.php?action=${encodeURIComponent(action)}`;
			const headers = {
				'Bx-ajax': 'true',
				'Content-Type': 'application/x-www-form-urlencoded',
				'X-Bitrix-Csrf-Token': main_core.Loc.getMessage('bitrix_sessid') ?? ''
			};
			if (main_core.Loc.hasMessage('SITE_ID')) {
				headers['X-Bitrix-Site-Id'] = main_core.Loc.getMessage('SITE_ID');
			}
			const body = main_core.ajax.prepareData(data);
			const reportFailure = (reason, httpStatus) => {
				main_core.Event.EventEmitter.emit('onAjaxFailure', new main_core.Event.BaseEvent({
					compatData: [reason, httpStatus, {
						url,
						method: 'POST',
						data: body
					}]
				}));
			};
			return window.fetch(url, {
				method: 'POST',
				credentials: 'same-origin',
				headers,
				body
			}).then(response => {
				let failed = true;
				if (!response.ok) {
					reportFailure('status', response.status);
				} else if (response.headers?.get('X-Bitrix-Ajax-Status') === 'Authorize') {
					reportFailure('auth', response.status);
				} else {
					failed = false;
				}
				return response.json().then(answer => {
					if (failed) {
						throw answer;
					}
					return answer;
				});
			}).then(answer => {
				const csrfError = main_core.Type.isPlainObject(answer) && main_core.Type.isArray(answer.errors) ? answer.errors.find(error => error?.code === 'invalid_csrf' && error.customData?.csrf) : null;
				if (csrfError && !isCsrfRetry) {
					main_core.Loc.setMessage('bitrix_sessid', csrfError.customData.csrf);
					return this.fetchControllerAction(action, data, true);
				}
				if (!main_core.Type.isPlainObject(answer) || answer.status !== 'success') {
					throw answer;
				}
				return answer;
			}).catch(reason => {
				if (main_core.Type.isPlainObject(reason) && reason.status && Object.hasOwn(reason, 'data')) {
					throw reason;
				}
				throw createNetworkError(reason);
			});
		}
		startLegacyVideoCall(videoCallContext = null) {
			this.showLoader();
			const analytics = this.analytics.startVideoCall || {};
			if (main_core.Type.isPlainObject(analytics) && main_core.Type.isStringFilled(analytics.c_sub_section) && videoCallContext) {
				analytics.c_sub_section = videoCallContext;
			}
			const config = this.getAjaxConfig(analytics);
			return main_core.ajax.runAction('intranet.controlbutton.getVideoCallStart', config).then(response => {
				const chatId = parseInt(response.data?.chatId, 10);
				if (chatId > 0) {
					const callOptions = response.data.callOptions;
					if (main_core.Type.isPlainObject(callOptions) && main_core.Type.isNumber(callOptions.invitePeriod)) {
						im_public_iframe.Messenger.startVideoCall(`chat${chatId}`, true, callOptions);
					} else {
						im_public_iframe.Messenger.startVideoCall(`chat${chatId}`, true);
					}
				}
				this.chatLockCounter = 0;
				this.hideLoader();
			}, response => {
				if (response.errors[0].code === 'lock_error' && this.chatLockCounter < 4) {
					this.chatLockCounter++;
					return this.startLegacyVideoCall(videoCallContext);
				}
				this.showHintPopup(response.errors[0].message);
				this.hideLoader();
				return null;
			});
		}
		addEntityComment(params) {
			main_core.ajax.runAction('socialnetwork.api.livefeed.createEntityComment', {
				data: {
					params
				}
			});
		}
		openCalendarSlider() {
			this.showLoader();
			const analytics = this.analytics.openCalendarSlider || {};
			main_core.ajax.runAction('intranet.controlbutton.getCalendarLink', this.getAjaxConfig(analytics)).then(response => {
				let users = [];
				if (main_core.Type.isArrayLike(response.data.userIds)) {
					users = response.data.userIds.map(userId => {
						return {
							id: parseInt(userId, 10),
							entityId: 'user'
						};
					});
				}
				new (window.top.BX || window.BX).Calendar.SliderLoader(0, {
					sliderId: this.sliderId,
					participantsEntityList: users,
					entryName: response.data.name,
					entryDescription: response.data.desc
				}).show();
				this.hideLoader();
			});
		}
		openTaskSlider() {
			this.showLoader();
			const analytics = this.analytics.openTaskSlider || {};
			main_core.ajax.runAction('intranet.controlbutton.getTaskLink', this.getAjaxConfig(analytics)).then(response => {
				BX.SidePanel.Instance.open(response.data.link, {
					requestMethod: 'post',
					requestParams: response.data
				});
				this.hideLoader();
			});
		}
		openPostSlider() {
			this.showLoader();
			const analytics = this.analytics.openPostSlider || {};
			main_core.ajax.runAction('intranet.controlbutton.getPostLink', this.getAjaxConfig(analytics)).then(response => {
				BX.SidePanel.Instance.open(response.data.link, {
					requestMethod: 'post',
					requestParams: {
						POST_TITLE: response.data.title,
						POST_MESSAGE: response.data.message,
						destTo: response.data.destTo
					},
					data: {
						sliderId: this.sliderId
					}
				});
				this.hideLoader();
			});
		}
		getAjaxConfig(analytics) {
			const config = {
				data: {
					entityType: this.entityType,
					entityId: this.entityId,
					entityData: this.entityData
				}
			};
			if (main_core.Type.isPlainObject(analytics) && main_core.Type.isStringFilled(analytics.event) && main_core.Type.isStringFilled(analytics.tool)) {
				config.analytics = analytics;
			} else {
				config.analyticsLabel = this.analyticsLabel;
			}
			return config;
		}
		showHintPopup(message) {
			if (!message) {
				return;
			}
			new main_popup.Popup(`inviteHint${main_core.Text.getRandom(8)}`, this.button, {
				content: message,
				zIndex: 15000,
				angle: true,
				offsetTop: 0,
				offsetLeft: 50,
				closeIcon: false,
				autoHide: true,
				darkMode: true,
				overlay: false,
				maxWidth: 400,
				events: {
					onAfterPopupShow() {
						setTimeout(() => {
							this.close();
						}, 5000);
					}
				}
			}).show();
		}
	}

	exports.ControlButton = ControlButton;

})(this.BX.Intranet = this.BX.Intranet || {}, BX, BX.Main, BX.Messenger.v2.Lib);
//# sourceMappingURL=control-button.bundle.js.map
