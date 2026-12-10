/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_cache, main_core_events, ui_progressbar) {
	'use strict';

	class Panel {
		#entityIds = [];
		#containerId;
		#progressBar;
		#wrapper;
		#messages;
		constructor(params) {
			const {
				entityIds,
				containerId,
				onAfterTextClick,
				messages
			} = params;
			this.#entityIds = entityIds;
			this.#containerId = containerId;
			this.#messages = messages;
			const options = this.#getProgressBarOptions();
			if (main_core.Type.isFunction(onAfterTextClick)) {
				options.clickAfterCallback = onAfterTextClick;
			}
			this.#progressBar = new ui_progressbar.ProgressBar(options);
		}
		#getProgressBarOptions() {
			const options = {
				value: 0,
				maxValue: 0,
				statusType: ui_progressbar.ProgressBar.Status.COUNTER,
				textBefore: main_core.Loc.getMessage(this.#messages.textBefore),
				textAfter: main_core.Loc.getMessage(this.#messages.textAfter),
				colorBar: '#ebcd2c',
				colorTrack: '#f2e59e'
			};
			if (main_core.Type.isArrayFilled(this.#entityIds)) {
				options.maxValue = this.#entityIds.length;
			}
			return options;
		}
		render() {
			main_core.Dom.append(this.#getWrapperElement(), this.#getContainerElement());
			this.#progressBar.renderTo(this.#wrapper);
		}
		#getWrapperElement() {
			if (!this.#wrapper) {
				// The progress panel is the whole of what a batch operation shows while it runs, so it
				// carries an anchor of its own: an e2e test has no other way of telling a batch restore
				// from two single ones, and the text inside it is a phrase of the portal language.
				this.#wrapper = main_core.Tag.render`<div class="recyclebin-list-grid-panel" data-testid="recyclebin-deletion-manager-panel"></div>`;
			}
			return this.#wrapper;
		}
		setProgress(value, maxValue = null) {
			if (maxValue !== null) {
				this.#progressBar.setMaxValue(maxValue);
			}
			this.#progressBar.update(value);
			return this;
		}
		showResult(errors, hasFailed = false) {
			let textBefore = '';
			const successCount = Math.max(this.#progressBar.getValue() - errors.length, 0);
			if (!hasFailed && successCount > 0) {
				textBefore += main_core.Loc.getMessage(this.#messages.successCount, {
					'#COUNT#': successCount
				});
			}

			// An operation that broke off is no result: every record it never confirmed stays where it was,
			// so a failure counts the whole remainder of the operation among the ones it could not do. The
			// count of the successful ones alone would read as a success even where the reasons are missing.
			const failedCount = hasFailed ? Math.max(this.#progressBar.getMaxValue() - successCount, errors.length) : errors.length;
			if (failedCount > 0) {
				if (textBefore !== '') {
					textBefore += '. ';
				}
				textBefore += main_core.Loc.getMessage(this.#messages.failedCount, {
					'#COUNT#': failedCount
				});
				this.#showErrors(errors);
			}
			this.#progressBar.setTextBefore(textBefore).setClickAfterCallback(() => this.close()).setTextAfter(main_core.Loc.getMessage('RECYCLEBIN_DM_PROGRESSBAR_CLOSE'));
			return this;
		}
		#showErrors(errors) {
			errors.forEach(error => {
				main_core.Dom.append(this.#createErrorElement(error), this.#wrapper);
			});
		}
		#createErrorElement(error) {
			// Tag.render glues the reason in as raw HTML and Text.encode lets a value that is no string
			// through as it is, so only a filled string of the answer reaches the markup.
			const reason = [error.customData?.info?.title, error.message].filter(part => main_core.Type.isStringFilled(part)).map(part => main_core.Text.encode(part)).join(': ');
			return main_core.Tag.render`<div class="recyclebin-list-grid-panel-row">${reason}</div>`;
		}
		close(force = false) {
			this.hide();
			if (force) {
				this.remove();
				return;
			}
			setTimeout(() => this.remove(), 400);
		}
		remove() {
			main_core.Dom.remove(this.#wrapper);
		}
		hide() {
			main_core.Dom.addClass(this.#wrapper, '--hidden');
		}
		#getContainerElement() {
			return document.getElementById(this.#containerId);
		}
	}

	const State = {
		intermediate: 0,
		running: 1,
		completed: 2,
		stopped: 3,
		error: 4
	};

	class Progress {
		#settings;
		#params;
		#requestIsRunning;
		#state;
		#errors = [];
		#pollTimeoutId = null;
		#processedItemCount;
		#totalItemCount;
		#panel;
		#action;
		constructor(id, settings) {
			this.#settings = settings;
			this.#action = settings.action;
			this.#panel = settings.panel;
			this.emitter = settings.emitter;
			this.#params = settings.params ?? {};
			this.startRequest = this.startRequest.bind(this);
			this.closePanel = this.closePanel.bind(this);
			this.onRequestSuccess = this.onRequestSuccess.bind(this);
			this.onRequestFailure = this.onRequestFailure.bind(this);
		}
		setParams(params) {
			this.#params = main_core.Runtime.merge(this.#params, params);
			return this;
		}
		run() {
			if (this.#state === State.stopped) {
				this.#state = State.intermediate;
			}
			this.startRequest();
		}
		stop() {
			this.#state = State.stopped;
			this.#clearScheduledPoll();
			this.emitStateChange();
		}
		startRequest() {
			this.#clearScheduledPoll();
			if (this.#state === State.stopped) {
				return;
			}
			if (this.#requestIsRunning) {
				return;
			}
			this.#requestIsRunning = true;
			this.#state = State.running;
			const data = {
				params: main_core.Type.isPlainObject(this.#params) ? this.#params : {}
			};
			main_core.ajax.runAction(this.#action, {
				data
			}).then(result => this.onRequestSuccess(result.data ?? {}), result => this.onRequestFailure(result ?? {})).catch(error => {
				console.error(error);
			});
		}
		onRequestSuccess(result) {
			this.#requestIsRunning = false;
			if (this.#state === State.stopped) {
				return;
			}
			const {
				status,
				errors,
				processedItems,
				totalItems
			} = result;
			if (status === 'ERROR') {
				this.#state = State.error;
			} else if (status === 'COMPLETED') {
				this.#state = State.completed;
			}
			if (this.#state === State.error) {
				console.error(this.#errors);
			} else {
				this.#processedItemCount = processedItems ?? 0;
				this.#totalItemCount = totalItems ?? 0;
			}
			if (main_core.Type.isArrayFilled(errors)) {
				this.#errors = [...this.#errors, ...errors];
			}
			this.refresh();
			if (this.#state === State.running) {
				this.#pollTimeoutId = setTimeout(this.startRequest, this.getTimeout());
			} else if (this.#state === State.completed && !main_core.Type.isArrayFilled(this.#errors)) {
				setTimeout(this.closePanel, this.getTimeout());
			}
			this.emitStateChange();
		}
		onRequestFailure(data) {
			this.#requestIsRunning = false;
			if (this.#state === State.stopped) {
				return;
			}
			this.#state = State.error;
			const {
				errors
			} = data;
			if (main_core.Type.isArrayFilled(errors)) {
				this.#errors = [...this.#errors, ...errors];
			}
			this.refresh();
			this.emitStateChange();
		}
		emitStateChange() {
			this.emitter.emit('ON_AUTORUN_PROCESS_STATE_CHANGE', new main_core_events.BaseEvent({
				data: {
					state: this.#state,
					processedItemCount: this.#processedItemCount,
					totalItemCount: this.#totalItemCount,
					errors: this.#errors
				}
			}));
		}
		refresh() {
			if (this.#state === State.running) {
				this.#panel.setProgress(this.#processedItemCount, this.#totalItemCount);
			} else if (this.#state === State.completed || this.#state === State.error) {
				this.#panel.setProgress(this.#processedItemCount, this.#totalItemCount).showResult(this.#errors, this.#state === State.error);
			}
		}
		#clearScheduledPoll() {
			if (this.#pollTimeoutId === null) {
				return;
			}
			clearTimeout(this.#pollTimeoutId);
			this.#pollTimeoutId = null;
		}
		getTimeout() {
			const DEFAULT_TIMEOUT = 2000;
			return main_core.Type.isNumber(this.#settings.timeout) ? this.#settings.timeout : DEFAULT_TIMEOUT;
		}
		reset() {
			this.#errors = [];
			this.#processedItemCount = 0;
			this.#totalItemCount = 0;
			this.refresh();
		}
		closePanel() {
			this.#panel.close();
		}
	}

	/**
	 * @memberOf BX.Recyclebin
	 */
	class DeletionManager {
		static items = new main_core.Cache.MemoryCache();
		id = null;
		#isRunning = false;
		#entityIds = [];
		#hasLayout;
		#progress;
		#panel = null;
		#clearLayoutTimeoutId = null;
		#settings;
		#operationHash;
		#messages;
		#action;
		#runToken = 0;
		#preparation = null;
		#pendingCancellation = null;
		static getInstance(id, settings) {
			if (!DeletionManager.items.has(id)) {
				const instance = new DeletionManager(id, settings);
				DeletionManager.items.set(id, instance);
			}
			return DeletionManager.items.get(id);
		}
		constructor(id, settings) {
			this.id = id;
			this.#settings = settings;
			this.emitter = new main_core_events.EventEmitter();
			this.emitter.setEventNamespace('Recyclebin.DeletionManager');
			this.progressChangeHandler = this.progressChangeHandler.bind(this);
		}
		setMessages(messages) {
			this.#messages = messages;
		}
		#setAction(action) {
			this.#action = action;
		}
		getId() {
			return this.id;
		}
		setEntityIds(entityIds) {
			this.#entityIds = entityIds;
			return this;
		}
		executeRestore() {
			if (this.isRunning()) {
				return;
			}
			this.#setAction('restore');
			this.layout();
			this.run();
		}
		executeDelete() {
			if (this.isRunning()) {
				return;
			}

			// A declined confirmation is rejected without a reason, and BX.Promise passes such a rejection
			// to no handler of the chain (core_promise.js), so a decline leaves the grid untouched by itself.
			// eslint-disable-next-line promise/catch-or-return -- there is no rejection here to catch
			BX.Recyclebin.confirm(main_core.Loc.getMessage('RECYCLEBIN_DM_CONFIRM_REMOVE_TITLE'), null, {
				buttonSet: [{
					text: main_core.Loc.getMessage('RECYCLEBIN_DM_CONFIRM_REMOVE_YES'),
					type: 'green',
					code: 'continue',
					default: true
				}]
			}).then(() => {
				this.#setAction('delete');
				this.layout();
				this.run();
			});
		}
		isRunning() {
			return this.#isRunning;
		}
		layout() {
			this.#cancelScheduledClearLayout();
			if (this.#hasLayout) {
				this.clearLayout();
			}
			this.#getPanel().render();
			this.#hasLayout = true;
		}
		run() {
			if (this.#isRunning) {
				return;
			}
			this.#progress?.reset();
			this.#isRunning = true;
			const runToken = ++this.#runToken;
			this.enableGridFilter(false);
			const params = {
				gridId: this.id
			};
			if (main_core.Type.isArrayFilled(this.#entityIds)) {
				params.entityIds = this.#entityIds;
			}
			const prepare = () => {
				const preparation = main_core.ajax.runAction(this.#getPrepareActionPath(), {
					data: {
						params
					}
				});
				this.#preparation = preparation;
				preparation.then(response => {
					// The operation may have been given up while the preparation was on its way; then there is
					// no panel of its own left to poll into.
					if (runToken !== this.#runToken || !this.#isRunning) {
						return;
					}
					const {
						data: {
							hash
						}
					} = response;
					if (!main_core.Type.isStringFilled(hash)) {
						this.reset();
						return;
					}
					this.#operationHash = hash;
					this.#preparation = null;
					this.#getProgress().setParams({
						hash
					}).run();
					this.emitter.subscribe('ON_AUTORUN_PROCESS_STATE_CHANGE', this.progressChangeHandler);
				}).catch(error => {
					console.error(error);

					// Same as above: an operation that was given up has had its interface back long ago.
					if (runToken === this.#runToken && this.#isRunning) {
						this.#preparation = null;
						this.reset();
					}
				});
			};
			if (this.#pendingCancellation) {
				this.#pendingCancellation.then(() => {
					if (runToken === this.#runToken && this.#isRunning) {
						prepare();
					}
				}).catch(error => {
					console.error(error);
				});
			} else {
				prepare();
			}
		}
		#getPrepareActionPath() {
			const path = 'recyclebin.api.DeletionManager';
			const action = this.#action;
			if (action === 'delete') {
				return `${path}.prepareDeletion`;
			}
			if (action === 'restore') {
				return `${path}.prepareRestore`;
			}
			throw new Error(`Unknown action: ${action}`);
		}
		#getProcessActionPath() {
			const path = 'recyclebin.api.DeletionManager';
			const action = this.#action;
			if (action === 'delete') {
				return `${path}.processDeletion`;
			}
			if (action === 'restore') {
				return `${path}.processRestore`;
			}
			throw new Error(`Unknown action: ${action}`);
		}
		getCancelActionPath() {
			const path = 'recyclebin.api.DeletionManager';
			const action = this.#action;
			if (action === 'delete') {
				return `${path}.cancelDeletion`;
			}
			if (action === 'restore') {
				return `${path}.cancelRestore`;
			}
			throw new Error(`Unknown action: ${action}`);
		}
		getOperationHash() {
			return this.#operationHash;
		}
		reset(clearLayout = true) {
			this.#runToken += 1;
			this.#operationHash = null;
			this.#isRunning = false;
			this.emitter.unsubscribe('ON_AUTORUN_PROCESS_STATE_CHANGE', this.progressChangeHandler);
			if (this.#hasLayout && clearLayout) {
				this.#scheduleClearLayout();
			}
			this.enableGridFilter(true);
			BX.Main.gridManager.reload(this.getId());
		}
		clearLayout() {
			this.#cancelScheduledClearLayout();
			if (!this.#panel) {
				return;
			}
			this.#panel.close(true);
			this.#panel = null;
			this.#progress = null;
			this.#hasLayout = false;
		}
		#scheduleClearLayout() {
			this.#cancelScheduledClearLayout();
			this.#clearLayoutTimeoutId = window.setTimeout(this.clearLayout.bind(this), 2000);
		}
		#cancelScheduledClearLayout() {
			if (this.#clearLayoutTimeoutId === null) {
				return;
			}
			window.clearTimeout(this.#clearLayoutTimeoutId);
			this.#clearLayoutTimeoutId = null;
		}
		cancel() {
			const hash = this.getOperationHash();
			const preparation = this.#preparation;
			const cancelActionPath = this.getCancelActionPath();
			const panel = this.#panel;
			this.#preparation = null;
			this.#progress?.stop();

			// The interface belongs to the manager, so the cancel gives it back itself: the progress of an
			// operation whose preparation has not answered yet does not exist and emits nothing.
			this.reset();
			this.#getPanel().hide();

			// No hash means no operation of the server to cancel, so there is nothing left to wait for.
			if (!main_core.Type.isStringFilled(hash)) {
				this.clearLayout();
				if (preparation) {
					this.#pendingCancellation = preparation.then(response => {
						const preparedHash = response?.data?.hash;
						if (main_core.Type.isStringFilled(preparedHash)) {
							return main_core.ajax.runAction(cancelActionPath, {
								data: {
									params: {
										hash: preparedHash
									}
								}
							});
						}
						return null;
					}).catch(error => {
						console.error(error);
					});
				}
				return;
			}
			this.#pendingCancellation = main_core.ajax.runAction(cancelActionPath, {
				data: {
					params: {
						hash
					}
				}
			}).then(() => {
				if (this.#panel === panel) {
					this.clearLayout();
				}
			}).catch(error => {
				console.error(error);
			});
		}
		progressChangeHandler({
			data
		}) {
			const {
				state,
				errors
			} = data;

			// The panel keeps the reasons of the failure and the action that closes it, so it stays.
			if (state === State.error) {
				this.reset(false);
				return;
			}

			// The stopped state belongs to the cancel, and the cancel gives the interface back on its own.
			if (state === State.completed) {
				this.reset(!main_core.Type.isArrayFilled(errors));
			}
		}
		#getProgress() {
			if (!this.#progress) {
				const params = {
					moduleId: this.#settings.moduleId
				};

				// A list narrowed to one type keeps the operation within the records of that type.
				if (main_core.Type.isStringFilled(this.#settings.entityType)) {
					params.entityType = this.#settings.entityType;
				}
				this.#progress = new Progress(this.id, {
					action: this.#getProcessActionPath(),
					panel: this.#getPanel(),
					emitter: this.emitter,
					params
				});
			}
			return this.#progress;
		}
		#getPanel() {
			if (!this.#panel) {
				const params = {
					entityIds: this.#entityIds,
					containerId: this.#settings.containerId,
					onAfterTextClick: this.cancel.bind(this),
					messages: this.#messages ?? []
				};
				this.#panel = new Panel(params);
			}
			return this.#panel;
		}
		resetEntityIds() {
			this.#entityIds = [];
		}
		enableGridFilter(enable) {
			const container = document.getElementById(`${this.id}_search_container`);
			if (!container) {
				return;
			}
			const className = 'main-ui-disable';
			if (enable) {
				main_core.Dom.removeClass(container, className);
			} else {
				main_core.Dom.addClass(container, className);
			}
		}
	}

	exports.DeletionManager = DeletionManager;

})(this.BX.Recyclebin = this.BX.Recyclebin || {}, BX, BX.Cache, BX.Event, BX.UI);
//# sourceMappingURL=deletion-manager.bundle.js.map
