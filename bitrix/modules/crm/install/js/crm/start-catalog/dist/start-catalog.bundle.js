/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
(function (exports, main_core, main_core_events, main_loader, ui_a11y, ui_buttons, ui_iconSet_api_core) {
	'use strict';

	const LOADER_SIZE = 60;
	class FormLayer extends main_core_events.EventEmitter {
		#layer = null;
		#content = null;
		#opener = null;
		#loader = null;
		#focusTrap = null;
		constructor() {
			super();
			this.setEventNamespace('BX.Crm.StartCatalog.FormLayer');
		}
		isOpen() {
			return this.#layer !== null;
		}
		open(opener = null) {
			if (this.#layer !== null) {
				return;
			}
			const content = main_core.Tag.render`<div class="crm-start-catalog-layer__content --waiting"></div>`;
			const layer = this.#render(content);
			this.#opener = opener ?? FormLayer.#getFocusedElement();
			this.#content = content;
			this.#layer = layer;
			main_core.Dom.style(layer, 'minHeight', `${document.documentElement.scrollHeight}px`);
			main_core.Dom.style(layer, 'paddingTop', `calc(var(--ui-space-inset-3xl) + ${window.scrollY}px)`);
			main_core.Dom.append(layer, document.body);
			main_core.ZIndexManager.register(layer);
			this.#focusTrap = new ui_a11y.FocusTrap(layer, {
				initialFocus: '.crm-start-catalog-layer__close',
				preventScroll: true,
				isolateOutside: true,
				restoreFocus: false
			});
			this.#focusTrap.activate();
			this.#focusTrap.setPreventScroll(false);
			main_core.Event.bind(document, 'keydown', this.#handleKeyDown);
			this.#showLoader(content);
		}
		renderEmbed(html) {
			const content = this.#prepareContent();
			if (content === null) {
				return Promise.resolve();
			}
			content.append(document.createRange().createContextualFragment(html));
			return Promise.resolve();
		}
		renderError(message, url = null) {
			const content = this.#prepareContent();
			if (content === null) {
				return;
			}
			main_core.Dom.append(FormLayer.#renderError(message, url), content);
		}
		close() {
			const layer = this.#layer;
			if (layer === null) {
				return;
			}
			main_core.Event.unbind(document, 'keydown', this.#handleKeyDown);
			this.#destroyLoader();
			this.#focusTrap?.destroy();
			this.#focusTrap = null;
			main_core.ZIndexManager.unregister(layer);
			main_core.Dom.remove(layer);
			const opener = this.#opener;
			this.#layer = null;
			this.#content = null;
			this.#opener = null;
			opener?.focus();
			this.emit('onClose');
		}
		#render(content) {
			const layer = main_core.Tag.render`
			<div
				class="crm-start-catalog-layer --ui-context-content-light"
				role="dialog"
				aria-modal="true"
				aria-label="${main_core.Text.encode(main_core.Loc.getMessage('CRM_START_CATALOG_LAYER_TITLE') ?? '')}"
				data-testid="crm-start-catalog-layer"
			>
				<div class="crm-start-catalog-layer__frame">
					${this.#renderCloseButton()}
					${content}
				</div>
			</div>
		`;
			main_core.Event.bind(layer, 'click', event => {
				if (event.target === layer) {
					this.close();
				}
			});
			return layer;
		}
		#renderCloseButton() {
			const closeText = main_core.Loc.getMessage('CRM_START_CATALOG_LAYER_CLOSE') ?? '';
			return new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.PLAIN_NO_ACCENT,
				size: ui_buttons.ButtonSize.MEDIUM,
				icon: ui_iconSet_api_core.Outline.CROSS_L,
				className: 'crm-start-catalog-layer__close',
				props: {
					'aria-label': closeText,
					title: closeText,
					'data-testid': 'crm-start-catalog-layer-close'
				},
				onclick: () => {
					this.close();
				}
			}).render();
		}
		static #renderError(message, url) {
			return main_core.Tag.render`
			<div class="crm-start-catalog-layer__error" data-testid="crm-start-catalog-layer-error">
				<div class="crm-start-catalog-layer__error-text">${main_core.Text.encode(message)}</div>
				${main_core.Type.isStringFilled(url) ? FormLayer.#renderErrorLink(url) : ''}
			</div>
		`;
		}
		static #renderErrorLink(url) {
			return new ui_buttons.Button({
				useAirDesign: true,
				style: ui_buttons.AirButtonStyle.OUTLINE_NO_ACCENT,
				size: ui_buttons.ButtonSize.MEDIUM,
				text: main_core.Loc.getMessage('CRM_START_CATALOG_LAYER_ERROR_LINK') ?? '',
				link: url
			}).render();
		}
		static #getFocusedElement() {
			const focused = document.activeElement;
			return main_core.Type.isElementNode(focused) ? focused : null;
		}
		#prepareContent() {
			const content = this.#content;
			if (content === null) {
				return null;
			}
			this.#destroyLoader();
			main_core.Dom.removeClass(content, '--waiting');
			main_core.Dom.clean(content);
			return content;
		}
		#showLoader(content) {
			this.#loader = new main_loader.Loader({
				size: LOADER_SIZE,
				target: content
			});
			void this.#loader.show();
		}
		#destroyLoader() {
			this.#loader?.destroy();
			this.#loader = null;
		}
		#handleKeyDown = event => {
			if (event.key === 'Escape') {
				this.close();
			}
		};
	}

	const ACTION = 'crm.api.startCatalog.getFormEmbed';
	class FormEmbedService {
		async get(entityTypeId, context = {}) {
			let answer = {};
			try {
				answer = await main_core.ajax.runAction(ACTION, {
					data: {
						entityTypeId,
						context
					}
				});
			} catch (reason) {
				return Promise.reject(toFailure(reason));
			}
			const ticket = answer.data?.ticket;
			return {
				html: answer.data?.html ?? '',
				ticket: main_core.Type.isStringFilled(ticket) ? ticket : '',
				formId: main_core.Text.toInteger(answer.data?.formId)
			};
		}
	}
	const toFailure = reason => {
		const error = reason?.errors?.[0];
		const message = main_core.Type.isStringFilled(error?.message) ? error.message : main_core.Loc.getMessage('CRM_START_CATALOG_FORM_EMBED_FAILED') ?? '';
		return {
			message,
			url: main_core.Type.isStringFilled(error?.customData?.url) ? error.customData.url : null
		};
	};

	const FORM_INIT_EVENT$2 = 'b24:form:init';
	const FORM_SENT_EVENT$1 = 'b24:form:send:success';
	const FORM_FAILED_EVENT = 'b24:form:send:error';
	const SENDING_CHECK_INTERVAL = 1000;
	const LATE_INIT_TIMEOUT = 60000;
	class FormInstance {
		#formId;
		#form = null;
		#isReleased = false;
		#finishSending = null;
		#sendingCheck = null;
		#lateInitTimeout = null;
		static attach(formId) {
			return new FormInstance(formId);
		}
		constructor(formId) {
			this.#formId = formId;
			main_core.Event.bind(window, FORM_INIT_EVENT$2, this.#handleInit);
			main_core.Event.bind(window, FORM_SENT_EVENT$1, this.#handleSent);
			main_core.Event.bind(window, FORM_FAILED_EVENT, this.#handleFailed);
		}
		release() {
			if (this.#isReleased) {
				return null;
			}
			this.#isReleased = true;
			const form = this.#form;
			if (form === null) {
				this.#unbindSending();
				this.#lateInitTimeout = setTimeout(() => this.#unbindInit(), LATE_INIT_TIMEOUT);
				return null;
			}
			this.#unbindInit();
			if (form.loading !== true) {
				this.#unbindSending();
				FormInstance.#destroy(form);
				return null;
			}
			return new Promise(resolve => {
				this.#finishSending = () => {
					this.#finishSending = null;
					clearInterval(this.#sendingCheck ?? undefined);
					this.#sendingCheck = null;
					this.#unbindSending();
					void Promise.resolve().then(() => {
						FormInstance.#destroy(form);
						resolve();
					});
				};
				this.#sendingCheck = setInterval(() => {
					if (form.loading !== true) {
						this.#finishSending?.();
					}
				}, SENDING_CHECK_INTERVAL);
			});
		}
		#handleInit = event => {
			const form = event.detail?.object;
			if (!main_core.Type.isObject(form) || main_core.Text.toInteger(form.identification?.id) !== this.#formId) {
				return;
			}
			const node = form.node;
			if (this.#isReleased) {
				if (main_core.Type.isElementNode(node) && !node.isConnected) {
					clearTimeout(this.#lateInitTimeout ?? undefined);
					this.#lateInitTimeout = null;
					this.#unbindInit();
					setTimeout(() => FormInstance.#destroy(form), 0);
				}
				return;
			}
			if (this.#form === null && !(main_core.Type.isElementNode(node) && !node.isConnected)) {
				this.#form = form;
			}
		};
		#handleSent = event => {
			const detail = event.detail;
			if (this.#form === null || detail?.object !== this.#form) {
				return;
			}
			const response = detail?.data;
			if (main_core.Type.isObject(response) && response.pay !== true && main_core.Type.isStringFilled(response.redirect?.url)) {
				response.redirect = {
					...response.redirect,
					url: ''
				};
			}
			this.#finishSending?.();
		};
		#handleFailed = event => {
			if (this.#form !== null && event.detail?.object === this.#form) {
				this.#finishSending?.();
			}
		};
		#unbindInit() {
			main_core.Event.unbind(window, FORM_INIT_EVENT$2, this.#handleInit);
		}
		#unbindSending() {
			main_core.Event.unbind(window, FORM_SENT_EVENT$1, this.#handleSent);
			main_core.Event.unbind(window, FORM_FAILED_EVENT, this.#handleFailed);
		}
		static #destroy(form) {
			if (!main_core.Type.isFunction(form.destroy)) {
				return;
			}
			try {
				form.destroy();
			} catch {
			}
		}
	}

	const FORM_INIT_EVENT$1 = 'b24:form:init';
	const TICKET_PROPERTY = 'crmStartCatalogTicket';
	class FormTicket {
		static attach(formId, ticket) {
			const listener = event => {
				const form = event.detail?.object;
				if (!main_core.Type.isObject(form) || !main_core.Type.isFunction(form.setProperty) || main_core.Text.toInteger(form.identification?.id) !== formId) {
					return;
				}
				form.setProperty(TICKET_PROPERTY, ticket);
			};
			main_core.Event.bind(window, FORM_INIT_EVENT$1, listener);
			return () => {
				main_core.Event.unbind(window, FORM_INIT_EVENT$1, listener);
			};
		}
	}

	const FORM_INIT_EVENT = 'b24:form:init';
	const FORM_SENT_EVENT = 'b24:form:send:success';
	class SubmittedItem {
		#stopWatch = null;
		track(formId) {
			this.stop();
			return new Promise(resolve => {
				let form = null;
				let sentSuccessfully = false;
				let isWatching = true;
				let isListening = true;
				let isSettled = false;
				const settleWhenDone = () => {
					if (isSettled || isWatching || isListening) {
						return;
					}
					isSettled = true;
					resolve(sentSuccessfully);
				};
				const handleInit = event => {
					const candidate = event.detail?.object;
					if (form !== null || !main_core.Type.isObject(candidate) || main_core.Text.toInteger(candidate.identification?.id) !== formId) {
						return;
					}
					const node = candidate.node;
					if (main_core.Type.isElementNode(node) && !node.isConnected) {
						return;
					}
					form = candidate;
				};
				const handleSuccess = event => {
					if (form !== null && event.detail?.object === form) {
						sentSuccessfully = true;
					}
				};
				const stopListening = () => {
					main_core.Event.unbind(window, FORM_INIT_EVENT, handleInit);
					main_core.Event.unbind(window, FORM_SENT_EVENT, handleSuccess);
					isListening = false;
					settleWhenDone();
				};
				const stopWatch = whenSent => {
					isWatching = false;
					main_core.Event.unbind(window, FORM_INIT_EVENT, handleInit);
					if (whenSent === null) {
						stopListening();
					} else {
						void whenSent.finally(stopListening);
					}
				};
				this.#stopWatch = stopWatch;
				main_core.Event.bind(window, FORM_INIT_EVENT, handleInit);
				main_core.Event.bind(window, FORM_SENT_EVENT, handleSuccess);
			});
		}
		stop(whenSent = null) {
			const stopWatch = this.#stopWatch;
			this.#stopWatch = null;
			stopWatch?.(whenSent);
		}
	}

	class OpenForm {
		#surface;
		#service;
		#submittedItem;
		#refresh;
		#generation = 0;
		#opening = null;
		#detachTicket = null;
		#formInstance = null;
		constructor(surface, service = new FormEmbedService(), submittedItem = new SubmittedItem(), refresh = null) {
			this.#surface = surface;
			this.#service = service;
			this.#submittedItem = submittedItem;
			this.#refresh = refresh;
			this.#surface.subscribe('onClose', () => this.#handleClose());
		}
		async execute(entityTypeId, opener = null, context = {}) {
			if (this.#surface.isOpen()) {
				return;
			}
			this.#generation += 1;
			const generation = this.#generation;
			const opening = {
				entityTypeId,
				context,
				watching: Promise.resolve(false)
			};
			this.#opening = opening;
			this.#surface.open(opener);
			try {
				const embed = await this.#service.get(entityTypeId, context);
				if (!this.#isCurrent(generation)) {
					return;
				}
				this.#attachTicket(embed.formId, embed.ticket);
				opening.watching = this.#submittedItem.track(embed.formId);
				await this.#surface.renderEmbed(embed.html);
			} catch (reason) {
				if (!this.#isCurrent(generation)) {
					return;
				}
				const failure = reason;
				this.#surface.renderError(OpenForm.#getMessage(failure), failure?.url ?? OpenForm.#getRowUrl(opener));
			}
		}
		#isCurrent(generation) {
			return generation === this.#generation && this.#surface.isOpen();
		}
		#attachTicket(formId, ticket) {
			this.#detachTicket?.();
			this.#detachTicket = formId > 0 && main_core.Type.isStringFilled(ticket) ? FormTicket.attach(formId, ticket) : null;
			this.#formInstance?.release();
			this.#formInstance = formId > 0 ? FormInstance.attach(formId) : null;
		}
		#handleClose() {
			const opening = this.#opening;
			this.#opening = null;
			this.#generation += 1;
			this.#detachTicket?.();
			this.#detachTicket = null;
			const whenSent = this.#formInstance?.release() ?? null;
			this.#formInstance = null;
			this.#submittedItem.stop(whenSent);
			if (opening !== null) {
				void this.#refreshAfterClose(opening);
			}
		}
		async #refreshAfterClose(opening) {
			const sentSuccessfully = await opening.watching;
			if (sentSuccessfully) {
				this.#refresh?.execute(opening.entityTypeId, opening.context);
			}
		}
		static #getMessage(failure) {
			return main_core.Type.isStringFilled(failure?.message) ? failure.message : main_core.Loc.getMessage('CRM_START_CATALOG_FORM_EMBED_FAILED') ?? '';
		}
		static #getRowUrl(opener) {
			const url = opener?.getAttribute('href');
			return main_core.Type.isStringFilled(url) ? url : null;
		}
	}

	const GRID_ID_PREFIX = 'crm-type-item-list-';
	const GRID_MANAGER_PREFIX = 'main_grid_';
	class RefreshSurface {
		#reloadPage;
		constructor(reloadPage = () => window.location.reload()) {
			this.#reloadPage = reloadPage;
		}
		execute(entityTypeId, context) {
			if (RefreshSurface.#refreshBoard(entityTypeId) || RefreshSurface.#reloadLists(entityTypeId)) {
				return;
			}
			if (Object.keys(context).length > 0) {
				this.#reloadPage();
			}
		}
		static #refreshBoard(entityTypeId) {
			const board = main_core.Reflection.getClass('BX.CRM.Kanban.Grid')?.getInstance?.() ?? null;
			if (board === null || !main_core.Type.isFunction(board.reload) || main_core.Text.toInteger(board.getData?.().entityTypeInt) !== entityTypeId) {
				return false;
			}
			board.reload();
			return true;
		}
		static #reloadLists(entityTypeId) {
			const manager = main_core.Reflection.getClass('BX.Main.gridManager');
			const registered = main_core.Type.isArray(manager?.data) ? manager.data : [];
			const own = registered.filter(registration => {
				return RefreshSurface.#belongsToType(registration?.id, entityTypeId);
			});
			own.forEach(registration => registration.instance?.reload?.());
			return own.length > 0;
		}
		static #belongsToType(gridId, entityTypeId) {
			if (!main_core.Type.isStringFilled(gridId)) {
				return false;
			}
			const own = `${GRID_ID_PREFIX}${entityTypeId}`;
			const id = gridId.replace(GRID_MANAGER_PREFIX, '');
			if (!id.startsWith(own)) {
				return false;
			}
			const rest = id.slice(own.length);
			return rest === '' || !/^\d/.test(rest);
		}
	}

	const ENTITY_TYPE_ATTRIBUTE = 'data-crm-start-catalog-entity-type-id';
	const FORM_ATTRIBUTE = 'data-crm-start-catalog-form-id';
	const CONTEXT_ATTRIBUTE = 'data-crm-start-catalog-context';
	class StartCatalog {
		static #handler = null;
		static #openForm = null;
		static bind(openForm = null) {
			if (openForm !== null) {
				StartCatalog.#openForm = openForm;
			}
			if (StartCatalog.#handler !== null) {
				return;
			}
			StartCatalog.#handler = event => {
				const row = StartCatalog.#findRow(event);
				if (row === null || !main_core.Type.isStringFilled(row.getAttribute(FORM_ATTRIBUTE))) {
					return;
				}
				event.preventDefault();
				void StartCatalog.open(main_core.Text.toInteger(row.getAttribute(ENTITY_TYPE_ATTRIBUTE)), row, StartCatalog.#readContext(row));
			};
			main_core.Event.bind(document, 'click', StartCatalog.#handler);
		}
		static open(entityTypeId, opener = null, context = {}) {
			return StartCatalog.#getOpenForm().execute(entityTypeId, opener, context);
		}
		static unbind() {
			StartCatalog.#openForm = null;
			if (StartCatalog.#handler === null) {
				return;
			}
			main_core.Event.unbind(document, 'click', StartCatalog.#handler);
			StartCatalog.#handler = null;
		}
		static #getOpenForm() {
			StartCatalog.#openForm ??= new OpenForm(new FormLayer(), new FormEmbedService(), new SubmittedItem(), new RefreshSurface());
			return StartCatalog.#openForm;
		}
		static #readContext(row) {
			const value = row.getAttribute(CONTEXT_ATTRIBUTE);
			if (!main_core.Type.isStringFilled(value)) {
				return {};
			}
			let context = null;
			try {
				context = JSON.parse(value);
			} catch {
				return {};
			}
			return main_core.Type.isPlainObject(context) ? context : {};
		}
		static #findRow(event) {
			if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
				return null;
			}
			const target = event.target;
			return main_core.Type.isElementNode(target) ? target.closest(`[${ENTITY_TYPE_ATTRIBUTE}]`) : null;
		}
	}
	const open = (entityTypeId, opener = null, context = {}) => {
		return StartCatalog.open(entityTypeId, opener, context);
	};

	StartCatalog.bind();

	exports.StartCatalog = StartCatalog;
	exports.open = open;

})(this.BX.Crm.StartCatalog = this.BX.Crm.StartCatalog || {}, BX, BX.Event, BX, BX.UI.Accessibility, BX.UI, BX.UI.IconSet);
//# sourceMappingURL=start-catalog.bundle.js.map
