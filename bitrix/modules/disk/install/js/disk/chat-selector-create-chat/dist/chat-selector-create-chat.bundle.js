/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core, ui_entitySelector, disk_compactChatCreation) {
	'use strict';

	const RECENT_ENTITY = 'im-recent-v2';
	const CHAT_ENTITY_TYPE = 'im-chat';
	const ACTION_TEST_ID = 'disk-chat-selector-create-chat-button';
	const ACTION_PHRASE = 'DISK_CHAT_SELECTOR_CREATE_CHAT';
	const UNAVAILABLE_WARNING = 'disk.chat-selector-create-chat: the chat creation action is unavailable';

	const SLIDER_OPEN = 'SidePanel.Slider:onOpen';
	const SLIDER_CLOSE_COMPLETE = 'SidePanel.Slider:onCloseComplete';
	const SLIDER_DESTROY = 'SidePanel.Slider:onDestroy';
	class ChatSelectorCreateChat {
		#dialog;
		#createChat;
		#onCreatedChat;
		#disposed = false;
		#generation = null;
		#activation = null;
		#claim = null;
		#button = null;
		#footer = null;
		constructor(dialog, options) {
			this.#dialog = dialog;
			this.#createChat = main_core.Type.isFunction(options.createChat) ? options.createChat : null;
			this.#onCreatedChat = main_core.Type.isFunction(options.onCreatedChat) ? options.onCreatedChat : null;
			dialog.subscribe('onShow', this.#handleShow);
			dialog.subscribe('onHide', this.#handleHide);
			dialog.subscribe('onDestroy', this.#handleDestroy);
			dialog.subscribe('Item:onBeforeSelect', this.#handleBeforeSelect);
			if (dialog.isOpen()) {
				this.#startGeneration();
			}
		}
		dispose() {
			this.#release();
		}
		#release() {
			if (this.#disposed) {
				return;
			}
			this.#disposed = true;
			this.#endGeneration(true);
			if (this.#isDialogAlive()) {
				this.#dialog.unsubscribe('onShow', this.#handleShow);
				this.#dialog.unsubscribe('onHide', this.#handleHide);
				this.#dialog.unsubscribe('onDestroy', this.#handleDestroy);
				this.#dialog.unsubscribe('Item:onBeforeSelect', this.#handleBeforeSelect);
			}
			if (this.#button) {
				main_core.Event.unbind(this.#button, 'click', this.#handleClick);
			}
		}
		#handleShow = () => {
			if (!this.#generation) {
				this.#startGeneration();
			}
		};
		#handleHide = () => {
			this.#endGeneration(false);
		};
		#handleDestroy = () => {
			this.#endGeneration(false);
			this.#release();
		};
		#handleBeforeSelect = event => {
			if (this.#claim) {
				event.preventDefault();
			}
		};
		#startGeneration() {
			if (this.#disposed) {
				return;
			}
			const generation = {
				alive: true
			};
			this.#generation = generation;
			this.#removeAction();
			disk_compactChatCreation.checkCompactChatCreationAvailability().then(availability => {
				if (availability === disk_compactChatCreation.CompactChatCreationAvailability.available && this.#isLive(generation)) {
					this.#showAction();
				}
			}).catch(() => {});
		}
		#endGeneration(keepForeignFreeze) {
			const generation = this.#generation;
			if (!generation) {
				return;
			}
			generation.alive = false;
			this.#generation = null;
			const activation = this.#activation;
			this.#activation = null;
			if (activation?.descriptor) {
				this.#closeDescriptor(activation.descriptor);
			}
			this.#releaseClaim(keepForeignFreeze);
			this.#setBusy(false);
			this.#removeAction();
		}
		#isLive(generation) {
			return generation.alive && this.#generation === generation && !this.#disposed && this.#isDialogAlive();
		}
		#isDialogAlive() {
			return Object.getPrototypeOf(this.#dialog) !== null && this.#dialog.destroyed !== true;
		}
		#handleClick = () => {
			const generation = this.#generation;
			if (!generation || !this.#isLive(generation) || this.#activation || !this.#footer) {
				return;
			}
			const activation = {
				generation,
				descriptor: null
			};
			this.#activation = activation;
			this.#setBusy(true);
			this.#takeClaim();
			const options = {
				onCreate: chat => this.#handleCreate(activation, chat),
				onCancel: () => this.#handleCancel(activation)
			};
			if (this.#createChat) {
				options.createChat = this.#createChat;
			}
			const opening = new Promise(resolve => {
				resolve(disk_compactChatCreation.openCompactChatCreation(options));
			});
			opening.then(descriptor => {
				if (this.#activation === activation && this.#isLive(generation)) {
					activation.descriptor = descriptor;
				} else if (!generation.alive) {
					this.#closeDescriptor(descriptor);
				}
			}).catch(() => this.#handleOpenFailure(activation));
		};
		#finishActivation(activation) {
			if (this.#activation !== activation || !this.#isLive(activation.generation)) {
				return false;
			}
			this.#activation = null;
			this.#setBusy(false);
			return true;
		}
		#handleCreate(activation, chat) {
			if (!this.#finishActivation(activation)) {
				return;
			}
			this.#releaseClaim(true);
			if (!this.#isValidChat(chat)) {
				this.#removeAction();
				return;
			}
			this.#onCreatedChat?.({
				dialogId: chat.dialogId,
				chatId: chat.chatId
			});
			const item = this.#dialog.getItem({
				id: chat.dialogId,
				entityId: RECENT_ENTITY
			}) ?? this.#dialog.addItem({
				id: chat.dialogId,
				entityId: RECENT_ENTITY,
				entityType: CHAT_ENTITY_TYPE,
				customData: {
					id: chat.chatId
				}
			});
			if (item.isSelected()) {
				item.deselect();
			}
			item.select();
		}
		#isValidChat(chat) {
			const chatId = chat?.chatId;
			return Number.isInteger(chatId) && chatId > 0 && chat.dialogId === `chat${chatId}`;
		}
		#handleCancel(activation) {
			if (!this.#finishActivation(activation)) {
				return;
			}
			this.#releaseClaim(true, true);
			if (this.#button?.isConnected) {
				this.#button.focus();
			} else {
				this.#dialog.focusSearch();
			}
		}
		#handleOpenFailure(activation) {
			if (!this.#finishActivation(activation)) {
				return;
			}
			this.#releaseClaim(true);
			this.#removeAction();
			this.#dialog.focusSearch();
			console.warn(UNAVAILABLE_WARNING);
		}
		#closeDescriptor(descriptor) {
			try {
				descriptor.close().catch(() => {});
			} catch {
			}
		}
		#takeClaim() {
			if (this.#claim) {
				this.#claim.releasePending = false;
				return;
			}
			const dialog = this.#dialog;
			const frozenByOther = dialog.isFrozen();
			if (frozenByOther) {
				dialog.unfreeze();
			}
			this.#claim = {
				autoHide: dialog.isAutoHide(),
				hideByEsc: dialog.shouldHideByEsc(),
				frozenByOther,
				sliders: new Set(),
				escPressed: false,
				releasePending: false
			};
			dialog.setAutoHide(false);
			dialog.setHideByEsc(false);
			dialog.freeze();
			const emitter = this.#getTopEmitter();
			emitter?.subscribe(SLIDER_OPEN, this.#handleSliderOpen);
			emitter?.subscribe(SLIDER_CLOSE_COMPLETE, this.#handleSliderClose);
			emitter?.subscribe(SLIDER_DESTROY, this.#handleSliderClose);
			const document = this.#getDocument();
			main_core.Event.bind(document, 'keydown', this.#handleKeyDown, true);
			main_core.Event.bind(document, 'keyup', this.#handleKeyUp, true);
			main_core.Event.bind(document.defaultView ?? window, 'blur', this.#handleWindowBlur);
		}
		#releaseClaim(keepForeignFreeze, afterEsc = false) {
			const claim = this.#claim;
			if (!claim) {
				return;
			}
			if (afterEsc && claim.escPressed && this.#generation) {
				claim.releasePending = true;
				return;
			}
			this.#claim = null;
			const emitter = this.#getTopEmitter();
			emitter?.unsubscribe(SLIDER_OPEN, this.#handleSliderOpen);
			emitter?.unsubscribe(SLIDER_CLOSE_COMPLETE, this.#handleSliderClose);
			emitter?.unsubscribe(SLIDER_DESTROY, this.#handleSliderClose);
			const document = this.#getDocument();
			main_core.Event.unbind(document, 'keydown', this.#handleKeyDown, true);
			main_core.Event.unbind(document, 'keyup', this.#handleKeyUp, true);
			main_core.Event.unbind(document.defaultView ?? window, 'blur', this.#handleWindowBlur);
			if (!this.#isDialogAlive()) {
				return;
			}
			const dialog = this.#dialog;
			dialog.unfreeze();
			dialog.setAutoHide(claim.autoHide);
			dialog.setHideByEsc(claim.hideByEsc);
			const frozenByOther = claim.frozenByOther || claim.sliders.size > 0;
			if (keepForeignFreeze && frozenByOther) {
				dialog.freeze();
			}
		}
		#releasePendingClaim(claim) {
			if (this.#claim === claim && claim.releasePending) {
				this.#releaseClaim(true);
			}
		}
		#handleKeyDown = event => {
			if (this.#claim && event.key === 'Escape') {
				this.#claim.escPressed = true;
			}
		};
		#handleKeyUp = event => {
			const claim = this.#claim;
			if (!claim || event.key !== 'Escape') {
				return;
			}
			claim.escPressed = false;
			if (claim.releasePending) {
				setTimeout(() => this.#releasePendingClaim(claim), 0);
			}
		};
		#handleWindowBlur = () => {
			const claim = this.#claim;
			if (claim) {
				claim.escPressed = false;
				this.#releasePendingClaim(claim);
			}
		};
		#handleSliderOpen = event => {
			const slider = this.#getSlider(event);
			if (this.#claim && slider && !this.#isDialogInSlider(slider)) {
				this.#claim.sliders.add(slider);
			}
		};
		#handleSliderClose = event => {
			const claim = this.#claim;
			if (!claim) {
				return;
			}
			const slider = this.#getSlider(event);
			if (slider) {
				claim.sliders.delete(slider);
			}
			const topWindow = this.#getTopWindow();
			queueMicrotask(() => {
				topWindow.setTimeout(() => this.#repairClaim(claim), 0);
			});
		};
		#repairClaim(claim) {
			const generation = this.#generation;
			if (this.#claim !== claim || !generation || !this.#isLive(generation) || this.#dialog.isFrozen()) {
				return;
			}
			this.#claim.frozenByOther = false;
			this.#dialog.freeze();
		}
		#getSlider(event) {
			const [sliderEvent] = event?.getData?.() ?? [];
			return sliderEvent?.getSlider?.() ?? null;
		}
		#isDialogInSlider(slider) {
			const container = this.#dialog.getContainer();
			const frameWindow = slider.getFrameWindow?.();
			if (frameWindow) {
				return frameWindow.document.contains(container);
			}
			return Boolean(slider.getContainer?.()?.contains(container));
		}
		#getTopWindow() {
			return window.top ?? window;
		}
		#getTopEmitter() {
			return this.#getTopWindow().BX?.Event?.EventEmitter ?? null;
		}
		#getDocument() {
			return this.#dialog.getContainer().ownerDocument;
		}
		#showAction() {
			const dialog = this.#dialog;
			if (!dialog.isOpen() || dialog.getFooter() !== null) {
				return;
			}
			this.#button ??= this.#renderButton();
			this.#footer = dialog.setFooter(this.#button);
		}
		#removeAction() {
			const footer = this.#footer;
			this.#footer = null;
			if (footer && this.#isDialogAlive() && this.#dialog.getFooter() === footer) {
				this.#dialog.setFooter(null);
			}
		}
		#renderButton() {
			const button = main_core.Tag.render`
			<button
				type="button"
				class="ui-selector-footer-link ui-selector-footer-link-add"
				data-testid="${ACTION_TEST_ID}"
			>${main_core.Text.encode(main_core.Loc.getMessage(ACTION_PHRASE) ?? '')}</button>
		`;
			main_core.Event.bind(button, 'click', this.#handleClick);
			return button;
		}
		#setBusy(busy) {
			if (!this.#button) {
				return;
			}
			if (busy) {
				this.#button.setAttribute('aria-busy', 'true');
				this.#button.setAttribute('aria-disabled', 'true');
			} else {
				this.#button.removeAttribute('aria-busy');
				this.#button.removeAttribute('aria-disabled');
			}
		}
	}
	function attachChatCreation(dialog, options) {
		if (options?.allowCreateChat !== true || !(dialog instanceof ui_entitySelector.Dialog)) {
			return null;
		}
		return new ChatSelectorCreateChat(dialog, options);
	}

	exports.attachChatCreation = attachChatCreation;

})(this.BX.Disk.ChatSelectorCreateChat = this.BX.Disk.ChatSelectorCreateChat || {}, BX, BX.UI.EntitySelector, BX.Disk.CompactChatCreation);
//# sourceMappingURL=chat-selector-create-chat.bundle.js.map
