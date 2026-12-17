/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, main_popup, ui_iconSet_api_core, ui_iconSet_outline, ui_system_skeleton) {
	'use strict';

	const POPUP_WIDTH = 600;
	class InvitationPopupShell {
		#popup = null;
		#content;
		constructor(options, onClose) {
			this.#content = main_core.Tag.render`
			<div class="intranet-invitation-popup-shell__content">
				${this.#renderLoadingContent(options)}
			</div>
		`;
			this.#popup = main_popup.PopupManager.create(null, undefined, {
				content: this.#content,
				width: POPUP_WIDTH,
				padding: 0,
				contentPadding: 0,
				borderRadius: '20px',
				contentBorderRadius: '20px',
				closeIcon: true,
				closeByEsc: true,
				autoHide: false,
				cacheable: false,
				overlay: true,
				focusTrap: {
					initialFocus: 'container',
					restoreFocus: main_core.Type.isDomNode(options.bindElement) ? options.bindElement : true,
					looped: true,
					isolateOutside: true,
					preventScroll: true
				},
				ariaLabel: message('INTRANET_INVITATION_POPUP_LOADING_TITLE'),
				role: 'dialog',
				className: 'intranet-invitation-popup-shell',
				compatibleMode: false,
				events: {
					onClose,
					onDestroy: onClose
				}
			});
			this.#renderCloseIcon();
		}
		show() {
			this.#popup?.show();
			this.#renderCloseIcon();
		}
		close() {
			this.#popup?.destroy();
			this.#popup = null;
		}
		focus() {
			this.#popup?.getFocusTrap()?.focusContainer();
		}
		setContent(content) {
			this.#popup?.setContent(content);
			this.#content = content;
			const popupContainer = this.#popup?.getPopupContainer();
			if (popupContainer) {
				main_core.Dom.addClass(popupContainer, '--content-ready');
			}
			this.#recenter();
			this.focus();
		}
		showError() {
			this.setContent(main_core.Tag.render`
			<div class="intranet-invitation-popup-shell__state" role="alert" data-testid="intranet-invitation-popup-shell">
				<div class="intranet-invitation-popup-shell__title">
					${message('INTRANET_INVITATION_POPUP_LOADING_TITLE')}
				</div>
				<div class="intranet-invitation-popup-shell__text">
					${message('INTRANET_INVITATION_POPUP_LOAD_ERROR')}
				</div>
			</div>
		`);
		}
		isConnected() {
			return this.#popup?.isShown() === true && this.#popup?.isDestroyed() !== true;
		}
		recenter() {
			this.#recenter();
		}
		#renderLoadingContent(options) {
			const skeleton = main_core.Tag.render`
			<div class="intranet-invitation-popup-shell__skeleton --${options.variant}" aria-hidden="true"></div>
		`;
			void ui_system_skeleton.renderSkeleton('/bitrix/js/intranet/invitation-popup/src/skeleton.html', skeleton).catch(() => {});
			return main_core.Tag.render`
			<div
				class="intranet-invitation-popup-shell__loading --${options.variant}"
				role="status"
				aria-label="${message('INTRANET_INVITATION_POPUP_LOADING_TEXT')}"
				aria-busy="true"
				data-testid="intranet-invitation-popup-shell"
			>
				${skeleton}
			</div>
		`;
		}
		#recenter() {
			this.#popup?.adjustPosition?.({
				forceBindPosition: true
			});
			const schedule = window.requestAnimationFrame ?? (callback => window.setTimeout(callback, 0));
			schedule(() => {
				this.#popup?.adjustPosition?.({
					forceBindPosition: true
				});
			});
		}
		#renderCloseIcon() {
			const closeButton = this.#popup?.getPopupContainer()?.querySelector('.popup-window-close-icon');
			if (!main_core.Type.isElementNode(closeButton)) {
				return;
			}
			main_core.Dom.clean(closeButton);
			new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.CROSS_M,
				size: 24,
				color: 'var(--ui-color-base-4)'
			}).renderTo(closeButton);
		}
	}
	function message(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}

	const InvitationPopupVariant = {
		Link: 'link',
		Contact: 'contact'
	};
	const OperationStatus = {
		Success: 'success',
		NoChange: 'nochange',
		Rejected: 'rejected',
		Unknown: 'unknown'
	};
	const INVITATION_POPUP_VARIANTS = new Set(Object.values(InvitationPopupVariant));

	const SAFE_CONTEXT_KEYS = ['openingId'];
	function sanitizeOptions(options) {
		const source = options.source;
		const departmentIds = sanitizeDepartmentIds(options.departmentIds);
		const safeContext = sanitizeFlatContext(options.context);
		const context = {
			...safeContext,
			source,
			departmentIds,
			selector: sanitizeNamedObject(options.selector, ['id', 'role']),
			entity: sanitizeNamedObject(options.entity, ['type', 'id'])
		};
		return {
			variant: options.variant,
			source,
			departmentIds,
			context,
			legacyFallback: main_core.Type.isFunction(options.legacyFallback) ? options.legacyFallback : undefined,
			bindElement: main_core.Type.isDomNode(options.bindElement) ? options.bindElement : undefined
		};
	}
	function createOpeningId() {
		return `invitation-popup-${Date.now()}-${main_core.Text.getRandom(6)}`;
	}
	function sanitizeDepartmentIds(value) {
		if (!main_core.Type.isArray(value)) {
			return [];
		}
		const ids = value.map(id => Number(id)).filter(id => Number.isInteger(id) && id > 0);
		return [...new Set(ids)];
	}
	function sanitizeNamedObject(value, safeKeys) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const result = {};
		const source = value;
		safeKeys.forEach(key => {
			if (main_core.Type.isStringFilled(source[key]) || main_core.Type.isNumber(source[key])) {
				result[key] = String(source[key]).slice(0, 64);
			}
		});
		return Object.keys(result).length > 0 ? result : null;
	}
	function sanitizeFlatContext(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return {};
		}
		const result = {};
		const source = value;
		SAFE_CONTEXT_KEYS.forEach(key => {
			if (main_core.Type.isStringFilled(source[key])) {
				result[key] = String(source[key]).slice(0, 64);
			}
		});
		return result;
	}

	let activePopup = null;
	class InvitationPopup extends main_core_events.EventEmitter {
		static Event = {
			OperationComplete: 'onOperationComplete',
			Close: 'onClose'
		};
		openingId;
		#options;
		#shell = null;
		#application = null;
		#closed = false;
		#shown = false;
		#implementationInvoked = false;
		#completionTasks = null;
		constructor(options) {
			super();
			if (!main_core.Type.isPlainObject(options) || !INVITATION_POPUP_VARIANTS.has(options.variant)) {
				throw new TypeError('InvitationPopup: options.variant must be "link" or "contact".');
			}
			if (!main_core.Type.isString(options.source)) {
				throw new TypeError('InvitationPopup: options.source must be a string.');
			}
			this.#options = sanitizeOptions(options);
			this.openingId = createOpeningId();
			this.setEventNamespace(`BX.Intranet.Invitation.Popup.${this.openingId}`);
			this.#options.context.openingId = this.openingId;
		}
		show() {
			if (this.#closed) {
				return;
			}
			if (this.#shown) {
				this.focus();
				return;
			}
			this.#shown = true;
			if (!main_core.Extension.getSettings('intranet.invitation-popup').get('enabled', false)) {
				const legacyFallback = this.#options.legacyFallback;
				this.close();
				legacyFallback?.();
				return;
			}
			if (activePopup && activePopup !== this && !activePopup.isClosed()) {
				activePopup.close();
			}
			this.#shell = new InvitationPopupShell(this.#options, () => this.close());
			setActivePopup(this);
			this.#shell.show();
			void this.#loadContent();
		}
		close(reason = 'close') {
			if (this.#closed) {
				return;
			}
			this.#closed = true;
			try {
				this.#destroyContent();
			} finally {
				try {
					this.#shell?.close();
				} finally {
					this.#shell = null;
					if (activePopup === this) {
						activePopup = null;
					}
					try {
						this.emit(InvitationPopup.Event.Close, new main_core_events.BaseEvent({
							data: {
								reason
							}
						}));
					} finally {
						this.unsubscribeAll();
					}
				}
			}
		}
		isClosed() {
			return this.#closed;
		}
		focus() {
			this.#shell?.focus();
		}
		deferCompletion(task) {
			if (!this.#closed && this.#completionTasks !== null) {
				this.#completionTasks.push(task.catch(() => {}));
			}
		}
		async #emitOperationComplete(data) {
			if (this.#closed) {
				return;
			}
			const tasks = [];
			this.#completionTasks = tasks;
			try {
				this.emit(InvitationPopup.Event.OperationComplete, new main_core_events.BaseEvent({
					data
				}));
			} finally {
				this.#completionTasks = null;
			}
			await Promise.all(tasks);
		}
		async #loadContent() {
			try {
				const extension = await main_core.Runtime.loadExtension('intranet.invitation-popup.internal.application.content');
				if (this.isClosed()) {
					return;
				}
				const Application = resolveApplicationConstructor(extension);
				if (!Application) {
					this.#runLegacyFallbackBeforeHandover();
					return;
				}
				const shell = this.#shell;
				if (shell === null) {
					return;
				}
				const popup = {
					openingId: this.openingId,
					close: reason => this.close(reason),
					isClosed: () => this.isClosed(),
					emitOperationComplete: data => this.#emitOperationComplete(data)
				};
				this.#implementationInvoked = true;
				this.#application = new Application({
					popup,
					options: this.#options,
					shell
				});
				this.#application.render();
			} catch {
				if (this.isClosed()) {
					return;
				}
				if (!this.#implementationInvoked) {
					this.#runLegacyFallbackBeforeHandover();
					return;
				}
				this.#shell?.showError();
			}
		}
		#destroyContent() {
			const application = this.#application;
			this.#application = null;
			if (application) {
				application.destroy();
			}
		}
		#runLegacyFallbackBeforeHandover() {
			if (this.isClosed() || this.#implementationInvoked) {
				return;
			}
			if (main_core.Type.isFunction(this.#options.legacyFallback)) {
				const legacyFallback = this.#options.legacyFallback;
				this.close();
				legacyFallback();
				return;
			}
			this.#shell?.showError();
		}
	}
	function resolveApplicationConstructor(extension) {
		const Application = main_core.Type.isPlainObject(extension) ? extension.InvitationPopupApplication : null;
		return isApplicationConstructor(Application) ? Application : null;
	}
	function isApplicationConstructor(value) {
		return main_core.Type.isFunction(value);
	}
	function setActivePopup(popup) {
		activePopup = popup;
	}

	exports.InvitationPopup = InvitationPopup;
	exports.InvitationPopupVariant = InvitationPopupVariant;
	exports.OperationStatus = OperationStatus;

})(this.BX.Intranet = this.BX.Intranet || {}, BX, BX.Event, BX.Main, BX.UI.IconSet, window, BX.UI.System);
//# sourceMappingURL=invitation-popup.bundle.js.map
