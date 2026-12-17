/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, main_core_events, ui_stepprocessing) {
	'use strict';

	class GroupActionsStepper extends main_core_events.EventEmitter {
		static ACTION_CONTROLLER = 'tasks.task.action.group';
		static ACTION_CONTROLLER_COUNT_TASKS = 'getTotalCountTasks';
		#params;
		#action;
		#data;
		#title = null;
		#forAll = false;
		#step;
		#requestStopFunction;
		#dialogClosedFunction;
		#requestStartFunction;
		#stepCompletedFunction;
		#process = null;
		constructor(params) {
			super();
			this.setEventNamespace('BX.Tasks.GroupActionsStepper');
			this.#params = params;
			this.#action = params.action;
			this.#data = params.data;
			this.#step = params.step ?? 20;
			this.#requestStopFunction = params.requestStopFunction;
			this.#dialogClosedFunction = params.dialogClosedFunction ?? (() => {});
			this.#requestStartFunction = params.requestStartFunction ?? (() => {});
			this.#stepCompletedFunction = params.stepCompletedFunction ?? (() => {});
			this.#forAll = this.#data.forAll === 'Y';
			this.#title = this.#getTitle(this.#action);
			this.#process = this.#getProcess();
		}
		showDialog() {
			this.#process.showDialog();
			return this.#process;
		}
		closeDialog() {
			this.#process.closeDialog();
			return this;
		}
		#getProcess() {
			if (!this.#process) {
				this.#process = new ui_stepprocessing.Process({
					id: 'TaskListGroupActionsStepper',
					controller: GroupActionsStepper.ACTION_CONTROLLER,
					messages: {
						DialogTitle: main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME'),
						DialogSummary: main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_DESCRIPTION'),
						RequestCanceling: main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_CANCELING')
					},
					showButtons: {
						start: true,
						stop: true,
						close: true
					},
					dialogMaxWidth: 600,
					popupOptions: {
						resizable: false,
						draggable: false,
						disableScroll: true
					},
					handlers: {
						dialogClosed: this.#dialogClosedFunction
					}
				});
				if (main_core.Type.isFunction(this.#params.execution)) {
					this.#setInteractiveExecution();
				} else {
					if (this.#forAll) {
						this.#getTotalElements();
					}
					this.#allSteps();
				}
			}
			return this.#process;
		}
		#setInteractiveExecution() {
			const dialog = this.#process.getDialog();
			let executionPromise = null;
			let stopRequested = false;
			let closed = false;
			dialog.setHandler('start', () => {
				if (closed || executionPromise) {
					return;
				}
				let failure = null;
				executionPromise = Promise.resolve().then(() => {
					this.#requestStartFunction();
					return this.#params.execution({
						isStopped: () => stopRequested
					});
				}).catch(error => {
					failure = error;
				}).then(() => this.#requestStopFunction()).catch(error => {
					failure = error;
				}).then(() => {
					if (closed) {
						return;
					}
					if (failure) {
						dialog.setErrors([failure.message || String(failure)]);
						this.#process.setState(ui_stepprocessing.ProcessState.error);
					} else {
						this.#process.setState(ui_stepprocessing.ProcessState.completed);
						this.#process.closeDialog();
					}
				});
				this.#process.setState(ui_stepprocessing.ProcessState.running);
			});
			dialog.setHandler('stop', () => {
				if (executionPromise && !closed && !stopRequested) {
					stopRequested = true;
					this.#process.setState(ui_stepprocessing.ProcessState.canceling);
				}
			});
			dialog.setHandler('dialogClosed', () => {
				if (closed) {
					return;
				}
				closed = true;
				stopRequested = true;
				Promise.resolve(executionPromise).then(() => this.#dialogClosedFunction()).catch(error => {
					console.error('Tasks group action: failed to close the operation', error);
				});
			});
		}
		#getTotalElements() {
			this.#data.nPageSize = this.#step;
			delete this.#data.selectedIds;
			delete this.#data.forAll;

			// add spetial step for determine total sessions
			this.#process.addQueueAction({
				title: main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_COUNTING_ELEMENTS_PROGRESS'),
				action: GroupActionsStepper.ACTION_CONTROLLER_COUNT_TASKS,
				handlers: {
					StepCompleted(state, result) {
						if (state === ui_stepprocessing.ProcessResultStatus.completed) {
							const data = this.getParam('data') || [];
							// add total count in request
							if (result.TOTAL_ITEMS) {
								data.totalItems = parseInt(result.TOTAL_ITEMS, 10);
							}
							this.setParam('data', data);
						}
					}
				}
			});
		}
		#allSteps() {
			const requestStopFunction = this.#requestStopFunction;
			const stepCompletedFunction = this.#stepCompletedFunction;
			const carriesStageDeletionProgress = this.#action === 'moveanddeletestage';
			const warnings = [];
			this.#process.setHandler(ui_stepprocessing.ProcessCallback.RequestStart, this.#requestStartFunction);
			// on finish
			this.#process.setHandler(ui_stepprocessing.ProcessCallback.StateChanged, function (state) {
				if (state === ui_stepprocessing.ProcessResultStatus.completed) {
					requestStopFunction();
					if (warnings.length === 0) {
						// eslint-disable-next-line no-invalid-this
						this.closeDialog();
					}
				}
			})
			// on cancel
			.setHandler(ui_stepprocessing.ProcessCallback.RequestStop, function (actionData) {
				setTimeout(
				// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
				BX.delegate(function () {
					requestStopFunction();
					// eslint-disable-next-line no-invalid-this
					this.closeDialog();
				},
				// eslint-disable-next-line no-invalid-this
				this), 2000);
			});
			const chunkSize = this.#params.selectedIdsChunkSize;
			if (!this.#forAll && Number.isInteger(chunkSize) && chunkSize > 0) {
				this.#addSelectedTasksSteps(chunkSize, warnings);
				return;
			}
			this.#process.addQueueAction({
				title: this.#title,
				action: this.#action,
				handlers: {
					// keep total and processed in request
					StepCompleted(state, result) {
						if (carriesStageDeletionProgress && main_core.Type.isStringFilled(result.WARNING_TEXT)) {
							warnings.push(result.WARNING_TEXT);
							this.getDialog().setWarning(warnings.join('<br>'), true);
						}
						if (state === ui_stepprocessing.ProcessResultStatus.progress) {
							const data = this.getParam('data') || [];
							if (carriesStageDeletionProgress) {
								const fields = {
									TOTAL_ITEMS: 'totalItems',
									PROCESSED_ITEMS: 'processedItems',
									LAST_PROCESSED_ID: 'lastProcessedId',
									hiddenTaskCount: 'hiddenTaskCount'
								};
								Object.entries(fields).forEach(([responseField, requestField]) => {
									if (result[responseField] !== undefined) {
										data[requestField] = parseInt(result[responseField], 10);
									}
								});
							} else if (result.PROCESSED_ITEMS) {
								data.processedItems = parseInt(result.PROCESSED_ITEMS, 10);
								data.lastProcessedId = parseInt(result.LAST_PROCESSED_ID, 10);
							}
							this.setParam('data', data);
						}
						if (state === ui_stepprocessing.ProcessState.error) {
							requestStopFunction();
							this.setMessage('RequestError', result.ERRORS);
							this.getDialog().setWarning(result.WARNING_TEXT, true);
						}
						stepCompletedFunction(state, result);
					}
				}
			})
			// params
			.setParam('data', this.#data);
		}
		#addSelectedTasksSteps(chunkSize, warnings) {
			const requestStopFunction = this.#requestStopFunction;
			const stepCompletedFunction = this.#stepCompletedFunction;
			const selectedIds = this.#data.selectedIds ?? [];
			const data = {
				...this.#data
			};
			delete data.selectedIds;
			if (this.#action === 'setstage') {
				data.continueWithWarnings = 'Y';
			}
			this.#process.setParam('data', data);
			for (let offset = 0; offset < selectedIds.length; offset += chunkSize) {
				const chunk = selectedIds.slice(offset, offset + chunkSize);
				this.#process.addQueueAction({
					title: `${this.#title} (${offset + 1}–${offset + chunk.length}/${selectedIds.length})`,
					action: this.#action,
					params: {
						data: {
							selectedIds: chunk
						}
					},
					handlers: {
						StepCompleted(state, result) {
							if (main_core.Type.isStringFilled(result.WARNING_TEXT)) {
								warnings.push(result.WARNING_TEXT);
							}
							this.getDialog().setWarning(warnings.join('<br>'), true);
							if (state === ui_stepprocessing.ProcessState.error) {
								requestStopFunction();
								this.setMessage('RequestError', result.ERRORS);
							}
							stepCompletedFunction(state, result);
						}
					}
				});
			}
		}
		#getTitle(action) {
			let title = '';
			switch (action) {
				case 'unmute':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_UNMUTE');
					break;
				case 'mute':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_MUTE');
					break;
				case 'ping':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_PING');
					break;
				case 'complete':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_COMPLETE');
					break;
				case 'setdeadline':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETDEADLINE');
					break;
				case 'adjustdeadline':
				case 'substractdeadline':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_ADJUSTDEADLINE');
					break;
				case 'removedeadline':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_REMOVEDEADLINE');
					break;
				case 'settaskcontrol':
					if (this.#data.taskControlState === 'Y') {
						title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETTASKCONTROL_YES');
					} else {
						title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETTASKCONTROL');
					}
					break;
				case 'setresponsible':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETRESPONSIBLE');
					break;
				case 'setoriginator':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETORIGINATOR');
					break;
				case 'addauditor':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_ADDAUDITOR');
					break;
				case 'addaccomplice':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_ADDACCOMPLICE');
					break;
				case 'addtofavorite':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_ADDTOFAVORITE');
					break;
				case 'removefromfavorite':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_REMOVEFROMFAVORITE');
					break;
				case 'setgroup':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETGROUP');
					break;
				case 'setcollab':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETCOLLAB');
					break;
				case 'setflow':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETFLOW');
					break;
				case 'bindcrm':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_BINDCRM');
					break;
				case 'delete':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_DELETE');
					break;
				case 'setstage':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETSTAGE');
					break;
				case 'addtag':
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_ADDTAG');
					break;
				default:
					title = main_core.Loc.getMessage('TASKS_GRID_GROUP_ACTION_NONE');
			}
			return title;
		}
	}

	class GroupActionExecutor {
		#stepperFactory;
		constructor(options = {}) {
			this.#stepperFactory = options.stepperFactory ?? (params => new GroupActionsStepper(params));
		}
		execute({
			action,
			selectedIds,
			selection,
			groupId,
			ownerId,
			forAll,
			parameters = {},
			selectedIdsChunkSize,
			execution,
			onStart = () => {},
			onFinish = () => {},
			onClose = () => {},
			onStep = () => {}
		}) {
			let isClosed = false;
			const isStageSelection = selection?.mode === 'stage';
			if (selection && !['explicit', 'stage'].includes(selection.mode)) {
				throw new TypeError('Unknown task selection mode');
			}
			if (isStageSelection && !selection.sourceStageId) {
				throw new TypeError('Stage selection requires a source stage');
			}
			if (isStageSelection && Array.isArray(selectedIds) && selectedIds.length > 0) {
				throw new TypeError('Stage selection cannot contain selected task IDs');
			}
			const selectionData = isStageSelection ? {
				selectionMode: 'stage',
				sourceStageId: selection.sourceStageId,
				stagesEntityId: selection.stagesEntityId,
				boardMode: selection.boardMode,
				sprintId: selection.sprintId ?? 0,
				parentTaskId: selection.parentTaskId ?? 0
			} : {
				selectedIds
			};
			const data = {
				...parameters,
				...selectionData,
				groupId,
				ownerId: isStageSelection && selection.boardMode !== 'personal' ? 0 : ownerId,
				forAll: this.#normalizeForAll(forAll)
			};
			const stepper = this.#stepperFactory({
				action,
				data,
				selectedIdsChunkSize: isStageSelection ? undefined : selectedIdsChunkSize,
				execution,
				requestStartFunction: onStart,
				requestStopFunction: onFinish,
				stepCompletedFunction: onStep,
				dialogClosedFunction: () => {
					if (!isClosed) {
						isClosed = true;
						return onClose();
					}
					return null;
				}
			});
			return stepper.showDialog();
		}
		#normalizeForAll(forAll) {
			return forAll === true || forAll === 'Y' ? 'Y' : 'N';
		}
	}

	exports.GroupActionExecutor = GroupActionExecutor;
	exports.GroupActionsStepper = GroupActionsStepper;

})(this.BX.Tasks = this.BX.Tasks || {}, BX, BX.Event, BX.UI.StepProcessing);
//# sourceMappingURL=group-actions-stepper.bundle.js.map
