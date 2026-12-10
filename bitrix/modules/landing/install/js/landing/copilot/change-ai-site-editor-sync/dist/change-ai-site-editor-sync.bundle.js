/* eslint-disable */
this.BX = this.BX || {};
this.BX.Landing = this.BX.Landing || {};
(function (exports, landing_tailwind_runtimesync, landing_copilot_generationObserver, landing_env, main_core) {
	'use strict';

	const normalizeTailwindRuntimeEnabled = value => {
		if (value === true || value === 1) {
			return true;
		}
		const normalized = String(value).trim().toLowerCase();
		return ['1', 'true', 'y', 'yes'].includes(normalized);
	};
	const isTailwindRuntimeEnabled = () => {
		try {
			return normalizeTailwindRuntimeEnabled(landing_env.Env.getInstance().getOptions()?.tailwindRuntimeEnabled);
		} catch {
			return false;
		}
	};

	const reloadCurrentWindow = () => {
		if (main_core.Type.isFunction(landing_tailwind_runtimesync.TailwindRuntimeSync?.reloadWindow)) {
			landing_tailwind_runtimesync.TailwindRuntimeSync.reloadWindow(window);
			return;
		}
		window?.location?.reload?.();
	};

	const SETTLE_CHECK_INTERVAL = 500;
	// The editor saves a changed node 300 ms after the change (Block.onNodeChange), the quiet period covers it.
	const QUIET_PERIOD = 1000;
	// A failed save sends no notice, so an unanswered change stops holding the reload after this time.
	const UNSAVED_CHANGE_TIMEOUT = 10000;
	// The show of a panel marks it at once, while its `data-is-shown` waits for an animation that may never end.
	const SHOWN_CONTENT_PANEL_SELECTOR = '.landing-ui-panel-content.landing-ui-show';
	const EDITOR_CHANGE_EVENTS = ['BX.Landing.Block:Node:update', 'BX.Landing.Block:Node:updateAttr', 'BX.Landing.Block:onContentSave'];
	const SAVE_EVENTS = ['BX.Landing.Backend:action', 'BX.Landing.Backend:batch'];
	const SAVE_ACTION = 'Block::updateNodes';
	const HISTORY_INIT_EVENT = 'BX.Landing.History:init';
	const HISTORY_COMMAND = 'updateMarkupPackage';
	const PREVIEW_FRAME_CLASS = 'landing-ui-view';
	// The retouch extension marks the document when it gave up its mount and put the sandbox frame back.
	const MARKUP_EDITOR_STATE_ATTRIBUTE = 'data-landing-markup-editor';
	const MARKUP_EDITOR_STATE_FAILED = 'failed';

	/**
	 * Reloads the editor frame of the page whose markup package was replaced through the chat.
	 * The chat panel lives in the top window, so only the frame starts over. A reload never takes
	 * away an edit: it waits until the user leaves the inline text editing, closes the content panels
	 * of the editor, and the last change of a node is saved.
	 */
	class ChangeMarkupSiteEditorSync {
		static COMMAND_FINISH = 'LandingCopilotGeneration:onChangeMarkupSiteFinish';
		static #pendingReloadIntervalId = null;
		static #historyReloading = false;
		static #historyRefreshRequested = false;
		static #lastActivityAt = 0;
		static #unsavedChangeAt = 0;
		static #listenedEmitters = new WeakSet();
		static handle(event, observer) {
			if (String(event?.command || '').trim() !== this.COMMAND_FINISH) {
				return false;
			}

			// The retouch extension reloads its own editor, so the finish goes on to its handler.
			if (this.isMarkupEditorMode()) {
				return false;
			}
			if (this.#isMatchingEvent(event, observer)) {
				if (main_core.Dom.hasClass(window.frameElement, PREVIEW_FRAME_CLASS)) {
					this.#historyRefreshRequested = true;
				}
				this.scheduleReload();
			}
			return true;
		}

		/**
		 * The option says the retouch editor was asked to mount; the mark of a failed mount says it is not there.
		 * Reads the static field: `Env.getInstance()` would create an empty instance in the shell window.
		 */
		static isMarkupEditorMode() {
			if (!BX?.Landing?.Env?.instance?.getOptions?.()?.markupEditor) {
				return false;
			}
			return document.documentElement.getAttribute(MARKUP_EDITOR_STATE_ATTRIBUTE) !== MARKUP_EDITOR_STATE_FAILED;
		}

		/**
		 * The reload always waits for one more check: an edit may have ended right before the event.
		 */
		static scheduleReload() {
			if (this.#pendingReloadIntervalId !== null) {
				return;
			}
			this.#pendingReloadIntervalId = setInterval(() => {
				if (this.#historyReloading || !this.isSettled()) {
					return;
				}
				const history = window.parent.BX?.Landing?.History?.instance;
				if (history?.commandState === 'pending') {
					return;
				}
				if (this.#historyRefreshRequested) {
					this.#historyRefreshRequested = false;
					if (history) {
						void this.#reloadHistory(history);
						return;
					}
				}
				this.cancelPendingReload();
				reloadCurrentWindow();
			}, SETTLE_CHECK_INTERVAL);
		}
		static cancelPendingReload() {
			if (this.#pendingReloadIntervalId !== null) {
				clearInterval(this.#pendingReloadIntervalId);
				this.#pendingReloadIntervalId = null;
			}
		}
		static isReloadPending() {
			return this.#pendingReloadIntervalId !== null;
		}
		static isSettled() {
			const now = Date.now();
			if (this.isEditing()) {
				this.#lastActivityAt = now;
				return false;
			}
			if (now - this.#lastActivityAt < QUIET_PERIOD) {
				return false;
			}
			return this.#unsavedChangeAt === 0 || now - this.#unsavedChangeAt >= UNSAVED_CHANGE_TIMEOUT;
		}
		static isEditing() {
			return this.#isTextEditing() || this.#hasShownContentPanel(document) || this.#hasShownContentPanel(this.#getRootDocument());
		}
		static listenHistory(rootWindow) {
			const register = history => {
				const Command = history?.constructor?.Command;
				if (this.isMarkupEditorMode() || !main_core.Type.isFunction(Command) || !main_core.Type.isFunction(history.registerCommand)) {
					return;
				}
				history.registerCommand(new Command({
					id: HISTORY_COMMAND,
					command: () => {
						if (!this.isMarkupEditorMode()) {
							this.scheduleReload();
						}
						return Promise.resolve();
					}
				}));
			};

			// The history singleton can be created by either window's bundle and uses that bundle's event store.
			const cores = new Set([rootWindow.BX, globalThis.BX]);
			cores.forEach(core => core?.addCustomEvent?.(rootWindow, HISTORY_INIT_EVENT, register));
			main_core.Event.bind(window, 'pagehide', () => {
				cores.forEach(core => core?.removeCustomEvent?.(rootWindow, HISTORY_INIT_EVENT, register));
			}, {
				once: true
			});
			register(rootWindow.BX?.Landing?.History?.instance);
		}
		static listenEditorActivity(emitter) {
			if (!main_core.Type.isFunction(emitter?.addCustomEvent) || this.#listenedEmitters.has(emitter)) {
				return;
			}
			this.#listenedEmitters.add(emitter);
			EDITOR_CHANGE_EVENTS.forEach(eventName => {
				emitter.addCustomEvent(eventName, () => this.#onEditorChange());
			});
			SAVE_EVENTS.forEach(eventName => {
				emitter.addCustomEvent(eventName, action => this.#onSave(action));
			});
		}
		static resetEditorActivity() {
			this.#lastActivityAt = 0;
			this.#unsavedChangeAt = 0;
		}
		static async #reloadHistory(history) {
			this.#historyReloading = true;
			try {
				await history.reload();
			} catch (error) {
				console.error('Landing history was not reloaded after a markup change', error);
			} finally {
				this.#historyReloading = false;
			}
		}
		static #onEditorChange() {
			const now = Date.now();
			this.#lastActivityAt = now;
			this.#unsavedChangeAt = now;
		}
		static #onSave(action) {
			if (String(action || '').replace('Landing\\Block', 'Block') === SAVE_ACTION) {
				this.#unsavedChangeAt = 0;
			}
		}
		static #isMatchingEvent(event, observer) {
			if (!BX?.Landing?.Main?.getInstance) {
				return false;
			}
			const landingId = Math.max(0, parseInt(event?.params?.landingId, 10) || 0);
			if (landingId <= 0 || observer.getLandingId() !== landingId) {
				return false;
			}
			const generationId = observer.getGenerationId();
			return generationId <= 0 || event?.params?.generationId === undefined || event.params.generationId === generationId;
		}
		static #isTextEditing() {
			const currentNode = BX?.Landing?.Node?.Text?.currentNode;
			return main_core.Type.isFunction(currentNode?.isEditable) && currentNode.isEditable() === true;
		}
		static #hasShownContentPanel(targetDocument) {
			return main_core.Type.isFunction(targetDocument?.querySelector) && targetDocument.querySelector(SHOWN_CONTENT_PANEL_SELECTOR) !== null;
		}
		static #getRootDocument() {
			try {
				return BX?.Landing?.PageObject?.getRootWindow?.()?.document ?? null;
			} catch {
				return null;
			}
		}
	}
	ChangeMarkupSiteEditorSync.listenEditorActivity(globalThis.BX);
	if (main_core.Dom.hasClass(window.frameElement, PREVIEW_FRAME_CLASS)) {
		ChangeMarkupSiteEditorSync.listenHistory(window.parent);
	}
	landing_copilot_generationObserver.GenerationObserver.registerPullHandler(ChangeMarkupSiteEditorSync);

	const TAILWIND_PENDING_ATTRIBUTE = 'data-change-ai-tailwind-pending';
	const TAILWIND_PENDING_VISIBILITY_ATTRIBUTE = 'data-change-ai-tailwind-pending-visibility';
	const TAILWIND_PENDING_STYLE_ID = 'change-ai-tailwind-pending-style';
	let reloadEditorWindowHandler = reloadCurrentWindow;
	class ChangeAiSiteEditorSync {
		static COMMAND_START = 'LandingCopilotGeneration:onChangeAiSiteStart';
		static COMMAND_TARGET_BLOCKS_RESOLVED = 'LandingCopilotGeneration:onChangeAiSiteTargetBlocksResolved';
		static COMMAND_TAILWIND_PRELOAD = 'LandingCopilotGeneration:onChangeAiSiteTailwindPreload';
		static COMMAND_FINISH = 'LandingCopilotGeneration:onChangeAiSiteFinish';
		static handle(event, observer) {
			const command = String(event?.command || '').trim();
			if (!this.#isSupportedCommand(command)) {
				return false;
			}
			if (!this.#isMatchingEvent(event, observer)) {
				return true;
			}
			switch (command) {
				case this.COMMAND_START:
					this.logStart(event, observer);
					break;
				case this.COMMAND_TARGET_BLOCKS_RESOLVED:
					this.logTargetBlocksResolved(event, observer);
					break;
				case this.COMMAND_TAILWIND_PRELOAD:
					this.preloadTailwindRuntime(event, observer);
					break;
				case this.COMMAND_FINISH:
					this.sync(event, observer);
					break;
				default:
					return false;
			}
			return true;
		}
		static preloadTailwindRuntime(event, observer) {
			const landingId = this.#resolveEventLandingId(event);
			if (!isTailwindRuntimeEnabled()) {
				return;
			}
			const tailwindRuntimeSync = this.#getTailwindRuntimeSync();
			if (!tailwindRuntimeSync || typeof tailwindRuntimeSync.preloadRuntimeForWindow !== 'function') {
				this.#logWarning('ChangeAiSite Tailwind preload is not available', {
					component: 'change_ai_site.tailwind',
					landingId
				});
				return;
			}
			tailwindRuntimeSync.preloadRuntimeForWindow(window, {
				helpersBasePath: this.#resolveTailwindRuntimeHelpersBasePath()
			}).catch(error => {
				this.#logWarning('ChangeAiSite Tailwind preload failed', {
					component: 'change_ai_site.tailwind',
					landingId,
					error
				});
			});
		}
		static sync(event, observer) {
			const actions = event?.params?.params?.actions;
			const fonts = event?.params?.params?.fonts;
			const landingId = this.#resolveEventLandingId(event);
			if (landingId <= 0) {
				return;
			}
			const syncPromise = this.#syncFonts(fonts).then(() => {
				return Array.isArray(actions) && actions.length > 0 ? this.#syncActions(actions, landingId) : this.#reloadHistory();
			});
			syncPromise.catch(error => {
				this.#logError('ChangeAiSite live sync error', {
					error
				});
			});
		}
		static logStart(event, observer) {}
		static logTargetBlocksResolved(event, observer) {}
		static #isSupportedCommand(command) {
			return [this.COMMAND_START, this.COMMAND_TARGET_BLOCKS_RESOLVED, this.COMMAND_TAILWIND_PRELOAD, this.COMMAND_FINISH].includes(command);
		}
		static #isMatchingEvent(event, observer) {
			if (!this.#isEditorContextAvailable()) {
				return false;
			}
			const landingId = this.#resolveEventLandingId(event);
			if (landingId <= 0) {
				return false;
			}
			const currentLandingId = observer.getLandingId();
			if (currentLandingId <= 0 || currentLandingId !== landingId) {
				return false;
			}
			const generationId = observer.getGenerationId();
			if (generationId > 0 && event?.params?.generationId !== undefined && event.params.generationId !== generationId) {
				return false;
			}
			return true;
		}
		static #resolveEventLandingId(event) {
			return Math.max(0, parseInt(event?.params?.landingId, 10) || 0);
		}
		static #normalizeEditorEventPayload(event, observer) {
			const params = event?.params?.params && typeof event.params.params === 'object' ? event.params.params : {};
			return {
				command: String(event?.command || '').trim(),
				generationId: Math.max(0, parseInt(event?.params?.generationId, 10) || 0),
				siteId: Math.max(0, parseInt(event?.params?.siteId, 10) || 0),
				landingId: this.#resolveEventLandingId(event),
				scenario: String(params?.scenario || '').trim(),
				eventType: String(params?.eventType || '').trim(),
				stepCode: String(params?.stepCode || '').trim(),
				input: this.#normalizeStringList(params?.input),
				actions: this.#normalizeEditorActions(params?.actions),
				htmlBlocks: this.#normalizeEditorHtmlBlocks(params?.htmlBlocks),
				skippedIds: this.#normalizeIdList(params?.skippedIds),
				skippedReasons: this.#normalizeSkippedReasons(params?.skippedReasons)
			};
		}
		static #normalizeEditorActions(actions) {
			if (!Array.isArray(actions)) {
				return [];
			}
			return actions.filter(action => action && typeof action === 'object').map(action => ({
				seq: Math.max(0, parseInt(action?.seq, 10) || 0),
				actionId: String(action?.actionId || '').trim(),
				type: String(action?.type || action?.actionType || '').trim(),
				status: String(action?.status || '').trim(),
				blockId: Math.max(0, parseInt(action?.blockId, 10) || 0),
				sourceBlockId: Math.max(0, parseInt(action?.sourceBlockId, 10) || 0),
				requestedPlacement: this.#normalizePlacement(action?.requestedPlacement || action?.placement),
				resolvedPlacement: this.#normalizePlacement(action?.resolvedPlacement),
				editMode: String(action?.editMode || '').trim()
			}));
		}
		static #normalizeEditorHtmlBlocks(htmlBlocks) {
			if (!Array.isArray(htmlBlocks)) {
				return [];
			}
			return htmlBlocks.filter(htmlBlock => htmlBlock && typeof htmlBlock === 'object').map(htmlBlock => ({
				actionId: String(htmlBlock?.actionId || '').trim(),
				actionType: String(htmlBlock?.actionType || htmlBlock?.type || '').trim(),
				blockId: Math.max(0, parseInt(htmlBlock?.blockId, 10) || 0),
				sourceBlockId: Math.max(0, parseInt(htmlBlock?.sourceBlockId, 10) || 0),
				placement: this.#normalizePlacement(htmlBlock?.placement),
				editMode: String(htmlBlock?.editMode || '').trim()
			}));
		}
		static #normalizeStringList(items) {
			if (!Array.isArray(items)) {
				return [];
			}
			return items.map(item => String(item || '').trim()).filter(item => item.length > 0);
		}
		static #normalizeIdList(items) {
			if (!Array.isArray(items)) {
				return [];
			}
			return items.map(item => Math.max(0, parseInt(item, 10) || 0)).filter(item => item > 0);
		}
		static #normalizeSkippedReasons(reasons) {
			if (!reasons || typeof reasons !== 'object' || Array.isArray(reasons)) {
				return {};
			}
			return Object.keys(reasons).reduce((result, key) => {
				const normalizedKey = String(key).trim();
				if (normalizedKey === '') {
					return result;
				}
				result[normalizedKey] = String(reasons[key] || '').trim();
				return result;
			}, {});
		}
		static resolveCurrentLandingId() {
			try {
				return Math.max(0, parseInt(BX.Landing.Main.getInstance().id, 10) || 0);
			} catch (error) {
				return 0;
			}
		}
		static #isEditorContextAvailable() {
			return !!BX?.Landing?.Main?.getInstance && !!BX?.Landing?.PageObject?.getBlocks && !!BX?.Landing?.Backend?.getInstance;
		}
		static #resolveTailwindRuntimeHelpersBasePath() {
			const bx = window?.BX || globalThis?.BX || null;
			if (typeof bx?.message !== 'function') {
				return null;
			}
			const templatePath = String(bx.message('SITE_TEMPLATE_PATH') || '').trim().replace(/\/+$/, '');
			if (templatePath === '') {
				return null;
			}
			return `${templatePath}/assets/js/helpers`;
		}
		static #syncActions(actions, landingId) {
			if (this.#isTailwindSyncRequired(actions) && isTailwindRuntimeEnabled()) {
				return this.#syncActionsWithTailwind(actions, landingId);
			}
			return this.#syncActionsWithoutTailwind(actions, landingId);
		}
		static #syncActionsWithoutTailwind(actions, landingId) {
			return actions.reduce((promise, action) => {
				return promise.then(() => {
					return this.#applyAction(action, landingId).catch(error => {
						this.#logError('ChangeAiSite action sync failed', {
							action,
							error
						});
					});
				});
			}, Promise.resolve()).then(() => {
				return this.#reloadHistory();
			});
		}
		static #syncActionsWithTailwind(actions, landingId) {
			const operations = this.#normalizeTailwindOperations(actions);
			const pendingBlockIds = landing_tailwind_runtimesync.getPendingBlockIds(operations);
			if (pendingBlockIds.size <= 0) {
				return this.#syncActionsWithoutTailwind(actions, landingId);
			}
			if (typeof landing_tailwind_runtimesync.TailwindRuntimeBatchSync !== 'function') {
				return Promise.reject(new Error('Tailwind runtime batch sync is not available.'));
			}
			const batchSync = new landing_tailwind_runtimesync.TailwindRuntimeBatchSync({
				landingId,
				targetWindow: window,
				targetDocument: document,
				helpersBasePath: this.#resolveTailwindRuntimeHelpersBasePath(),
				pendingStyleId: TAILWIND_PENDING_STYLE_ID,
				pendingAttribute: TAILWIND_PENDING_ATTRIBUTE,
				pendingVisibilityAttribute: TAILWIND_PENDING_VISIBILITY_ATTRIBUTE,
				operations,
				finalRebuildRequired: false,
				resolveBlockNode: blockId => this.#getBlockById(blockId)?.node || null,
				onFailure: () => {
					this.#reloadEditorWindow();
				}
			});
			return batchSync.prepare().then(() => {
				return actions.reduce((promise, action) => {
					return promise.then(() => {
						const operation = this.#normalizeTailwindOperation(action);
						return this.#applyAction(action, landingId).then(() => {
							return batchSync.afterOperation(operation);
						}).catch(error => {
							this.#logError('ChangeAiSite action sync failed', {
								action,
								error
							});
						});
					});
				}, Promise.resolve());
			}).then(() => batchSync.finalize()).then(() => {
				if (batchSync.isFailed()) {
					return null;
				}
				return this.#reloadHistory();
			});
		}
		static #normalizeTailwindOperation(action) {
			const normalizedAction = this.#normalizeAction(action);
			if (!normalizedAction) {
				return null;
			}
			const typeMap = {
				update_block: 'update_block',
				add_block: 'add_block',
				delete_block: 'delete_block',
				move_block: 'move_block'
			};
			const type = typeMap[normalizedAction.type] || null;
			if (!type) {
				return null;
			}
			return {
				type,
				blockId: normalizedAction.blockId,
				raw: action
			};
		}
		static #normalizeTailwindOperations(actions) {
			if (!Array.isArray(actions)) {
				return [];
			}
			return actions.map(action => this.#normalizeTailwindOperation(action)).filter(Boolean);
		}
		static #isTailwindSyncRequired(actions) {
			return landing_tailwind_runtimesync.getPendingBlockIds(this.#normalizeTailwindOperations(actions)).size > 0;
		}
		static #getTailwindRuntimeSync() {
			return landing_tailwind_runtimesync.TailwindRuntimeSync || null;
		}
		static #syncFonts(fonts) {
			if (!Array.isArray(fonts) || fonts.length <= 0 || !document?.head) {
				return Promise.resolve();
			}
			return Promise.all(fonts.map(font => this.#appendFont(font))).then(() => {});
		}
		static #appendFont(font) {
			const normalized = this.#normalizeFont(font);
			if (!normalized || !document?.head) {
				return Promise.resolve();
			}
			this.#appendFontStyle(normalized);
			if (this.#hasFontLink(normalized.className)) {
				return Promise.resolve();
			}
			const link = document.createElement('link');
			link.rel = 'stylesheet';
			link.href = this.#buildFontHref(normalized.name);
			link.setAttribute('data-font', normalized.className);
			document.head.appendChild(link);
			return Promise.resolve();
		}
		static #appendFontStyle(font) {
			if (this.#hasFontStyle(font.className) || !document?.head) {
				return;
			}
			const style = document.createElement('style');
			style.setAttribute('data-id', font.className);
			style.textContent = `.${font.className} { font-family: "${this.#escapeCssString(font.name)}", ${font.generic}; }`;
			document.head.appendChild(style);
		}
		static #normalizeFont(font) {
			const className = String(font?.class || '').trim().toLowerCase();
			const name = String(font?.name || '').trim();
			let generic = String(font?.generic || 'sans-serif').trim().toLowerCase();
			if (!/^g-font-[a-z0-9-]+$/.test(className) || name === '') {
				return null;
			}
			if (!['serif', 'sans-serif', 'monospace', 'cursive'].includes(generic)) {
				generic = 'sans-serif';
			}
			return {
				className,
				name,
				generic
			};
		}
		static #hasFontLink(className) {
			return this.#hasHeadElement('data-font', className);
		}
		static #hasFontStyle(className) {
			return this.#hasHeadElement('data-id', className);
		}
		static #hasHeadElement(attribute, value) {
			if (!document?.head?.querySelectorAll) {
				return false;
			}
			return [...document.head.querySelectorAll(`[${attribute}]`)].some(element => element.getAttribute(attribute) === value);
		}
		static #buildFontHref(name) {
			const host = window.fontsProxyUrl || globalThis.fontsProxyUrl || 'fonts.googleapis.com';
			const family = encodeURIComponent(name).replace(/%20/g, '+');
			return `https://${host}/css2?family=${family}:wght@100;200;300;400;500;600;700;800;900`;
		}
		static #escapeCssString(value) {
			return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
		}
		static #applyAction(action, landingId) {
			const normalizedAction = this.#normalizeAction(action);
			if (!normalizedAction) {
				return Promise.resolve();
			}
			if (normalizedAction.type === 'update_block') {
				return this.#reloadBlock(normalizedAction.blockId);
			}
			if (normalizedAction.type === 'add_block') {
				return this.#addBlock(normalizedAction.blockId, landingId, normalizedAction.placement);
			}
			if (normalizedAction.type === 'delete_block') {
				return this.#deleteBlock(normalizedAction.blockId);
			}
			if (normalizedAction.type === 'move_block') {
				return this.#moveBlock(normalizedAction.blockId, landingId, normalizedAction.placement);
			}
			return Promise.resolve();
		}
		static #normalizeAction(action) {
			const type = String(action?.type || '').trim();
			const status = String(action?.status || 'applied').trim().toLowerCase();
			const blockId = Math.max(0, parseInt(action?.blockId, 10) || 0);
			if (status !== '' && status !== 'applied') {
				return null;
			}
			if (blockId <= 0) {
				return null;
			}
			const hasResolvedPlacement = action && Object.prototype.hasOwnProperty.call(action, 'resolvedPlacement');
			const resolvedPlacement = this.#normalizePlacement(action?.resolvedPlacement);
			const requestedPlacement = this.#normalizePlacement(action?.requestedPlacement || action?.placement);
			const placement = hasResolvedPlacement ? resolvedPlacement : requestedPlacement;
			return {
				type,
				status,
				blockId,
				placement
			};
		}
		static #reloadBlock(blockId) {
			const block = this.#getBlockById(blockId);
			if (!block || typeof block.reload !== 'function') {
				return Promise.resolve();
			}
			return block.reload();
		}
		static #addBlock(blockId, landingId, placement) {
			const existingBlock = this.#getBlockById(blockId);
			if (existingBlock) {
				return this.#reloadBlock(blockId);
			}
			const backend = BX?.Landing?.Backend?.getInstance?.();
			const main = BX?.Landing?.Main?.getInstance?.();
			if (!backend || !main || typeof main.addBlock !== 'function') {
				return Promise.resolve();
			}
			return backend.action('Block::getContent', {
				block: blockId,
				lid: landingId,
				editMode: 1
			}).then(response => {
				return this.#insertBlock(response, landingId, placement);
			});
		}
		static #insertBlock(response, landingId, placement) {
			const main = BX.Landing.Main.getInstance();
			const previousState = {
				currentBlock: main.currentBlock,
				currentArea: main.currentArea,
				insertBefore: main.insertBefore
			};
			const insertContext = this.#resolveInsertContext(landingId, placement);
			main.currentBlock = insertContext.block;
			main.currentArea = insertContext.area;
			main.insertBefore = insertContext.insertBefore;
			return main.addBlock(response, true).then(result => {
				if (typeof main.adjustEmptyAreas === 'function') {
					main.adjustEmptyAreas();
				}
				BX.onCustomEvent('BX.Landing.Block:onAfterAdd', response);
				this.#restoreInsertState(main, previousState);
				return result;
			}, error => {
				this.#restoreInsertState(main, previousState);
				return Promise.reject(error);
			});
		}
		static #restoreInsertState(main, previousState) {
			main.currentBlock = previousState.currentBlock;
			main.currentArea = previousState.currentArea;
			main.insertBefore = previousState.insertBefore;
		}
		static #resolveInsertContext(landingId, placement) {
			const normalizedPlacement = this.#normalizePlacement(placement);
			const targetBlock = normalizedPlacement.blockId > 0 ? this.#getBlockById(normalizedPlacement.blockId) : null;
			if (targetBlock) {
				return {
					block: targetBlock,
					area: targetBlock.parent || targetBlock.node?.parentElement || null,
					insertBefore: normalizedPlacement.mode === 'before'
				};
			}
			const lastBlock = this.#getLastBlock();
			if (lastBlock) {
				return {
					block: lastBlock,
					area: lastBlock.parent || lastBlock.node?.parentElement || null,
					insertBefore: false
				};
			}
			return {
				block: null,
				area: this.#resolveLandingArea(landingId),
				insertBefore: false
			};
		}
		static #deleteBlock(blockId) {
			const block = this.#getBlockById(blockId);
			if (!block) {
				return Promise.resolve();
			}
			const event = typeof block.createEvent === 'function' ? block.createEvent() : null;
			if (event) {
				BX.onCustomEvent('BX.Landing.Block:remove', [event]);
			}
			const blockPanels = block.node?.querySelectorAll?.('.landing-ui-panel') || [];
			[...blockPanels].forEach(panel => panel.remove());
			BX.Landing.PageObject.getBlocks().remove(block);
			if (block.node?.parentNode) {
				block.node.parentNode.removeChild(block.node);
			}
			BX.onCustomEvent('Landing.Block:onAfterDelete', [block]);
			if (event) {
				BX.onCustomEvent('BX.Landing.Block:afterRemove', [event]);
			}
			return Promise.resolve();
		}
		static #moveBlock(blockId, landingId, placement) {
			const normalizedPlacement = this.#normalizePlacement(placement);
			this.#logInfo('ChangeAiSite move requested', {
				blockId,
				landingId,
				placement: normalizedPlacement
			});
			const block = this.#getBlockById(blockId);
			if (!block?.node) {
				this.#logWarning('ChangeAiSite move skipped: source block not found', {
					blockId,
					landingId,
					placement: normalizedPlacement,
					reason: 'MOVE_BLOCK_SOURCE_NOT_FOUND_IN_EDITOR'
				});
				return Promise.resolve();
			}
			const sourceNode = block.node;
			const targetBlock = normalizedPlacement.blockId > 0 ? this.#getBlockById(normalizedPlacement.blockId) : null;
			if (['before', 'after'].includes(normalizedPlacement.mode)) {
				if (!targetBlock?.node) {
					this.#logWarning('ChangeAiSite move skipped: target block not found', {
						blockId,
						landingId,
						placement: normalizedPlacement,
						reason: 'MOVE_BLOCK_TARGET_NOT_FOUND_IN_EDITOR'
					});
					return Promise.resolve();
				}
				if (targetBlock === block) {
					this.#logWarning('ChangeAiSite move skipped: source equals target', {
						blockId,
						landingId,
						placement: normalizedPlacement,
						reason: 'MOVE_BLOCK_SAME_SOURCE_AND_TARGET'
					});
					return Promise.resolve();
				}
			}
			const targetNode = targetBlock?.node || null;
			const insertionContext = this.#resolveMoveContext(landingId, sourceNode, targetNode, normalizedPlacement);
			if (!insertionContext) {
				this.#logWarning('ChangeAiSite move skipped: insertion context unavailable', {
					blockId,
					landingId,
					placement: normalizedPlacement,
					reason: 'MOVE_BLOCK_TARGET_NOT_FOUND_IN_EDITOR'
				});
				return Promise.resolve();
			}
			const {
				container
			} = insertionContext;
			if (!(container instanceof Element) || !sourceNode.parentNode) {
				this.#logWarning('ChangeAiSite move skipped: source node is detached', {
					blockId,
					landingId,
					placement: normalizedPlacement,
					reason: 'MOVE_BLOCK_SOURCE_NOT_FOUND_IN_EDITOR'
				});
				return Promise.resolve();
			}
			if (this.#isMoveNoop(sourceNode, normalizedPlacement, insertionContext.referenceNode)) {
				this.#logInfo('ChangeAiSite move skipped: no position change', {
					blockId,
					landingId,
					placement: normalizedPlacement,
					reason: 'MOVE_BLOCK_NO_POSITION_CHANGE'
				});
				return Promise.resolve();
			}
			if (typeof block.forceInit === 'function') {
				block.forceInit();
			}
			container.insertBefore(sourceNode, insertionContext.referenceNode);
			this.#syncBlocksStorageOrder();
			this.#afterMove(block);
			this.#logInfo('ChangeAiSite move applied', {
				blockId,
				landingId,
				placement: normalizedPlacement
			});
			return Promise.resolve();
		}
		static #getBlockById(blockId) {
			return BX.Landing.PageObject.getBlocks()?.get?.(blockId) || null;
		}
		static #getLastBlock() {
			let lastBlock = null;
			BX.Landing.PageObject.getBlocks()?.forEach?.(block => {
				lastBlock = block;
			});
			return lastBlock;
		}
		static #resolveLandingArea(landingId) {
			const selectors = [`.landing-area[data-landing="${landingId}"]`, `[data-landing="${landingId}"]`, '.landing-area'];
			for (const selector of selectors) {
				const area = document.querySelector(selector);
				if (area instanceof Element) {
					return area;
				}
			}
			return null;
		}
		static #resolveMoveContext(landingId, sourceNode, targetNode, placement) {
			if (placement.mode === 'before' && targetNode?.parentNode instanceof Element) {
				return {
					container: targetNode.parentNode,
					referenceNode: targetNode
				};
			}
			if (placement.mode === 'after' && targetNode?.parentNode instanceof Element) {
				return {
					container: targetNode.parentNode,
					referenceNode: targetNode.nextSibling
				};
			}
			if (placement.mode === 'prepend') {
				const firstBlock = this.#getFirstBlock();
				const container = firstBlock?.node?.parentNode || sourceNode.parentNode || this.#resolveLandingArea(landingId);
				if (!(container instanceof Element)) {
					return null;
				}
				return {
					container,
					referenceNode: firstBlock?.node || null
				};
			}
			if (placement.mode === 'append') {
				const lastBlock = this.#getLastBlock();
				const container = lastBlock?.node?.parentNode || sourceNode.parentNode || this.#resolveLandingArea(landingId);
				if (!(container instanceof Element)) {
					return null;
				}
				return {
					container,
					referenceNode: null
				};
			}
			return null;
		}
		static #isMoveNoop(sourceNode, placement, referenceNode) {
			if (placement.mode === 'before') {
				return referenceNode === sourceNode || referenceNode === sourceNode.nextSibling;
			}
			if (placement.mode === 'after') {
				return referenceNode === sourceNode.nextSibling;
			}
			if (placement.mode === 'prepend') {
				return this.#getFirstBlock()?.node === sourceNode;
			}
			if (placement.mode === 'append') {
				return this.#getLastBlock()?.node === sourceNode;
			}
			return false;
		}
		static #getFirstBlock() {
			const blocks = this.#getBlocksArray();
			return blocks[0] || null;
		}
		static #getBlocksArray() {
			const blocksCollection = BX.Landing.PageObject.getBlocks?.();
			if (!blocksCollection) {
				return [];
			}
			if (Array.isArray(blocksCollection)) {
				return [...blocksCollection];
			}
			const blocks = [];
			blocksCollection.forEach?.(block => {
				blocks.push(block);
			});
			return blocks;
		}
		static #syncBlocksStorageOrder() {
			const blocksCollection = BX.Landing.PageObject.getBlocks?.();
			if (!blocksCollection) {
				return;
			}
			const blocks = this.#getBlocksArray();
			if (blocks.length <= 1) {
				return;
			}
			const orderedBlocks = blocks.map((block, index) => ({
				block,
				index
			})).sort((left, right) => {
				const leftNode = left.block?.node;
				const rightNode = right.block?.node;
				if (!(leftNode instanceof Node) || !(rightNode instanceof Node)) {
					return left.index - right.index;
				}
				const relation = leftNode.compareDocumentPosition(rightNode);
				if (relation & Node.DOCUMENT_POSITION_FOLLOWING) {
					return -1;
				}
				if (relation & Node.DOCUMENT_POSITION_PRECEDING) {
					return 1;
				}
				return left.index - right.index;
			}).map(({
				block
			}) => block);
			if (typeof blocksCollection.clear === 'function') {
				blocksCollection.clear();
			} else if (Array.isArray(blocksCollection)) {
				blocksCollection.splice(0, blocksCollection.length);
			} else {
				return;
			}
			orderedBlocks.forEach(block => {
				if (typeof blocksCollection.add === 'function') {
					blocksCollection.add(block);
				} else if (Array.isArray(blocksCollection)) {
					blocksCollection.push(block);
				}
			});
		}
		static #afterMove(block) {
			const main = BX?.Landing?.Main?.getInstance?.();
			if (typeof main?.adjustEmptyAreas === 'function') {
				main.adjustEmptyAreas();
			}
			BX.onCustomEvent('Landing.Block:onAfterMove', [block]);
			BX.onCustomEvent('BX.Landing.Block:afterMove', [block]);
			BX.onCustomEvent('BX.Landing.Copilot:onAfterMove', [block]);
		}
		static #reloadEditorWindow() {
			reloadEditorWindowHandler();
		}
		static #logInfo(message, context = {}) {
			console.info(message, this.#normalizeLogContext(context));
		}
		static #logWarning(message, context = {}) {
			console.warn(message, this.#normalizeLogContext(context));
		}
		static #logError(message, context = {}) {
			console.error(message, this.#normalizeLogContext(context));
		}
		static #normalizeLogContext(context = {}) {
			const placement = context?.placement && typeof context.placement === 'object' ? this.#normalizePlacement(context.placement) : undefined;
			return {
				component: String(context?.component || 'change_ai_site.move').trim() || 'change_ai_site.move',
				blockId: Math.max(0, parseInt(context?.blockId, 10) || 0),
				landingId: Math.max(0, parseInt(context?.landingId, 10) || 0),
				reason: String(context?.reason || '').trim(),
				placement,
				action: context?.action,
				error: context?.error
			};
		}
		static #normalizePlacement(placement) {
			const normalized = placement && typeof placement === 'object' ? placement : {};
			const mode = ['append', 'prepend', 'after', 'before'].includes(normalized.mode) ? normalized.mode : 'append';
			return {
				mode,
				blockId: Math.max(0, parseInt(normalized.blockId, 10) || 0)
			};
		}
		static #reloadHistory() {
			if (!BX?.Landing?.History?.getInstance) {
				return Promise.resolve();
			}
			const history = BX.Landing.History.getInstance();
			if (history && typeof history.reload === 'function') {
				return history.reload();
			}
			return Promise.resolve();
		}
	}
	landing_copilot_generationObserver.GenerationObserver.registerLandingIdResolver(() => ChangeAiSiteEditorSync.resolveCurrentLandingId());
	landing_copilot_generationObserver.GenerationObserver.registerPullHandler(ChangeAiSiteEditorSync);
	const __testHooks = {
		setReloadEditorWindowHandler(handler) {
			reloadEditorWindowHandler = typeof handler === 'function' ? handler : reloadCurrentWindow;
		},
		resetReloadEditorWindowHandler() {
			reloadEditorWindowHandler = reloadCurrentWindow;
		}
	};

	exports.ChangeAiSiteEditorSync = ChangeAiSiteEditorSync;
	exports.ChangeMarkupSiteEditorSync = ChangeMarkupSiteEditorSync;
	exports.__testHooks = __testHooks;

})(this.BX.Landing.Copilot = this.BX.Landing.Copilot || {}, BX.Landing, BX.Landing.Copilot, BX.Landing, BX);
//# sourceMappingURL=change-ai-site-editor-sync.bundle.js.map
