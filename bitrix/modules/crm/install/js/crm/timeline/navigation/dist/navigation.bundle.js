/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
this.BX.Crm.Timeline = this.BX.Crm.Timeline || {};
(function (exports, ui_vue3, main_core, ui_a11y, ui_iconSet_api_vue, ui_system_chip_vue, ui_vue3_components_button, ui_iconSet_outline, ui_entitySelector, ui_buttons) {
	'use strict';

	const TypeMode = Object.freeze({
		Only: 'only',
		Except: 'except'
	});
	const UUID_V4 = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
	function createViewId() {
		const bytes = new Uint8Array(16);
		if (main_core.Type.isFunction(globalThis.crypto?.getRandomValues)) {
			globalThis.crypto.getRandomValues(bytes);
		} else {
			const seed = main_core.Text.getRandom(32);
			for (let index = 0; index < bytes.length; index++) {
				bytes[index] = (seed.codePointAt(index) ?? 0) ^ (seed.codePointAt(index + bytes.length) ?? 0);
			}
		}
		bytes[6] = bytes[6] & 0x0F | 0x40;
		bytes[8] = bytes[8] & 0x3F | 0x80;
		const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
		return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
	}
	function createSnapshot(owner, scopeId, viewId, native = null) {
		return {
			schemaVersion: 2,
			viewId,
			scopeId,
			owner: {
				...owner
			},
			native: {
				fields: {
					...native?.fields
				},
				find: String(native?.find ?? ''),
				preset: {
					id: main_core.Type.isNil(native?.preset?.id) ? null : String(native.preset.id),
					fingerprint: native?.preset?.fingerprint ?? null
				}
			},
			crm: {
				typeMode: TypeMode.Only,
				typeKeys: [],
				typeIdentities: {}
			}
		};
	}
	function validateSnapshot(value, expected = null) {
		if (!main_core.Type.isPlainObject(value)) {
			return false;
		}
		const snapshot = value;
		const keys = Object.keys(snapshot).sort().join(',');
		if (keys !== 'crm,native,owner,schemaVersion,scopeId,viewId' || snapshot.schemaVersion !== 2) {
			return false;
		}
		if (!UUID_V4.test(snapshot.viewId) || !main_core.Type.isStringFilled(snapshot.scopeId)) {
			return false;
		}
		if (!snapshot.owner || !Number.isInteger(snapshot.owner.entityTypeId) || snapshot.owner.entityTypeId <= 0 || !Number.isInteger(snapshot.owner.entityId) || snapshot.owner.entityId <= 0 || !Number.isInteger(snapshot.owner.categoryId) || snapshot.owner.categoryId < 0 || !snapshot.native || !main_core.Type.isPlainObject(snapshot.native.fields) || !main_core.Type.isString(snapshot.native.find) || snapshot.native.find.length > 255 || !snapshot.native.preset || !snapshot.crm || !Object.values(TypeMode).includes(snapshot.crm.typeMode) || !Array.isArray(snapshot.crm.typeKeys) || !main_core.Type.isPlainObject(snapshot.crm.typeIdentities) || snapshot.crm.typeKeys.length > 2048 || new Set(snapshot.crm.typeKeys).size !== snapshot.crm.typeKeys.length || snapshot.crm.typeKeys.some(key => !main_core.Type.isString(key) || key.length === 0 || key.length > 256)) {
			return false;
		}
		const selected = new Set(snapshot.crm.typeKeys);
		if (Object.entries(snapshot.crm.typeIdentities).some(([key, identity]) => key === 'technical' || !selected.has(key) || !main_core.Type.isStringFilled(identity) || identity.length > 4096)) {
			return false;
		}
		return !expected || (!expected.viewId || expected.viewId === snapshot.viewId) && (!expected.scopeId || expected.scopeId === snapshot.scopeId) && (!expected.owner || expected.owner.entityTypeId === snapshot.owner.entityTypeId && expected.owner.entityId === snapshot.owner.entityId && expected.owner.categoryId === snapshot.owner.categoryId);
	}
	function serializeSnapshot(snapshot) {
		if (!validateSnapshot(snapshot)) {
			throw new TypeError('Invalid timeline navigation snapshot');
		}
		const serialized = JSON.stringify(snapshot);
		if (new TextEncoder().encode(serialized).length > 65536) {
			throw new RangeError('Timeline navigation snapshot is too large');
		}
		return serialized;
	}
	function restoreSnapshot(serialized, expected) {
		try {
			const value = JSON.parse(serialized ?? 'null');
			return validateSnapshot(value, expected) ? value : null;
		} catch {
			return null;
		}
	}

	const TYPE_ENTITY_ID = 'crm-timeline-navigation-type';
	const TECHNICAL_ITEM_ID = 'technical';
	const RETRY_ITEM_ID = 'retry';
	const RETRY_ITEM_CLASS = 'crm-timeline-navigation-types-picker__retry-item';
	const TYPES_PICKER_POPUP_CLASS = 'crm-timeline-navigation-types-picker';
	const PICKER_HEADER_CLASS = 'crm-timeline-navigation-picker-header';
	const PICKER_WIDTH = 310;
	const PICKER_VIEWPORT_GAP = 12;
	class TypeSelector {
		#dialog = null;
		#options;
		#syncing = false;
		#rows = [];
		#rowKeys = new Map();
		#selected = [];
		#technicalPresent = false;
		#mode = TypeMode.Only;
		#modeButtons = [];
		#loading = false;
		#error = null;
		#contentSignature = '';
		#opening = false;
		#dialogShown = false;
		#pendingArrowDown = false;
		#earlyKeyDownBound = false;
		#renderObserver = null;
		#scrollContent = null;
		#scrollMutationObserver = null;
		#scrollResizeObserver = null;
		#scrollFrame = null;
		#pendingContentFit = false;
		#contentFitReady = false;
		#expectedContentItemTestIds = new Set();
		#resizeBound = false;
		#viewportResizeObserver = null;
		#lastViewportWidth = null;
		#lastDialogWidth = null;
		#lastDialogMaxHeight = null;
		constructor(options) {
			this.#options = options;
		}
		setState({
			rows,
			selected,
			technicalPresent,
			typeMode,
			loading,
			error
		}) {
			const normalizedMode = typeMode === TypeMode.Except ? TypeMode.Except : TypeMode.Only;
			this.#rows = rows;
			this.#selected = [...selected];
			this.#technicalPresent = technicalPresent;
			this.#mode = normalizedMode;
			this.#loading = loading;
			this.#error = error;
			const signature = JSON.stringify({
				rows: rows.map(row => [row.key, row.icon, this.#keys(row)]),
				technicalPresent,
				error: Boolean(error)
			});
			const contentChanged = signature !== this.#contentSignature;
			if (this.#dialog && contentChanged) {
				this.#pendingContentFit = this.#dialog.isOpen();
				this.#contentFitReady = false;
				this.#rebuildItems();
			}
			this.#contentSignature = signature;
			this.#sync();
			this.#paintMode();
			this.#updateLoader();
			this.#flushPendingArrowDown();
		}
		toggle(targetNode) {
			const dialog = this.#getDialog(targetNode);
			if (dialog.isOpen()) {
				this.#resetPendingNavigation();
				dialog.hide();
				return false;
			}
			dialog.setTargetNode(targetNode);
			this.#fitDialogToViewport();
			this.#bindResize();
			this.#opening = true;
			this.#dialogShown = false;
			this.#bindEarlyKeyDown();
			dialog.show();
			this.#sync();
			this.#updateLoader();
			this.#flushPendingArrowDown();
			return true;
		}
		hide() {
			this.#resetPendingNavigation();
			this.#dialog?.hide();
		}
		isOpen() {
			return this.#dialog?.isOpen() === true;
		}
		destroy() {
			this.#resetPendingNavigation();
			this.#stopObservingScroll();
			this.#unbindResize();
			this.#dialog?.destroy();
			this.#dialog = null;
		}
		#getDialog(targetNode) {
			if (this.#dialog) {
				return this.#dialog;
			}
			this.#dialog = new ui_entitySelector.Dialog({
				targetNode,
				multiple: true,
				enableSearch: false,
				showAvatars: true,
				hideOnSelect: false,
				hideOnDeselect: false,
				dropdownMode: true,
				header: this.#buildHeaderNode(),
				headerOptions: {
					containerClass: PICKER_HEADER_CLASS
				},
				offsetTop: 0,
				compactView: true,
				width: PICKER_WIDTH,
				ariaLabel: main_core.Loc.getMessage('CRM_TIMELINE_NAV_TYPES_ARIA_DIALOG'),
				popupOptions: {
					className: TYPES_PICKER_POPUP_CLASS,
					events: {
						onBeforeAdjustPosition: event => this.#handleBeforeAdjustPosition(event)
					}
				},
				entities: [{
					id: TYPE_ENTITY_ID
				}],
				items: this.#buildItems(),
				events: {
					onShow: () => {
						this.#opening = false;
						this.#dialogShown = true;
						this.#unbindEarlyKeyDown();
						this.#observeScroll();
						this.#bindResize();
						this.#fitDialogToViewport();
						this.#flushPendingArrowDown();
					},
					'Item:onSelect': event => this.#handleSelect(event),
					'Item:onDeselect': event => this.#handleDeselect(event),
					onHide: () => {
						this.#resetPendingNavigation();
						this.#stopObservingScroll();
						this.#unbindResize();
						this.#options.onHide?.();
					}
				}
			});
			this.#decorateRetryItem();
			return this.#dialog;
		}
		#handleBeforeAdjustPosition(event) {
			const viewportWidth = document.documentElement.clientWidth;
			const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
			const scrollLeft = window.pageXOffset;
			const scrollTop = window.pageYOffset;
			const dialogWidth = this.#dialog.getWidth();
			const popupHeight = this.#dialog.getPopup().getPopupContainer().offsetHeight;
			const minLeft = scrollLeft + PICKER_VIEWPORT_GAP;
			const maxLeft = scrollLeft + viewportWidth - PICKER_VIEWPORT_GAP - dialogWidth;
			const minTop = scrollTop + PICKER_VIEWPORT_GAP;
			const maxTop = Math.max(minTop, scrollTop + viewportHeight - PICKER_VIEWPORT_GAP - popupHeight);

			event.left = Math.min(Math.max(event.left, minLeft), maxLeft);
			event.top = Math.min(Math.max(event.top, minTop), maxTop);
		}
		#handleResize = () => {
			this.#fitDialogToViewport();
		};
		#fitDialogToViewport(forceAdjust = false) {
			if (!this.#dialog) {
				return;
			}
			const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
			const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
			const availableWidth = Math.max(1, viewportWidth - PICKER_VIEWPORT_GAP * 2);
			const dialogWidth = Math.min(PICKER_WIDTH, availableWidth);
			const dialogNode = this.#dialog.getContainer();
			const popupNode = this.#dialog.getPopup().getPopupContainer();
			const popupChromeHeight = Math.max(0, popupNode.offsetHeight - dialogNode.offsetHeight);
			const dialogMaxHeight = Math.max(1, viewportHeight - PICKER_VIEWPORT_GAP * 2 - popupChromeHeight);
			let layoutChanged = false;
			if (this.#lastDialogMaxHeight !== dialogMaxHeight) {
				main_core.Dom.style(dialogNode, '--crm-timeline-navigation-types-dialog-max-height', `${dialogMaxHeight}px`);
				this.#lastDialogMaxHeight = dialogMaxHeight;
				layoutChanged = true;
			}
			if (this.#lastViewportWidth !== viewportWidth || this.#lastDialogWidth !== dialogWidth) {
				this.#lastViewportWidth = viewportWidth;
				this.#lastDialogWidth = dialogWidth;
				this.#dialog.setWidth(dialogWidth);
				layoutChanged = true;
			}
			if (layoutChanged || forceAdjust) {
				this.#dialog.adjustPosition();
			}
		}
		#bindResize() {
			if (this.#resizeBound) {
				return;
			}
			main_core.Event.bind(window, 'resize', this.#handleResize);
			if (main_core.Type.isFunction(window.ResizeObserver)) {
				this.#viewportResizeObserver = new ResizeObserver(this.#handleResize);
				this.#viewportResizeObserver.observe(document.documentElement);
			}
			this.#resizeBound = true;
		}
		#unbindResize() {
			if (!this.#resizeBound) {
				return;
			}
			main_core.Event.unbind(window, 'resize', this.#handleResize);
			this.#viewportResizeObserver?.disconnect();
			this.#viewportResizeObserver = null;
			this.#lastViewportWidth = null;
			this.#lastDialogWidth = null;
			this.#lastDialogMaxHeight = null;
			this.#resizeBound = false;
		}
		#buildHeaderNode() {
			const onlyText = main_core.Loc.getMessage('CRM_TIMELINE_NAV_TYPES_ALL');
			const exceptText = main_core.Loc.getMessage('CRM_TIMELINE_NAV_TYPES_MODE_EXCEPT');
			this.#modeButtons = [{
				mode: TypeMode.Only,
				button: this.#buildModeButton(TypeMode.Only, onlyText, 'right')
			}, {
				mode: TypeMode.Except,
				button: this.#buildModeButton(TypeMode.Except, exceptText, 'left')
			}];
			this.#paintMode();
			const segment = main_core.Tag.render`
			<div
				class="crm-tl-nav-picker-mode__segment"
				role="radiogroup"
				aria-label="${onlyText} / ${exceptText}"
			></div>
		`;
			this.#modeButtons.forEach(({
				button
			}) => main_core.Dom.append(button.render(), segment));
			return main_core.Tag.render`<div class="crm-tl-nav-picker-mode">${segment}</div>`;
		}
		#buildModeButton(mode, text, joinedSide) {
			return new ui_buttons.Button({
				text,
				useAirDesign: true,
				size: ui_buttons.ButtonSize.SMALL,
				style: ui_buttons.AirButtonStyle.OUTLINE_NO_ACCENT,
				noCaps: true,
				removeRightCorners: joinedSide === 'right',
				removeLeftCorners: joinedSide === 'left',
				props: {
					type: 'button',
					role: 'radio'
				},
				onclick: () => this.#handleModeClick(mode)
			});
		}
		#paintMode() {
			this.#modeButtons.forEach(({
				mode,
				button
			}) => {
				const checked = mode === this.#mode;
				button.setStyle(checked ? ui_buttons.AirButtonStyle.SELECTION : ui_buttons.AirButtonStyle.OUTLINE_NO_ACCENT);
				main_core.Dom.attr(button.getContainer(), 'aria-checked', checked ? 'true' : 'false');
			});
		}
		#handleModeClick(mode) {
			if (mode !== this.#mode) {
				this.#options.onModeChange?.(mode);
			}
		}
		#handleEarlyKeyDown = event => {
			if (event.key !== 'ArrowDown' || this.#dialogShown || !this.#opening && !this.isOpen() || event.metaKey || event.ctrlKey || event.altKey) {
				return;
			}
			this.#pendingArrowDown = true;
			event.preventDefault();
		};
		#bindEarlyKeyDown() {
			if (this.#earlyKeyDownBound) {
				return;
			}
			main_core.Event.bind(document, 'keydown', this.#handleEarlyKeyDown, true);
			this.#earlyKeyDownBound = true;
		}
		#unbindEarlyKeyDown() {
			if (!this.#earlyKeyDownBound) {
				return;
			}
			main_core.Event.unbind(document, 'keydown', this.#handleEarlyKeyDown, true);
			this.#earlyKeyDownBound = false;
		}
		#resetPendingNavigation() {
			this.#opening = false;
			this.#dialogShown = false;
			this.#pendingArrowDown = false;
			this.#unbindEarlyKeyDown();
			this.#stopObservingRenderedItems();
		}
		#flushPendingArrowDown() {
			if (!this.#pendingArrowDown || !this.#dialogShown || !this.isOpen()) {
				return;
			}
			const itemNode = this.#dialog.focusOnFirstNode();
			const container = itemNode?.getOuterContainer();
			if (!container?.isConnected) {
				this.#observeRenderedItems();
				return;
			}
			this.#stopObservingRenderedItems();
			container.tabIndex = 0;
			container.focus();
			this.#pendingArrowDown = false;
		}
		#observeRenderedItems() {
			if (this.#renderObserver || !this.#dialog) {
				return;
			}
			this.#renderObserver = new MutationObserver(() => this.#flushPendingArrowDown());
			this.#renderObserver.observe(this.#dialog.getContainer(), {
				childList: true,
				subtree: true
			});
		}
		#stopObservingRenderedItems() {
			this.#renderObserver?.disconnect();
			this.#renderObserver = null;
		}
		#handleScroll = () => {
			this.#updateScrollFades();
		};
		#observeScroll() {
			const content = this.#dialog?.getContainer().querySelector('.ui-selector-tab-content-active');
			if (!content) {
				this.#scheduleScrollFades();
				return;
			}
			if (content === this.#scrollContent) {
				this.#scheduleScrollFades();
				return;
			}
			this.#stopObservingScroll();
			this.#scrollContent = content;
			main_core.Event.bind(content, 'scroll', this.#handleScroll);
			this.#scrollMutationObserver = new MutationObserver(records => {
				if (this.#pendingContentFit && this.#hasExpectedRenderedContent(records)) {
					this.#contentFitReady = true;
				}
				this.#scheduleScrollFades();
			});
			this.#scrollMutationObserver.observe(content, {
				childList: true,
				subtree: true
			});
			if (main_core.Type.isFunction(window.ResizeObserver)) {
				this.#scrollResizeObserver = new ResizeObserver(() => this.#scheduleScrollFades());
				this.#scrollResizeObserver.observe(content);
			}
			this.#scheduleScrollFades();
		}
		#scheduleScrollFades() {
			if (this.#scrollFrame !== null) {
				return;
			}
			this.#scrollFrame = requestAnimationFrame(() => {
				this.#scrollFrame = null;
				if (!this.#scrollContent) {
					this.#observeScroll();
					return;
				}
				if (this.#contentFitReady) {
					this.#pendingContentFit = false;
					this.#contentFitReady = false;
					this.#expectedContentItemTestIds.clear();
					if (this.isOpen()) {
						this.#fitDialogToViewport(true);
					}
				}
				this.#updateScrollFades();
			});
		}
		#updateScrollFades() {
			if (!this.#scrollContent) {
				return;
			}
			const content = this.#scrollContent;
			const {
				scrollTop,
				scrollHeight,
				clientHeight,
				parentElement: viewport
			} = content;
			const canScrollUp = scrollTop > 1;
			const canScrollDown = scrollTop + clientHeight < scrollHeight - 1;
			(canScrollUp ? main_core.Dom.addClass : main_core.Dom.removeClass)(content, '--scroll-fade-top');
			(canScrollDown ? main_core.Dom.addClass : main_core.Dom.removeClass)(content, '--scroll-fade-bottom');
			(canScrollUp ? main_core.Dom.addClass : main_core.Dom.removeClass)(viewport, '--scroll-shadow-top');
			(canScrollDown ? main_core.Dom.addClass : main_core.Dom.removeClass)(viewport, '--scroll-shadow-bottom');
		}
		#stopObservingScroll() {
			if (this.#scrollContent) {
				main_core.Event.unbind(this.#scrollContent, 'scroll', this.#handleScroll);
				main_core.Dom.removeClass(this.#scrollContent, '--scroll-fade-top');
				main_core.Dom.removeClass(this.#scrollContent, '--scroll-fade-bottom');
				main_core.Dom.removeClass(this.#scrollContent.parentElement, '--scroll-shadow-top');
				main_core.Dom.removeClass(this.#scrollContent.parentElement, '--scroll-shadow-bottom');
			}
			this.#scrollMutationObserver?.disconnect();
			this.#scrollResizeObserver?.disconnect();
			if (this.#scrollFrame !== null) {
				cancelAnimationFrame(this.#scrollFrame);
			}
			this.#scrollContent = null;
			this.#scrollMutationObserver = null;
			this.#scrollResizeObserver = null;
			this.#scrollFrame = null;
			this.#pendingContentFit = false;
			this.#contentFitReady = false;
			this.#expectedContentItemTestIds.clear();
		}
		#rebuildItems() {
			const items = this.#buildItems();
			this.#expectedContentItemTestIds = this.#pendingContentFit ? new Set(items.map(item => `ui-selector-item-${TYPE_ENTITY_ID}-${item.id}`)) : new Set();
			this.#syncing = true;
			this.#dialog.removeItems();
			items.forEach(item => this.#dialog.addItem(item));
			this.#decorateRetryItem();
			this.#syncing = false;
			if (this.#pendingContentFit && this.#expectedContentItemTestIds.size === 0) {
				this.#contentFitReady = true;
			}
			this.#scheduleScrollFades();
		}
		#decorateRetryItem() {
			const retryItem = this.#dialog.getItem({
				id: RETRY_ITEM_ID,
				entityId: TYPE_ENTITY_ID
			});
			retryItem?.getNodes().forEach(node => {
				main_core.Dom.addClass(node.getOuterContainer(), RETRY_ITEM_CLASS);
			});
		}
		#hasExpectedRenderedContent(records) {
			const itemSelector = '[data-testid^="ui-selector-item-"].ui-selector-item-box';
			const hasAddedItem = records.some(record => [...record.addedNodes].some(node => node.nodeType === Node.ELEMENT_NODE && (node.matches(itemSelector) || node.querySelector(itemSelector))));
			if (!hasAddedItem) {
				return false;
			}
			const renderedItemTestIds = new Set([...this.#scrollContent.querySelectorAll(itemSelector)].map(item => item.dataset.testid));
			return renderedItemTestIds.size === this.#expectedContentItemTestIds.size && [...this.#expectedContentItemTestIds].every(testId => renderedItemTestIds.has(testId));
		}
		#buildItems() {
			this.#rowKeys = new Map();
			if (this.#error) {
				return [{
					id: RETRY_ITEM_ID,
					entityId: TYPE_ENTITY_ID,
					title: main_core.Loc.getMessage('CRM_TIMELINE_NAV_ERROR'),
					subtitle: main_core.Loc.getMessage('CRM_TIMELINE_NAV_RETRY'),
					link: '',
					tabs: 'recents',
					avatarOptions: {
						icon: 'o-refresh'
					}
				}];
			}
			const items = this.#rows.map((row, index) => {
				this.#rowKeys.set(row.key, this.#keys(row));
				return {
					id: row.key,
					entityId: TYPE_ENTITY_ID,
					title: row.title,
					link: '',
					sort: index,
					tabs: 'recents',
					avatarOptions: row.icon ? {
						icon: row.icon
					} : undefined
				};
			});
			if (this.#technicalPresent || this.#selected.includes(TECHNICAL_ITEM_ID)) {
				items.push({
					id: TECHNICAL_ITEM_ID,
					entityId: TYPE_ENTITY_ID,
					title: main_core.Loc.getMessage('CRM_TIMELINE_NAV_TECHNICAL'),
					link: '',
					sort: 1000,
					tabs: 'recents',
					avatarOptions: {
						icon: 'o-info-circle'
					}
				});
			}
			return items;
		}
		#keys(row) {
			return [row.key];
		}
		#sync() {
			if (!this.#dialog) {
				return;
			}
			this.#syncing = true;
			this.#dialog.getItems().forEach(item => {
				const id = String(item.getId());
				if (id === RETRY_ITEM_ID) {
					return;
				}
				const selected = id === TECHNICAL_ITEM_ID ? this.#selected.includes(TECHNICAL_ITEM_ID) : (this.#rowKeys.get(id) ?? []).every(key => this.#selected.includes(key));
				if (selected && !item.isSelected()) {
					item.select();
				} else if (!selected && item.isSelected()) {
					item.deselect();
				}
			});
			this.#syncing = false;
		}
		#updateLoader() {
			if (!this.#dialog) {
				return;
			}
			if (this.#loading && !this.#error) {
				this.#dialog.getLoader().setOptions({
					size: 40
				});
				this.#dialog.showLoader();
			} else {
				this.#dialog.hideLoader();
			}
			this.#scheduleScrollFades();
		}
		#handleSelect(event) {
			if (this.#syncing) {
				return;
			}
			const item = event.getData().item;
			const id = String(item.getId());
			if (id === RETRY_ITEM_ID) {
				this.#syncing = true;
				item.deselect();
				this.#syncing = false;
				this.#options.onRetry?.();
				return;
			}
			if (id === TECHNICAL_ITEM_ID) {
				const selected = new Set(this.#selected);
				selected.add(TECHNICAL_ITEM_ID);
				this.#selected = [...selected];
				this.#options.onChange?.(this.#selected);
				return;
			}
			const selected = new Set(this.#selected);
			(this.#rowKeys.get(id) ?? []).forEach(key => selected.add(key));
			this.#selected = [...selected];
			this.#options.onChange?.(this.#selected);
		}
		#handleDeselect(event) {
			if (this.#syncing) {
				return;
			}
			const id = String(event.getData().item.getId());
			if (id === TECHNICAL_ITEM_ID) {
				this.#selected = this.#selected.filter(key => key !== TECHNICAL_ITEM_ID);
				this.#options.onChange?.(this.#selected);
				return;
			}
			const removed = new Set(this.#rowKeys.get(id) ?? []);
			this.#selected = this.#selected.filter(key => !removed.has(key));
			this.#options.onChange?.(this.#selected);
		}
	}

	class StockFilter {
		#filterId;
		#filter = null;
		constructor(filterId) {
			this.#filterId = filterId;
		}
		destroy() {
			this.#filter = null;
		}
		#getFilter() {
			this.#filter ??= BX.Main?.filterManager?.getById?.(this.#filterId) ?? null;
			return this.#filter;
		}
		restoreLocal(snapshot) {
			const filter = this.#getFilter();
			if (!filter) {
				return;
			}
			const fields = {
				...snapshot.native?.fields,
				FIND: snapshot.native?.find ?? ''
			};
			filter.getApi().setFields(fields);
			const input = filter.getSearch?.().getInput?.();
			if (input) {
				input.value = snapshot.native?.find ?? '';
			}
		}
		captureNative() {
			const filter = this.#getFilter();
			const rawFields = filter?.getFilterFieldsValues?.() ?? {};
			const fields = Object.fromEntries(Object.entries(rawFields).filter(([key]) => this.#isAllowedField(key)));
			const find = String(rawFields.FIND ?? filter?.getSearch?.().getInput?.().value ?? '');
			return {
				fields,
				find,
				preset: {
					id: null,
					fingerprint: null
				}
			};
		}
		#isAllowedField(field) {
			return ['ENTRY_CATEGORY_ID', 'AUTHOR_ID', 'CLIENT', 'ACTIVITY'].includes(field) || /^CREATED(?:_|$)/.test(field);
		}
		applyNativeChange(patch) {
			const filter = this.#getFilter();
			if (!filter) {
				return Promise.reject(new Error('Timeline stock filter is not ready'));
			}
			filter.getPopup();
			const native = this.captureNative();
			const fields = {
				...native.fields,
				...patch.fields
			};
			const find = patch.find === undefined ? native.find : String(patch.find);
			Object.keys(fields).forEach(key => fields[key] === undefined && delete fields[key]);
			const input = filter.getSearch?.().getInput?.();
			if (input) {
				input.value = find;
			}
			const appliedFields = {
				...fields,
				FIND: find
			};
			const api = filter.getApi();
			api.setFields(appliedFields);
			api.setFilter({
				preset_id: 'tmp_filter',
				checkFields: false
			});
			return Promise.resolve();
		}
		toggle(bindNode) {
			const filter = this.#getFilter();
			if (!filter || !bindNode) {
				return false;
			}
			const popup = filter.getPopup();
			if (popup.isShown()) {
				filter.closePopup();
				return false;
			}
			if (popup.bindElement !== bindNode) {
				popup.setBindElement(bindNode);
			}
			popup.adjustPosition({
				forceBindPosition: true
			});
			filter.showPopup();
			return true;
		}
	}

	const SEARCH_APPLY_DELAY = 350;
	const SearchField = {
		name: 'CrmTimelineNavigationSearchField',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			modelValue: {
				type: String,
				default: ''
			},
			loading: {
				type: Boolean,
				default: false
			}
		},
		emits: ['apply', 'clear'],
		data() {
			return {
				value: this.modelValue,
				composing: false,
				applyTimer: null,
				appliedValue: this.normalize(this.modelValue)
			};
		},
		watch: {
			modelValue(value) {
				if (!this.composing) {
					this.cancelApply();
					this.value = value;
					this.appliedValue = this.normalize(value);
				}
			}
		},
		beforeUnmount() {
			this.cancelApply();
		},
		methods: {
			loc(code) {
				return main_core.Loc.getMessage(code);
			},
			normalize(value) {
				return String(value ?? '').trim();
			},
			cancelApply() {
				if (this.applyTimer !== null) {
					clearTimeout(this.applyTimer);
					this.applyTimer = null;
				}
			},
			apply() {
				this.cancelApply();
				const value = this.normalize(this.value);
				if (value === this.appliedValue) {
					return;
				}
				this.appliedValue = value;
				this.$emit('apply', value);
			},
			scheduleApply() {
				this.cancelApply();
				if (this.composing || this.normalize(this.value) === this.appliedValue) {
					return;
				}
				this.applyTimer = setTimeout(() => this.apply(), SEARCH_APPLY_DELAY);
			},
			applyInput() {
				if (this.composing) {
					return;
				}
				if (this.normalize(this.value) === '') {
					this.apply();
					return;
				}
				this.scheduleApply();
			},
			onInput(event) {
				this.value = event.target.value;
				this.applyInput();
			},
			onCompositionStart() {
				this.cancelApply();
				this.composing = true;
			},
			onCompositionEnd(event) {
				this.composing = false;
				this.value = event.target.value;
				this.applyInput();
			},
			onKeydown(event) {
				if (event.key === 'Enter' && !this.composing && !event.isComposing) {
					event.preventDefault();
					this.apply();
				}
			},
			clear() {
				this.cancelApply();
				this.value = '';
				if (this.appliedValue !== '') {
					this.appliedValue = '';
					this.$emit('clear');
				}
				this.$nextTick(() => this.$refs.input?.focus());
			}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		template: `
		<div class="crm-timeline-navigation__search">
			<input
				ref="input"
				type="search"
				:value="value"
				:placeholder="loc('CRM_TIMELINE_NAV_SEARCH_PLACEHOLDER')"
				:aria-label="loc('CRM_TIMELINE_NAV_SEARCH_ARIA_LABEL')"
				@input="onInput"
				@compositionstart="onCompositionStart"
				@compositionend="onCompositionEnd"
				@keydown="onKeydown"
			>
			<button
				v-if="value"
				type="button"
				class="crm-timeline-navigation__icon-button"
				:aria-label="loc('CRM_TIMELINE_NAV_SEARCH_CLEAR_ARIA_LABEL')"
				@click="clear"
			><BIcon :name="Outline.CROSS_M" :size="20"/></button>
			<span class="crm-timeline-navigation__field-indicator" aria-hidden="true">
				<span v-if="loading" class="crm-timeline-navigation__spinner"></span>
			</span>
		</div>
	`
	};

	const NavigationBar = {
		name: 'CrmTimelineNavigationBar',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Chip: ui_system_chip_vue.Chip,
			SearchField,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			controller: {
				type: Object,
				required: true
			}
		},
		data() {
			return {
				state: this.controller.getState(),
				stockFilter: null,
				typeSelector: null,
				typesOpen: false
			};
		},
		computed: {
			rows() {
				return this.state.catalog.done ? this.state.catalog.rows : [];
			},
			selected() {
				return this.state.snapshot.crm.typeKeys;
			},
			selectedDisplayTypes() {
				return this.selected;
			},
			typesTitle() {
				if (this.selectedDisplayTypes.length === 0) {
					return main_core.Loc.getMessage('CRM_TIMELINE_NAV_TYPES_CHIP_ALL');
				}
				const first = this.typeTitle(this.selectedDisplayTypes[0]);
				const rest = this.selectedDisplayTypes.length - 1;
				if (this.state.snapshot.crm.typeMode === TypeMode.Except) {
					return rest === 0 ? main_core.Loc.getMessage('CRM_TIMELINE_NAV_TYPES_CHIP_EXCEPT_ONE', {
						'#TYPE#': first
					}) : main_core.Loc.getMessage('CRM_TIMELINE_NAV_TYPES_CHIP_EXCEPT_MORE', {
						'#TYPE#': first,
						'#COUNT#': String(rest)
					});
				}
				return rest === 0 ? first : main_core.Loc.getMessage('CRM_TIMELINE_NAV_TYPES_CHIP_MORE', {
					'#TYPE#': first,
					'#COUNT#': String(rest)
				});
			},
			typesTitleTooltip() {
				if (this.selectedDisplayTypes.length === 0) {
					return main_core.Loc.getMessage('CRM_TIMELINE_NAV_TYPES_CHIP_TITLE');
				}
				const titles = this.selectedTypeTitles().join(', ');
				return this.state.snapshot.crm.typeMode === TypeMode.Except ? main_core.Loc.getMessage('CRM_TIMELINE_NAV_TYPES_CHIP_EXCEPT_TITLE', {
					'#TYPES#': titles
				}) : titles;
			},
			typesIcon() {
				const metadata = this.typeRows().get(this.selectedDisplayTypes[0]);
				return this.selectedDisplayTypes.length === 1 ? metadata?.icon ?? ui_iconSet_api_vue.Outline.TIMELINE : ui_iconSet_api_vue.Outline.TIMELINE;
			},
			typesClearable() {
				return this.selected.length > 0;
			},
			hasActiveConditions() {
				const {
					native,
					crm
				} = this.state.snapshot;
				const hasNativeFields = Object.values(native.fields).some(value => {
					if (Array.isArray(value)) {
						return value.length > 0;
					}
					return value !== '' && value !== null && value !== undefined && value !== false;
				});
				return native.find.trim() !== '' || hasNativeFields || crm.typeKeys.length > 0;
			},
			isHistoryEmpty() {
				return this.hasActiveConditions && !this.state.history.refreshing && !this.state.history.error && this.state.history.items.length === 0 && this.state.history.fixedItems.length === 0;
			}
		},
		mounted() {
			this.stockFilter = ui_vue3.markRaw(new StockFilter(this.state.snapshot.scopeId));
			this.typeSelector = ui_vue3.markRaw(new TypeSelector({
				onChange: typeKeys => this.controller.changeCrm({
					typeKeys,
					typeIdentities: Object.fromEntries(typeKeys.filter(key => key !== 'technical').map(key => [key, this.typeRows().get(key)?.identity ?? this.state.snapshot.crm.typeIdentities[key]]).filter(([, identity]) => Boolean(identity)))
				}),
				onModeChange: typeMode => this.controller.changeCrm({
					typeMode
				}),
				onRetry: () => this.controller.retry(),
				onHide: () => this.onTypesHide()
			}));
			this.updateTypeSelector();
			this.controller.setOnState(state => {
				this.state = {
					...state
				};
				this.updateTypeSelector();
				if (state.history.error) {
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('CRM_TIMELINE_NAV_ERROR_ARIA_STATUS'), 'assertive');
				}
			});
		},
		beforeUnmount() {
			this.typeSelector?.destroy();
			this.stockFilter?.destroy();
			this.controller.setOnState(() => {});
		},
		methods: {
			loc(code) {
				return main_core.Loc.getMessage(code);
			},
			typeRows() {
				const rows = new Map(this.state.catalog.rows.map(row => [row.key, row]));
				const selected = new Set(this.state.snapshot.crm.typeKeys);
				this.state.catalog.selectedRows.forEach(row => {
					if (!row.removeOnly || selected.has(row.key)) {
						rows.set(row.key, row);
					}
				});
				return rows;
			},
			typeTitle(key) {
				if (key === 'technical') {
					return main_core.Loc.getMessage('CRM_TIMELINE_NAV_TECHNICAL');
				}
				const metadata = this.typeRows().get(key);
				if (!metadata) {
					return key;
				}
				return metadata.title;
			},
			selectedTypeTitles() {
				const selected = new Set(this.selected);
				const ordered = this.state.catalog.rows.map(({
					key
				}) => key).filter(key => selected.has(key));
				const known = new Set(ordered);
				return [...ordered, ...this.selected.filter(key => !known.has(key))].map(key => this.typeTitle(key));
			},
			toggleTypes() {
				this.updateTypeSelector();
				const isOpen = this.typeSelector?.toggle(this.$refs.typesTrigger) === true;
				this.typesOpen = isOpen;
				if (isOpen) {
					this.controller.openCatalog();
				} else {
					this.controller.closeCatalog();
				}
			},
			onTypesHide() {
				if (!this.typesOpen) {
					return;
				}
				this.typesOpen = false;
				this.controller.closeCatalog();
				this.$nextTick(() => this.$refs.typesTrigger?.querySelector('[role="button"]')?.focus());
			},
			updateTypeSelector() {
				this.typeSelector?.setState({
					rows: this.rows,
					selected: this.selected,
					technicalPresent: this.state.catalog.technicalPresent,
					typeMode: this.state.snapshot.crm.typeMode,
					loading: !this.state.catalog.done && !this.state.catalog.error,
					error: this.state.catalog.error
				});
			},
			applySearch(value) {
				this.controller.applyNativeChange({
					find: value
				});
			},
			clearTypes() {
				this.typeSelector?.hide();
				this.controller.changeCrm({
					typeKeys: [],
					typeIdentities: {}
				});
			},
			handleTypesKeydown(event) {
				if (this.typesClearable && (event.key === 'Delete' || event.key === 'Backspace')) {
					event.preventDefault();
					this.clearTypes();
				}
			},
			openStockFilter(event) {
				this.typeSelector?.hide();
				this.stockFilter?.toggle(event.currentTarget);
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ChipDesign: ui_system_chip_vue.ChipDesign,
				ChipSize: ui_system_chip_vue.ChipSize,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		template: `
		<section
			class="crm-timeline-navigation crm-timeline-navigation__panel --v4"
			data-testid="crm-timeline-navigation"
			:aria-busy="state.history.refreshing ? 'true' : 'false'"
		>
			<div class="crm-timeline__card_icon_container crm-timeline-navigation__logo" aria-hidden="true">
				<div class="crm-timeline__card_icon"><BIcon :name="Outline.SEARCH" :size="22"/></div>
			</div>
			<div class="crm-timeline-navigation__field-v4">
				<span
					ref="typesTrigger" class="crm-timeline-navigation__type-chip"
					@keydown="handleTypesKeydown"
				>
					<Chip
						:design="ChipDesign.Tinted" :size="ChipSize.Md" :icon="typesIcon"
						:text="typesTitle" :title="typesTitleTooltip"
						:dropdown="!typesClearable" :with-clear="typesClearable"
						data-testid="crm-timeline-navigation-types"
						role="button"
						:aria-label="loc('CRM_TIMELINE_NAV_TYPES_ARIA_OPEN')"
						aria-haspopup="dialog" :aria-expanded="typesOpen ? 'true' : 'false'"
						@click="toggleTypes" @clear="clearTypes" @keydown.space.prevent="toggleTypes"
					/>
				</span>
				<SearchField
					:model-value="state.snapshot.native.find" :loading="state.history.filtering"
					@apply="applySearch" @clear="applySearch('')"
				/>
				<button
					type="button" class="crm-timeline-navigation__action --stock"
					:aria-label="loc('CRM_TIMELINE_NAV_STOCK_FILTER')" :title="loc('CRM_TIMELINE_NAV_STOCK_FILTER')"
					aria-haspopup="dialog" @click.stop="openStockFilter"
				><BIcon :name="Outline.FILTER" :size="20"/></button>
			</div>
			<div v-if="state.history.error" role="status" class="crm-timeline-navigation__state">
				{{ loc('CRM_TIMELINE_NAV_ERROR_ARIA_STATUS') }}
				<UiButton
					:size="ButtonSize.EXTRA_SMALL" :style="AirButtonStyle.TINTED"
					:text="loc('CRM_TIMELINE_NAV_RETRY')" @click="controller.retry()"
				/>
			</div>
			<p v-else-if="state.history.refreshing" role="status" class="crm-timeline-navigation__sr-only">
				{{ loc('CRM_TIMELINE_NAV_LOADING_ARIA_STATUS') }}
			</p>
			<p v-else-if="isHistoryEmpty" role="status" class="crm-timeline-navigation__state">
				{{ loc('CRM_TIMELINE_NAV_EMPTY') }}
			</p>
		</section>
	`
	};

	class NavigationApp {
		#application = null;
		constructor(controller) {
			this.#application = ui_vue3.BitrixVue.createApp({
				name: 'CrmTimelineNavigationApp',
				components: {
					NavigationBar
				},
				data() {
					return {
						controller: ui_vue3.markRaw(controller)
					};
				},
				template: '<NavigationBar :controller="controller"/>'
			});
		}
		mount(target) {
			this.#application.mount(target);
		}
		unmount() {
			this.#application.unmount();
		}
	}

	const RETRY_DELAYS = [250, 500, 1000, 2000, 4000, 8000];
	class NavigationScheduler {
		#state;
		#service;
		#history;
		#onState;
		#onNative;
		#queue = Promise.resolve();
		#pageRequested = false;
		#stopped = false;
		#catalogInFlight = false;
		#bootstrapPromise = null;
		#nativeBootstrapPending = false;
		#pendingPulls = new Map();
		#pullDrainScheduled = false;
		constructor({
			state,
			service,
			history,
			onState = () => {},
			onNative = () => {}
		}) {
			this.#state = state;
			this.#service = service;
			this.#history = history;
			this.#onState = onState;
			this.#onNative = onNative;
		}
		start() {
			this.#state.pendingRefresh = true;
			return this.#schedule();
		}
		changeConditions(snapshot) {
			this.#state.snapshot = snapshot;
			this.#state.fingerprint = null;
			this.#state.conditionsEpoch++;
			this.#state.history.cursor = null;
			this.#state.history.filtering = true;
			this.#state.pendingRefresh = true;
			this.#pageRequested = false;
			this.#notify();
			return this.#schedule();
		}
		requestPage() {
			this.#pageRequested = this.#state.history.hasMore;
			return this.#schedule().then(() => {
				if (this.#state.history.error) {
					throw this.#state.history.error;
				}
			});
		}
		getPendingPage() {
			if (!this.#state.pendingRefresh && !this.#state.history.refreshing) {
				return null;
			}
			return this.#queue.then(() => {
				if (this.#state.history.error) {
					throw this.#state.history.error;
				}
			});
		}
		onHistoryPull(action) {
			if (this.#stopped) {
				return false;
			}
			this.#state.catalog.dirty = true;
			const native = this.#state.snapshot.native;
			const crm = this.#state.snapshot.crm;
			const needsFilteredRefresh = native.find !== '' || Object.keys(native.fields).length > 0 || crm.typeKeys.length > 0;
			if (needsFilteredRefresh) {
				this.#state.historyPullSerial++;
				this.#pendingPulls.set(this.#getPullTarget(action), action);
				this.#schedulePullDrain();
			} else {
				this.#state.giveCatalogTurn = this.#state.catalog.open && !this.#catalogInFlight;
				this.#schedule();
			}
			return needsFilteredRefresh;
		}
		openCatalog() {
			this.#state.catalog.open = true;
			if ((!this.#state.catalog.done || this.#state.catalog.dirty) && !this.#catalogInFlight) {
				this.#state.giveCatalogTurn = true;
			}
			return this.#schedule();
		}
		closeCatalog() {
			this.#state.catalog.open = false;
		}
		retry() {
			this.#state.history.error = null;
			this.#state.catalog.error = null;
			if (this.#nativeBootstrapPending) {
				this.#notify();
				return this.enterNative();
			}
			this.#state.pendingRefresh = true;
			return this.#schedule();
		}
		enterNative() {
			if (this.#bootstrapPromise) {
				return this.#bootstrapPromise;
			}
			this.#nativeBootstrapPending = true;
			const generation = ++this.#state.generation;
			this.#bootstrapPromise = (async () => {
				const {
					owner,
					scopeId,
					viewId
				} = this.#state.snapshot;
				const payload = await this.#service.bootstrap({
					owner,
					scopeId,
					viewId
				});
				if (generation === this.#state.generation) {
					this.#stopped = true;
					this.#nativeBootstrapPending = false;
					this.#history.enterNativeMode(payload);
					this.#onNative(payload);
				}
				return payload;
			})().finally(() => {
				this.#bootstrapPromise = null;
			});
			return this.#bootstrapPromise;
		}
		#schedule() {
			return this.#enqueue(() => this.#drain());
		}
		#enqueue(task) {
			const result = this.#queue.then(task, task);
			this.#queue = result.catch(() => {});
			return result;
		}
		#getPullTarget(action) {
			const movedFromHistory = action?.action === 'move' && action?.params?.fromStream === 'history';
			const id = Number(movedFromHistory ? action?.params?.fromId : action?.id);
			return Number.isInteger(id) && id > 0 ? id : Symbol('invalid-pull-target');
		}
		#schedulePullDrain() {
			if (this.#pullDrainScheduled || this.#stopped) {
				return;
			}
			this.#pullDrainScheduled = true;
			this.#enqueue(() => this.#drainPulls()).finally(() => {
				this.#pullDrainScheduled = false;
				if (this.#stopped) {
					this.#pendingPulls.clear();
					return;
				}
				if (this.#pendingPulls.size > 0) {
					this.#schedulePullDrain();
				}
			}).catch(() => {});
		}
		async #drainPulls() {
			if (this.#stopped) {
				this.#pendingPulls.clear();
				return;
			}
			const pending = this.#pendingPulls.entries().next();
			if (pending.done) {
				return;
			}
			const [target, action] = pending.value;
			this.#pendingPulls.delete(target);
			try {
				await this.#reconcilePull(action);
			} catch (error) {
				this.#handlePullError(error);
			}
		}
		#handlePullError(error) {
			const code = error?.errors?.[0]?.code ?? error?.code;
			if (code === 'NAV_CURSOR_EXPIRED') {
				this.#state.pendingRefresh = true;
				this.#schedule();
				return;
			}
			this.#state.history.error = error;
			this.#notify();
		}
		async #drain() {
			let catalogTurnReserved = false;
			while (!this.#stopped && !this.#nativeBootstrapPending) {
				if (catalogTurnReserved && this.#state.giveCatalogTurn && this.#state.catalog.open) {
					catalogTurnReserved = false;
					this.#state.giveCatalogTurn = false;
					await this.#loadCatalog();
				} else if (this.#state.pendingRefresh) {
					await this.#loadHistory(false);
					this.#state.giveCatalogTurn = this.#state.catalog.open;
					catalogTurnReserved = this.#state.giveCatalogTurn;
				} else if (this.#state.giveCatalogTurn && this.#state.catalog.open) {
					this.#state.giveCatalogTurn = false;
					await this.#loadCatalog();
				} else if (this.#pageRequested) {
					this.#pageRequested = false;
					if (this.#state.history.hasMore && this.#state.history.cursor !== null) {
						await this.#loadHistory(true);
					}
				} else {
					break;
				}
			}
		}
		async #loadHistory(append) {
			const generation = this.#state.generation;
			const epoch = this.#state.conditionsEpoch;
			const pullSerial = this.#state.historyPullSerial;
			const cursor = append ? this.#state.history.cursor : null;
			this.#state.pendingRefresh = false;
			this.#state.history.refreshing = true;
			this.#notify();
			try {
				const response = await this.#withRetry(() => this.#service.loadHistory(this.#state.snapshot, cursor, 10));
				if (response.available === false) {
					await this.enterNative();
					return;
				}
				if (generation !== this.#state.generation || epoch !== this.#state.conditionsEpoch) {
					return;
				}
				if (append && pullSerial !== this.#state.historyPullSerial) {
					this.#state.pendingRefresh = true;
					return;
				}
				if (response.hasMore && (response.cursor === null || append && response.cursor === cursor)) {
					throw new Error('History page cursor did not advance');
				}
				this.#state.snapshot = response.normalizedSnapshot;
				this.#state.fingerprint = response.snapshotFingerprint;
				Object.assign(this.#state.history, {
					items: append ? [...this.#state.history.items, ...response.items] : [...response.items],
					fixedItems: Array.isArray(response.fixedItems) ? [...response.fixedItems] : this.#state.history.fixedItems,
					cursor: response.cursor,
					hasMore: response.hasMore,
					error: null
				});
				if (append) {
					this.#history.appendNavigationPage(response.items, response.cursor, response.hasMore);
				} else {
					this.#history.replaceNavigationPage(response.items, response.fixedItems, response.cursor, response.hasMore);
				}
				if (response.items.length === 0 && response.hasMore) {
					this.#pageRequested = true;
				}
				if (pullSerial !== this.#state.historyPullSerial) {
					this.#state.pendingRefresh = true;
				}
			} catch (error) {
				this.#state.history.error = error;
				throw error;
			} finally {
				this.#state.history.refreshing = false;
				if (epoch === this.#state.conditionsEpoch) {
					this.#state.history.filtering = false;
				}
				this.#notify();
			}
		}
		async #reconcilePull(action) {
			const generation = this.#state.generation;
			const epoch = this.#state.conditionsEpoch;
			const movedFromHistory = action?.action === 'move' && action?.params?.fromStream === 'history';
			const id = Number(movedFromHistory ? action?.params?.fromId : action?.id);
			if (!Number.isInteger(id) || id <= 0) {
				throw new TypeError('Invalid timeline pull item id');
			}
			let item = null;
			let fixedItem = null;
			let insertHistoryItem = false;
			if (action?.action !== 'delete' && !movedFromHistory) {
				const response = await this.#withRetry(() => this.#service.loadHistoryItem(this.#state.snapshot, id, this.#state.history.cursor));
				if (response.available === false) {
					await this.enterNative();
					return;
				}
				item = response.item;
				fixedItem = response.fixedItem;
				insertHistoryItem = response.insertHistoryItem;
			}
			if (generation !== this.#state.generation || epoch !== this.#state.conditionsEpoch) {
				return;
			}
			await this.#history.reconcileNavigationItem(id, item, fixedItem, insertHistoryItem);
			this.#state.history.items = this.#replaceStateItem(this.#state.history.items, id, item, insertHistoryItem);
			this.#state.history.fixedItems = this.#replaceStateItem(this.#state.history.fixedItems, id, fixedItem, true);
			this.#state.history.error = null;
			this.#notify();
			if (this.#state.catalog.open && !this.#catalogInFlight) {
				this.#state.giveCatalogTurn = true;
				this.#schedule();
			}
		}
		#replaceStateItem(items, id, item, insertItem) {
			const index = items.findIndex(candidate => Number(candidate?.id ?? candidate?.ID) === id);
			const result = items.filter(candidate => Number(candidate?.id ?? candidate?.ID) !== id);
			if (item !== null && index >= 0) {
				result.splice(Math.min(index, result.length), 0, item);
			} else if (item !== null && insertItem) {
				result.unshift(item);
			}
			return result;
		}
		async #loadCatalog() {
			const passSerial = this.#state.catalog.passSerial;
			this.#catalogInFlight = true;
			try {
				const response = await this.#withRetry(() => this.#service.loadCatalog(this.#state.snapshot, this.#state.catalog.cursor));
				if (response.available === false) {
					await this.enterNative();
					return;
				}
				if (passSerial !== this.#state.catalog.passSerial) {
					return;
				}
				this.#state.catalog.cursor = response.cursor;
				if (!response.done) {
					this.#state.giveCatalogTurn = this.#state.catalog.open;
					return;
				}
				if (this.#state.catalog.dirty) {
					Object.assign(this.#state.catalog, {
						dirty: false,
						cursor: null,
						done: false
					});
					this.#state.catalog.passSerial++;
					this.#state.giveCatalogTurn = this.#state.catalog.open;
					return;
				}
				Object.assign(this.#state.catalog, {
					rows: response.types,
					selectedRows: response.selectedTypes,
					technicalPresent: response.technicalPresent,
					done: true,
					error: null
				});
			} catch (error) {
				const code = error?.errors?.[0]?.code ?? error?.code;
				if (passSerial === this.#state.catalog.passSerial && this.#state.catalog.cursor !== null && ['NAV_CATALOG_EXPIRED', 'NAV_CATALOG_STALE'].includes(code)) {
					Object.assign(this.#state.catalog, {
						cursor: null,
						done: false,
						error: null
					});
					this.#state.catalog.passSerial++;
					this.#state.giveCatalogTurn = this.#state.catalog.open;
					return;
				}
				if (code === 'NAV_CATALOG_OVERFLOW') {
					this.#state.catalog.rows = [];
					this.#state.catalog.selectedRows = [];
					this.#state.catalog.technicalPresent = false;
					this.#state.catalog.done = false;
				}
				this.#state.catalog.error = error;
				throw error;
			} finally {
				this.#catalogInFlight = false;
				this.#notify();
			}
		}
		async #withRetry(operation) {
			let lastError = null;
			for (const delay of [0, ...RETRY_DELAYS]) {
				if (delay > 0) {
					await new Promise(resolve => {
						setTimeout(resolve, delay);
					});
				}
				try {
					return await operation();
				} catch (error) {
					lastError = error;
					const code = error?.errors?.[0]?.code ?? error?.code;
					if (code !== 'NAV_RETRYABLE') {
						throw error;
					}
				}
			}
			throw lastError;
		}
		#notify() {
			this.#onState(this.#state);
		}
	}

	class TimelinePullAdapter {
		#scheduler;
		constructor(scheduler) {
			this.#scheduler = scheduler;
		}
		process(action) {
			const historyAffected = action?.stream === 'history' || action?.stream === 'fixedHistory' || action?.params?.fromStream === 'history';
			if (historyAffected) {
				return this.#scheduler.onHistoryPull(action);
			}
			return false;
		}
	}

	function object(value, name) {
		if (!main_core.Type.isPlainObject(value)) {
			throw new TypeError(`Malformed timeline navigation ${name}`);
		}
		return value;
	}
	function currentTypeRows(value) {
		return Array.isArray(value) && value.every(row => main_core.Type.isPlainObject(row) && main_core.Type.isStringFilled(row.key) && main_core.Type.isStringFilled(row.title) && (row.icon === null || main_core.Type.isString(row.icon)) && Number.isInteger(row.order) && main_core.Type.isStringFilled(row.identity) && row.removeOnly === undefined);
	}
	function selectedTypeRows(value) {
		return Array.isArray(value) && value.every(row => main_core.Type.isPlainObject(row) && main_core.Type.isStringFilled(row.key) && main_core.Type.isStringFilled(row.title) && (row.icon === null || main_core.Type.isString(row.icon)) && Number.isInteger(row.order) && (main_core.Type.isStringFilled(row.identity) && row.removeOnly === undefined || row.identity === undefined && row.removeOnly === true));
	}
	function mapHistoryResponse(value) {
		const data = object(value, 'history response');
		if (data.available === false) {
			return {
				available: false
			};
		}
		if (data.available !== true || !validateSnapshot(data.normalizedSnapshot) || !main_core.Type.isString(data.snapshotFingerprint) || !Array.isArray(data.items) || !(data.fixedItems === null || Array.isArray(data.fixedItems)) || !(data.cursor === null || main_core.Type.isString(data.cursor)) || !main_core.Type.isBoolean(data.hasMore)) {
			throw new TypeError('Malformed timeline navigation history response');
		}
		return data;
	}
	function mapCatalogResponse(value) {
		const data = object(value, 'catalog response');
		if (data.available === false) {
			return {
				available: false
			};
		}
		if (data.available !== true || !main_core.Type.isBoolean(data.done) || !(data.cursor === null || main_core.Type.isString(data.cursor)) || !currentTypeRows(data.types) || !selectedTypeRows(data.selectedTypes) || !main_core.Type.isBoolean(data.technicalPresent)) {
			throw new TypeError('Malformed timeline navigation catalog response');
		}
		return data;
	}
	function mapHistoryItemResponse(value) {
		const data = object(value, 'history item response');
		if (data.available === false) {
			return {
				available: false
			};
		}
		if (data.available !== true || !(data.item === null || main_core.Type.isPlainObject(data.item)) || !(data.fixedItem === null || main_core.Type.isPlainObject(data.fixedItem)) || !main_core.Type.isBoolean(data.insertHistoryItem)) {
			throw new TypeError('Malformed timeline navigation history item response');
		}
		return data;
	}
	function mapBootstrapResponse(value) {
		const data = object(value, 'bootstrap response');
		if (!main_core.Type.isBoolean(data.available) || data.mode !== 'native' || !main_core.Type.isString(data.scopeId) || !data.native || !Array.isArray(data.items) || !Array.isArray(data.fixedItems) || !main_core.Type.isPlainObject(data.navigation)) {
			throw new TypeError('Malformed timeline navigation bootstrap response');
		}
		return data;
	}

	class NavigationService {
		async loadHistory(snapshot, cursor = null, limit = 10) {
			const response = await main_core.ajax.runAction('crm.timeline.navigation.loadHistory', {
				method: 'POST',
				json: {
					snapshot,
					cursor,
					limit
				}
			});
			return mapHistoryResponse(response.data);
		}
		async loadHistoryItem(snapshot, id, cursor) {
			const response = await main_core.ajax.runAction('crm.timeline.navigation.loadHistoryItem', {
				method: 'POST',
				json: {
					snapshot,
					id,
					cursor
				}
			});
			return mapHistoryItemResponse(response.data);
		}
		async loadCatalog(snapshot, cursor = null) {
			const response = await main_core.ajax.runAction('crm.timeline.navigation.loadCatalog', {
				method: 'POST',
				json: {
					snapshot,
					cursor
				}
			});
			return mapCatalogResponse(response.data);
		}
		async bootstrap(request) {
			const response = await main_core.ajax.runAction('crm.timeline.navigation.bootstrap', {
				method: 'POST',
				json: request
			});
			return mapBootstrapResponse(response.data);
		}
	}

	function createNavigationState(snapshot, dateSelection = '') {
		return {
			generation: 0,
			conditionsEpoch: 0,
			historyPullSerial: 0,
			pendingRefresh: false,
			inFlight: false,
			snapshot,
			fingerprint: null,
			dateSelection,
			history: {
				items: [],
				fixedItems: [],
				cursor: null,
				hasMore: false,
				refreshing: false,
				filtering: false,
				error: null
			},
			catalog: {
				rows: [],
				selectedRows: [],
				technicalPresent: false,
				cursor: null,
				done: false,
				error: null,
				open: false,
				dirty: false,
				passSerial: 0
			},
			giveCatalogTurn: false
		};
	}

	const SNAPSHOT_PREFIX = 'crm.timeline.navigation:v1:';
	const ORDER_KEY = 'crm.timeline.navigation:recent:v1';
	const MAX_SNAPSHOTS = 50;
	class SnapshotStorage {
		storage;
		constructor(storage) {
			this.storage = storage;
		}
		get(key) {
			const value = this.storage.getItem(key);
			this.touch(key, value !== null);
			return value;
		}
		set(key, value) {
			this.touch(key, true);
			this.storage.setItem(key, value);
		}
		remove(key) {
			this.storage.removeItem(key);
			this.touch(key, false);
		}
		touch(key, include) {
			const existing = [];
			for (let index = 0; index < this.storage.length; index++) {
				const storedKey = this.storage.key(index);
				if (storedKey?.startsWith(SNAPSHOT_PREFIX)) {
					existing.push(storedKey);
				}
			}
			let saved = [];
			try {
				saved = JSON.parse(this.storage.getItem(ORDER_KEY) ?? '[]');
			} catch {
				saved = [];
			}
			const known = Array.isArray(saved) ? saved.filter(entry => main_core.Type.isString(entry) && existing.includes(entry)) : [];
			const order = [...new Set([...existing.filter(entry => !known.includes(entry)), ...known])].filter(entry => entry !== key);
			if (include) {
				order.push(key);
			}
			while (order.length > MAX_SNAPSHOTS) {
				this.storage.removeItem(order.shift());
			}
			this.storage.setItem(ORDER_KEY, JSON.stringify(order));
		}
	}

	class NavigationController {
		#state;
		#history;
		#scheduler;
		#stock;
		#pull;
		#storageKey;
		#onState;
		#onNative = () => {};
		constructor(options, history, onState = () => {}) {
			this.#onState = onState;
			this.#history = history;
			const {
				entityTypeId,
				entityId,
				categoryId,
				scopeId,
				userId,
				native,
				viewId
			} = options;
			const owner = {
				entityTypeId,
				entityId,
				categoryId
			};
			this.#storageKey = ['crm.timeline.navigation:v1', userId, owner.entityTypeId, owner.entityId, owner.categoryId, scopeId, viewId].join(':');
			const fallback = createSnapshot(owner, scopeId, viewId, native);
			const restored = this.#readSnapshot({
				owner,
				scopeId,
				viewId
			}) ?? fallback;
			this.#state = createNavigationState(restored, String(native?.fields?.CREATED_datesel ?? restored.native.fields.CREATED_datesel ?? ''));
			this.#stock = new StockFilter(scopeId);
			this.#stock.restoreLocal(restored);
			this.#scheduler = new NavigationScheduler({
				state: this.#state,
				service: new NavigationService(),
				history,
				onState: () => {
					this.#persist();
					this.#onState(this.#state);
				},
				onNative: payload => this.#onNative(payload)
			});
			this.#pull = new TimelinePullAdapter(this.#scheduler);
		}
		setOnState(listener) {
			this.#onState = listener;
			listener(this.#state);
		}
		setOnNative(listener) {
			this.#onNative = listener;
		}
		getState() {
			return this.#state;
		}
		start() {
			return this.#scheduler.start();
		}
		openCatalog() {
			return this.#scheduler.openCatalog();
		}
		closeCatalog() {
			this.#scheduler.closeCatalog();
		}
		retry() {
			return this.#scheduler.retry();
		}
		requestPage() {
			return this.#scheduler.requestPage();
		}
		getPendingPage() {
			return this.#scheduler.getPendingPage();
		}
		onHistoryPull(action) {
			return this.#pull.process(action);
		}
		getConditionsSnapshot() {
			return {
				native: this.#stock.captureNative(),
				crm: {
					typeMode: this.#state.snapshot.crm.typeMode ?? 'only',
					typeKeys: [...this.#state.snapshot.crm.typeKeys]
				}
			};
		}
		changeCrm(patch) {
			this.#state.snapshot = {
				...this.#state.snapshot,
				crm: {
					...this.#state.snapshot.crm,
					...patch
				}
			};
			this.#persist();
			this.#history.notifyConditionsApplied?.();
			return this.#scheduler.changeConditions(this.#state.snapshot);
		}
		applyNativeChange(patch) {
			return this.#stock.applyNativeChange(patch);
		}
		onNativeApply({
			native,
			promise,
			params
		}) {
			if (params) {
				Object.assign(params, {
					autoResolve: false
				});
			}
			const capturedNative = native ?? this.#stock.captureNative();
			this.#state.snapshot = {
				...this.#state.snapshot,
				native: capturedNative
			};
			this.#state.dateSelection = String(capturedNative.fields?.CREATED_datesel ?? '');
			this.#persist();
			const refresh = this.#scheduler.changeConditions(this.#state.snapshot);
			return refresh.then(() => promise?.fulfill?.(), () => promise?.reject?.());
		}
		async enterNative() {
			const payload = await this.#scheduler.enterNative();
			this.destroy();
			try {
				new SnapshotStorage(sessionStorage).remove(this.#storageKey);
			} catch {
				return payload;
			}
			return payload;
		}
		destroy() {
			this.#stock.destroy();
		}
		#readSnapshot(expected) {
			try {
				const storage = new SnapshotStorage(sessionStorage);
				const serialized = storage.get(this.#storageKey);
				const snapshot = restoreSnapshot(serialized, expected);
				if (serialized && !snapshot) {
					storage.remove(this.#storageKey);
				}
				return snapshot;
			} catch {
				return null;
			}
		}
		#persist() {
			try {
				new SnapshotStorage(sessionStorage).set(this.#storageKey, serializeSnapshot(this.#state.snapshot));
			} catch {
			}
		}
	}

	class NavigationIntegrator {
		static integrate(options) {
			if (!options || options.available !== true) {
				return null;
			}
			const manager = this.#resolveManager(options);
			if (!manager) {
				setTimeout(() => this.integrate(options), 100);
				return null;
			}
			const history = manager.getHistory?.();
			const schedule = manager.getSchedule?.();
			if (!history || !schedule) {
				return null;
			}
			const target = this.#resolveMountNode(options, history, schedule);
			if (!target) {
				return null;
			}
			const viewId = this.#resolveViewId(options);
			const controller = new NavigationController({
				...options,
				viewId
			}, history);
			history.setNavigationDelegate(controller);
			const app = new NavigationApp(controller);
			app.mount(target);
			controller.setOnNative(() => {
				app.unmount();
				main_core.Dom.removeClass(target, 'crm-entity-stream-section');
				main_core.Dom.removeClass(target.closest('.crm-entity-stream-container-list'), 'crm-timeline-navigation-host');
				controller.destroy();
			});
			controller.start().catch(() => {});
			return {
				app,
				controller
			};
		}
		static #resolveManager(options) {
			const ns = window?.BX?.Crm?.Timeline?.Manager;
			if (!ns || !main_core.Type.isStringFilled(options.managerId) || !main_core.Type.isFunction(ns.getById)) {
				return null;
			}
			const manager = ns.getById(options.managerId);
			if (!manager) {
				return null;
			}
			return manager.getOwnerTypeId?.() === options.entityTypeId && manager.getOwnerId?.() === options.entityId ? manager : null;
		}
		static #resolveMountNode(options, history, schedule) {
			const id = `crm-timeline-navigation-${options.managerId}-${options.entityTypeId}-${options.entityId}`;
			const node = document.getElementById(id);
			const historyNode = history.getWrapper?.() ?? document.getElementById('timeline-filter')?.parentElement;
			const scheduleNode = schedule.getWrapper?.();
			if (!node || !historyNode?.parentElement || scheduleNode && scheduleNode.parentElement !== historyNode.parentElement) {
				return null;
			}
			main_core.Dom.insertBefore(node, historyNode);
			main_core.Dom.addClass(node, 'crm-entity-stream-section');
			main_core.Dom.addClass(node.closest('.crm-entity-stream-container-list'), 'crm-timeline-navigation-host');
			return node;
		}
		static #resolveViewId(options) {
			const key = ['crmTimelineNavigation', options.managerId, options.entityTypeId, options.entityId, options.scopeId].join(':');
			const state = main_core.Type.isPlainObject(history.state) ? history.state : {};
			const isReload = performance.getEntriesByType?.('navigation')?.[0]?.type === 'reload';
			if (isReload && main_core.Type.isStringFilled(state[key])) {
				return state[key];
			}
			const viewId = createViewId();
			history.replaceState({
				...state,
				[key]: viewId
			}, document.title);
			return viewId;
		}
	}

	exports.NavigationApp = NavigationApp;
	exports.NavigationController = NavigationController;
	exports.NavigationIntegrator = NavigationIntegrator;

})(this.BX.Crm.Timeline.Navigation = this.BX.Crm.Timeline.Navigation || {}, BX.Vue3, BX, BX.UI.Accessibility, BX.UI.IconSet, BX.UI.System.Chip.Vue, BX.Vue3.Components, window, BX.UI.EntitySelector, BX.UI);
//# sourceMappingURL=navigation.bundle.js.map
