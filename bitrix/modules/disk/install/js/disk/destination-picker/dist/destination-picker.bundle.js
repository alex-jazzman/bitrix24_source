/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core, main_popup) {
	'use strict';

	const DESTINATION_PICKER_MAX_SELECTION = 100;
	const INTERNAL_EXTENSION = 'disk.destination-picker.internal';
	const OPERATIONS = Object.freeze(['move', 'copy']);
	const BOOTSTRAP_TIMEOUT = 30000;
	const DIALOG_LABELS = Object.freeze({
		move: 'DISK_DESTINATION_PICKER_DIALOG_MOVE',
		copy: 'DISK_DESTINATION_PICKER_DIALOG_COPY'
	});
	const ERROR_MESSAGES = Object.freeze({
		invalid_params: 'DestinationPicker: open() needs either a positive objectId or 2 to 100 unique positive objectIds,' + ' and an operation of "move" or "copy"',
		already_open: 'DestinationPicker: a destination picker session is already open on this page',
		bootstrap_failed: 'DestinationPicker: the internal destination picker bundle failed to load'
	});
	let sharedState = 'idle';
	let activeInstance = null;
	let internalPromise = null;
	let internalApi = null;
	let bootstrapTimeout = BOOTSTRAP_TIMEOUT;
	function ensureInternal() {
		if (internalApi) {
			return Promise.resolve(internalApi);
		}
		if (!internalPromise) {
			internalPromise = main_core.Runtime.loadExtension(INTERNAL_EXTENSION).then(exports => {
				if (!exports || !main_core.Type.isFunction(exports.mountDestinationPickerApp)) {
					throw new Error('DestinationPicker: internal extension is missing its API');
				}
				internalApi = exports;
				return internalApi;
			}).catch(error => {
				internalPromise = null;
				throw error;
			});
		}
		return internalPromise;
	}
	function guard(name, callback, argument) {
		if (!main_core.Type.isFunction(callback)) {
			return;
		}
		try {
			callback(argument);
		} catch (error) {
			console.error(`DestinationPicker: "${name}" callback threw`, error);
		}
	}
	function callbackFrom(value) {
		return main_core.Type.isFunction(value) ? value : null;
	}
	function toError(code) {
		return {
			code,
			message: ERROR_MESSAGES[code]
		};
	}
	function isPositiveInteger(value) {
		return main_core.Type.isNumber(value) && Number.isInteger(value) && value > 0;
	}
	function isValidSelection(objectIds) {
		return main_core.Type.isArray(objectIds) && objectIds.length >= 2 && objectIds.length <= DESTINATION_PICKER_MAX_SELECTION && objectIds.every(id => isPositiveInteger(id)) && new Set(objectIds).size === objectIds.length;
	}
	function isValidParams(params) {
		const hasSingle = params.objectId !== undefined;
		const hasGroup = params.objectIds !== undefined;
		if (hasSingle === hasGroup) {
			return false;
		}
		return (hasSingle ? isPositiveInteger(params.objectId) : isValidSelection(params.objectIds)) && main_core.Type.isStringFilled(params.operation) && OPERATIONS.includes(params.operation);
	}
	function selectionOf(params) {
		return params.objectIds === undefined ? [params.objectId] : [...params.objectIds];
	}
	function copyApplied(result) {
		const destination = {
			id: result.destination.id,
			name: result.destination.name
		};
		if (main_core.Type.isArray(result.objects)) {
			return {
				objects: result.objects.map(object => ({
					id: object.id,
					name: object.name,
					isFolder: object.isFolder
				})),
				destination,
				total: result.total,
				failures: result.failures.map(failure => ({
					objectId: failure.objectId,
					name: failure.name,
					code: failure.code,
					message: failure.message
				}))
			};
		}
		return {
			object: {
				id: result.object.id,
				name: result.object.name,
				isFolder: result.object.isFolder
			},
			destination
		};
	}
	function captureCallbacks(params) {
		return {
			onOpen: callbackFrom(params.onOpen),
			onApply: callbackFrom(params.onApply),
			onCancel: callbackFrom(params.onCancel),
			onTargetGone: callbackFrom(params.onTargetGone),
			onFolderCreated: callbackFrom(params.onFolderCreated),
			onClose: callbackFrom(params.onClose),
			onError: callbackFrom(params.onError)
		};
	}
	function getFocusableInitiator(provided) {
		if (main_core.Type.isDomNode(provided)) {
			return provided;
		}
		const active = document.activeElement;
		if (main_core.Type.isDomNode(active) && active !== document.body) {
			return active;
		}
		return null;
	}
	class DestinationPicker {
		#objectIds = [];
		#objectName = '';
		#operation = 'move';
		#callbacks = null;
		#bootstrapTimer = null;
		#popup = null;
		#appHandle = null;
		#initiator = null;
		#pendingResult = null;
		#tearingDown = false;
		#sessionId = 0;
		open(params) {
			const options = main_core.Type.isPlainObject(params) ? params : {};
			if (sharedState !== 'idle') {
				guard('onError', callbackFrom(options.onError), toError('already_open'));
				return;
			}
			if (!isValidParams(options)) {
				guard('onError', callbackFrom(options.onError), toError('invalid_params'));
				return;
			}
			this.#objectIds = selectionOf(options);
			const objectName = options.objectName;
			this.#objectName = this.#objectIds.length === 1 && main_core.Type.isStringFilled(objectName) ? objectName : '';
			this.#operation = options.operation;
			this.#callbacks = captureCallbacks(options);
			this.#initiator = getFocusableInitiator(options.initiator);
			this.#pendingResult = null;
			this.#tearingDown = false;
			sharedState = 'bootstrapping';
			activeInstance = this;
			const sessionId = ++this.#sessionId;
			this.#startBootstrapTimer(sessionId);
			ensureInternal().then(internal => this.#handleInternalReady(sessionId, internal)).catch(() => this.#handleBootstrapFailed(sessionId));
		}
		close() {
			if (activeInstance !== this || !['bootstrapping', 'open'].includes(sharedState)) {
				return;
			}
			this.#runClose('cancel');
		}
		#startBootstrapTimer(sessionId) {
			this.#bootstrapTimer = setTimeout(() => {
				this.#bootstrapTimer = null;
				internalPromise = null;
				this.#handleBootstrapFailed(sessionId);
			}, bootstrapTimeout);
		}
		#clearBootstrapTimer() {
			if (this.#bootstrapTimer !== null) {
				clearTimeout(this.#bootstrapTimer);
				this.#bootstrapTimer = null;
			}
		}
		#handleInternalReady(sessionId, internal) {
			if (!this.#isCurrentSession(sessionId, 'bootstrapping')) {
				return;
			}
			this.#clearBootstrapTimer();
			const container = main_core.Tag.render`<div class="disk-destination-picker" tabindex="-1" data-testid="disk-move-copy-root"></div>`;
			this.#popup = this.#createPopup(container);
			this.#appHandle = internal.mountDestinationPickerApp(container, {});
			this.#popup.show();
			this.#focusContainer(container);
			this.#startSession(sessionId);
			sharedState = 'open';
			guard('onOpen', this.#callbacks?.onOpen ?? null, {
				container
			});
		}
		#startSession(sessionId) {
			this.#appHandle?.start({
				objectIds: [...this.#objectIds],
				operation: this.#operation,
				objectName: this.#objectName,
				callbacks: {
					emitApply: result => {
						this.#handleApply(sessionId, result);
					},
					emitTargetGone: payload => this.#handleTargetGone(sessionId, payload),
					emitFolderCreated: payload => {
						this.#handleFolderCreated(sessionId, payload);
					},
					requestCancel: () => this.#runClose('cancel')
				}
			});
		}
		#handleApply(sessionId, result) {
			if (!this.#isCurrentSession(sessionId, 'open')) {
				return;
			}
			this.#pendingResult = copyApplied(result);
			this.#runClose('apply');
		}
		#handleTargetGone(sessionId, payload) {
			if (!this.#isCurrentSession(sessionId, 'open')) {
				return;
			}
			guard('onTargetGone', this.#callbacks?.onTargetGone ?? null, {
				objectId: payload.objectId,
				folderId: payload.folderId
			});
		}
		#handleFolderCreated(sessionId, payload) {
			if (!this.#isCurrentSession(sessionId, 'open')) {
				return;
			}
			guard('onFolderCreated', this.#callbacks?.onFolderCreated ?? null, {
				folderId: payload.folderId,
				parentFolderId: payload.parentFolderId
			});
		}
		#handleBootstrapFailed(sessionId) {
			if (!this.#isCurrentSession(sessionId, 'bootstrapping')) {
				return;
			}
			const onError = this.#callbacks?.onError ?? null;
			this.#tearingDown = true;
			sharedState = 'closing';
			this.#sessionId++;
			try {
				this.#teardownResources();
				this.#restoreFocus();
			} finally {
				this.#resetSession();
				activeInstance = null;
				sharedState = 'idle';
			}
			guard('onError', onError, toError('bootstrap_failed'));
		}
		#isCurrentSession(sessionId, expectedState) {
			return activeInstance === this && sessionId === this.#sessionId && (expectedState === undefined || sharedState === expectedState);
		}
		#createPopup(container) {
			return new main_popup.Popup({
				className: 'disk-destination-picker-popup --ui-context-edge-dark',
				ariaLabel: main_core.Loc.getMessage(DIALOG_LABELS[this.#operation]) ?? '',
				content: container,
				padding: 0,
				contentPadding: 0,
				closeIcon: false,
				closeByEsc: true,
				autoHide: false,
				overlay: {
					backgroundColor: 'rgba(0, 32, 78, 0.46)',
					opacity: 100
				},
				cacheable: false,
				angle: false,
				focusTrap: {
					initialFocus: ['[data-autofocus]', 'container'],
					restoreFocus: false
				},
				events: {
					onPopupClose: () => this.#handlePopupClose()
				}
			});
		}
		#focusContainer(container) {
			try {
				container.focus();
			} catch {
			}
		}
		#handlePopupClose() {
			if (this.#tearingDown) {
				return;
			}
			this.#runClose('cancel');
		}
		#runClose(outcome) {
			if (this.#tearingDown || sharedState === 'closing' || sharedState === 'idle') {
				return;
			}
			this.#tearingDown = true;
			sharedState = 'closing';
			this.#sessionId++;
			this.#fireOutcome(outcome);
			const onClose = this.#callbacks?.onClose ?? null;
			try {
				this.#teardownResources();
				this.#restoreFocus();
			} finally {
				this.#resetSession();
				activeInstance = null;
				sharedState = 'idle';
			}
			guard('onClose', onClose);
		}
		#fireOutcome(outcome) {
			if (outcome === 'apply') {
				guard('onApply', this.#callbacks?.onApply ?? null, this.#pendingResult);
				return;
			}
			guard('onCancel', this.#callbacks?.onCancel ?? null);
		}
		#teardownResources() {
			const steps = [() => this.#appHandle?.notifyClosing(), () => this.#appHandle?.unmount(), () => this.#popup?.destroy()];
			steps.forEach(step => {
				try {
					step();
				} catch (error) {
					console.error('DestinationPicker: teardown step failed', error);
				}
			});
		}
		#restoreFocus() {
			const initiator = this.#initiator;
			if (main_core.Type.isDomNode(initiator) && document.body.contains(initiator) && main_core.Type.isFunction(initiator.focus)) {
				try {
					initiator.focus();
				} catch {
				}
			}
		}
		#resetSession() {
			this.#clearBootstrapTimer();
			this.#objectIds = [];
			this.#objectName = '';
			this.#operation = 'move';
			this.#callbacks = null;
			this.#popup = null;
			this.#appHandle = null;
			this.#initiator = null;
			this.#pendingResult = null;
			this.#tearingDown = false;
		}
	}

	exports.DESTINATION_PICKER_MAX_SELECTION = DESTINATION_PICKER_MAX_SELECTION;
	exports.DestinationPicker = DestinationPicker;

})(this.BX.Disk.DestinationPicker = this.BX.Disk.DestinationPicker || {}, BX, BX.Main);
//# sourceMappingURL=destination-picker.bundle.js.map
