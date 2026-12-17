import { Loc, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Process, ProcessCallback, ProcessResultStatus, ProcessState } from 'ui.stepprocessing';

export type InteractiveExecution = (context: { isStopped: () => boolean }) => Promise<void> | void;

type Params = {
	action: string,
	data: Action,
	step?: number,
	selectedIdsChunkSize?: number,
	execution?: InteractiveExecution,
	requestStartFunction?: Function,
	requestStopFunction: Function,
	dialogClosedFunction?: Function,
	stepCompletedFunction?: Function,
};

export type Action = {
	[parameter: string]: mixed,
	forAll: string,
	groupId: number | string,
	ownerId?: number | string,
	selectedIds?: Array<number | string>,
	setDeadline?: string,
	num?: number,
	type?: string,
	taskControlState?: string,
	responsibleId?: number,
	originatorId?: number,
	auditorId?: number,
	accompliceId?: number,
	specifyGroupId?: number,
};

export class GroupActionsStepper extends EventEmitter
{
	static ACTION_CONTROLLER = 'tasks.task.action.group';
	static ACTION_CONTROLLER_COUNT_TASKS = 'getTotalCountTasks';

	#params: Params;
	#action: string;
	#data: Action;
	#title: ?string = null;
	#forAll: ?boolean = false;
	#step: number;
	#requestStopFunction: Function;
	#dialogClosedFunction: Function;
	#requestStartFunction: Function;
	#stepCompletedFunction: Function;

	#process: ?Process = null;

	constructor(params: Params)
	{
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

	showDialog(): Process
	{
		this.#process.showDialog();

		return this.#process;
	}

	closeDialog(): Process
	{
		this.#process.closeDialog();

		return this;
	}

	#getProcess(): Process
	{
		if (!this.#process)
		{
			this.#process = new Process({
				id: 'TaskListGroupActionsStepper',
				controller: GroupActionsStepper.ACTION_CONTROLLER,
				messages:
				{
					DialogTitle: Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME'),
					DialogSummary: Loc.getMessage('TASKS_GRID_GROUP_ACTION_DESCRIPTION'),
					RequestCanceling: Loc.getMessage('TASKS_GRID_GROUP_ACTION_CANCELING'),
				},
				showButtons:
				{
					start: true,
					stop: true,
					close: true,
				},
				dialogMaxWidth: 600,
				popupOptions:
				{
					resizable: false,
					draggable: false,
					disableScroll: true,
				},
				handlers: {
					dialogClosed: this.#dialogClosedFunction,
				},
			});

			if (Type.isFunction(this.#params.execution))
			{
				this.#setInteractiveExecution();
			}
			else
			{
				if (this.#forAll)
				{
					this.#getTotalElements();
				}

				this.#allSteps();
			}
		}

		return this.#process;
	}

	#setInteractiveExecution(): void
	{
		const dialog = this.#process.getDialog();
		let executionPromise = null;
		let stopRequested = false;
		let closed = false;

		dialog.setHandler('start', () => {
			if (closed || executionPromise)
			{
				return;
			}

			let failure = null;
			executionPromise = Promise.resolve()
				.then(() => {
					this.#requestStartFunction();

					return this.#params.execution({ isStopped: () => stopRequested });
				})
				.catch((error) => {
					failure = error;
				})
				.then(() => this.#requestStopFunction())
				.catch((error) => {
					failure = error;
				})
				.then(() => {
					if (closed)
					{
						return;
					}

					if (failure)
					{
						dialog.setErrors([failure.message || String(failure)]);
						this.#process.setState(ProcessState.error);
					}
					else
					{
						this.#process.setState(ProcessState.completed);
						this.#process.closeDialog();
					}
				})
			;
			this.#process.setState(ProcessState.running);
		});
		dialog.setHandler('stop', () => {
			if (executionPromise && !closed && !stopRequested)
			{
				stopRequested = true;
				this.#process.setState(ProcessState.canceling);
			}
		});
		dialog.setHandler('dialogClosed', () => {
			if (closed)
			{
				return;
			}

			closed = true;
			stopRequested = true;
			Promise.resolve(executionPromise)
				.then(() => this.#dialogClosedFunction())
				.catch((error) => {
					console.error('Tasks group action: failed to close the operation', error);
				})
			;
		});
	}

	#getTotalElements(): void
	{
		this.#data.nPageSize = this.#step;
		delete this.#data.selectedIds;
		delete this.#data.forAll;

		// add spetial step for determine total sessions
		this.#process.addQueueAction({
			title: Loc.getMessage('TASKS_GRID_GROUP_ACTION_COUNTING_ELEMENTS_PROGRESS'),
			action: GroupActionsStepper.ACTION_CONTROLLER_COUNT_TASKS,
			handlers:
			{
				StepCompleted(state, result)
				{
					if (state === ProcessResultStatus.completed)
					{
						const data = this.getParam('data') || [];
						// add total count in request
						if (result.TOTAL_ITEMS)
						{
							data.totalItems = parseInt(result.TOTAL_ITEMS, 10);
						}

						this.setParam('data', data);
					}
				},
			},
		});
	}

	#allSteps(): void
	{
		const requestStopFunction = this.#requestStopFunction;
		const stepCompletedFunction = this.#stepCompletedFunction;
		const carriesStageDeletionProgress = this.#action === 'moveanddeletestage';
		const warnings = [];
		this.#process.setHandler(ProcessCallback.RequestStart, this.#requestStartFunction);
		// on finish
		this.#process.setHandler(
			ProcessCallback.StateChanged,
			function(state)
			{
				if (state === ProcessResultStatus.completed)
				{
					requestStopFunction();
					if (warnings.length === 0)
					{
						// eslint-disable-next-line no-invalid-this
						this.closeDialog();
					}
				}
			},
		)
			// on cancel
			.setHandler(
				ProcessCallback.RequestStop,
				function(actionData)
				{
					setTimeout(
						// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
						BX.delegate(
							function()
							{
								requestStopFunction();
								// eslint-disable-next-line no-invalid-this
								this.closeDialog();
							},
							// eslint-disable-next-line no-invalid-this
							this,
						),
						2000,
					);
				},
			);

		const chunkSize = this.#params.selectedIdsChunkSize;
		if (!this.#forAll && Number.isInteger(chunkSize) && chunkSize > 0)
		{
			this.#addSelectedTasksSteps(chunkSize, warnings);

			return;
		}

		this.#process.addQueueAction({
			title: this.#title,
			action: this.#action,
			handlers: {
				// keep total and processed in request
				StepCompleted(state, result)
				{
					if (carriesStageDeletionProgress && Type.isStringFilled(result.WARNING_TEXT))
					{
						warnings.push(result.WARNING_TEXT);
						this.getDialog().setWarning(warnings.join('<br>'), true);
					}

					if (state === ProcessResultStatus.progress)
					{
						const data = this.getParam('data') || [];

						if (carriesStageDeletionProgress)
						{
							const fields = {
								TOTAL_ITEMS: 'totalItems',
								PROCESSED_ITEMS: 'processedItems',
								LAST_PROCESSED_ID: 'lastProcessedId',
								hiddenTaskCount: 'hiddenTaskCount',
							};
							Object.entries(fields).forEach(([responseField, requestField]) => {
								if (result[responseField] !== undefined)
								{
									data[requestField] = parseInt(result[responseField], 10);
								}
							});
						}
						else if (result.PROCESSED_ITEMS)
						{
							data.processedItems = parseInt(result.PROCESSED_ITEMS, 10);
							data.lastProcessedId = parseInt(result.LAST_PROCESSED_ID, 10);
						}

						this.setParam('data', data);
					}

					if (state === ProcessState.error)
					{
						requestStopFunction();
						this.setMessage('RequestError', result.ERRORS);
						this.getDialog().setWarning(result.WARNING_TEXT, true);
					}

					stepCompletedFunction(state, result);
				},
			},
		})
			// params
			.setParam('data', this.#data)
		;
	}

	#addSelectedTasksSteps(chunkSize: number, warnings: Array<string>): void
	{
		const requestStopFunction = this.#requestStopFunction;
		const stepCompletedFunction = this.#stepCompletedFunction;
		const selectedIds = this.#data.selectedIds ?? [];
		const data = { ...this.#data };
		delete data.selectedIds;
		if (this.#action === 'setstage')
		{
			data.continueWithWarnings = 'Y';
		}
		this.#process.setParam('data', data);
		for (let offset = 0; offset < selectedIds.length; offset += chunkSize)
		{
			const chunk = selectedIds.slice(offset, offset + chunkSize);
			this.#process.addQueueAction({
				title: `${this.#title} (${offset + 1}–${offset + chunk.length}/${selectedIds.length})`,
				action: this.#action,
				params: { data: { selectedIds: chunk } },
				handlers: {
					StepCompleted(state, result)
					{
						if (Type.isStringFilled(result.WARNING_TEXT))
						{
							warnings.push(result.WARNING_TEXT);
						}
						this.getDialog().setWarning(warnings.join('<br>'), true);
						if (state === ProcessState.error)
						{
							requestStopFunction();
							this.setMessage('RequestError', result.ERRORS);
						}

						stepCompletedFunction(state, result);
					},
				},
			});
		}
	}

	#getTitle(action: string): string
	{
		let title = '';

		switch (action)
		{
			case 'unmute':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_UNMUTE');
				break;
			case 'mute':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_MUTE');
				break;
			case 'ping':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_PING');
				break;
			case 'complete':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_COMPLETE');
				break;
			case 'setdeadline':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETDEADLINE');
				break;
			case 'adjustdeadline':
			case 'substractdeadline':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_ADJUSTDEADLINE');
				break;
			case 'removedeadline':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_REMOVEDEADLINE');
				break;
			case 'settaskcontrol':
				if (this.#data.taskControlState === 'Y')
				{
					title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETTASKCONTROL_YES');
				}
				else
				{
					title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETTASKCONTROL');
				}
				break;
			case 'setresponsible':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETRESPONSIBLE');
				break;
			case 'setoriginator':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETORIGINATOR');
				break;
			case 'addauditor':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_ADDAUDITOR');
				break;
			case 'addaccomplice':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_ADDACCOMPLICE');
				break;
			case 'addtofavorite':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_ADDTOFAVORITE');
				break;
			case 'removefromfavorite':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_REMOVEFROMFAVORITE');
				break;
			case 'setgroup':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETGROUP');
				break;
			case 'setcollab':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETCOLLAB');
				break;
			case 'setflow':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETFLOW');
				break;
			case 'bindcrm':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_BINDCRM');
				break;
			case 'delete':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_DELETE');
				break;
			case 'setstage':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_SETSTAGE');
				break;
			case 'addtag':
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NAME_ADDTAG');
				break;
			default:
				title = Loc.getMessage('TASKS_GRID_GROUP_ACTION_NONE');
		}

		return title;
	}
}
