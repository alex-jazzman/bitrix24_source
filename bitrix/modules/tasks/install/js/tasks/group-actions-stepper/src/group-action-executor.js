import { type Action, type InteractiveExecution, GroupActionsStepper } from './group-actions-stepper';

type GroupActionParameters = {
	[parameter: string]: mixed,
};

type TaskSelection = {
	mode: 'explicit' | 'stage',
	sourceStageId?: number | string,
	stagesEntityId?: number | string,
	boardMode?: string,
	groupId?: number | string,
	ownerId?: number | string,
	sprintId?: number | string,
	parentTaskId?: number | string,
};

type GroupActionExecution = {
	action: string,
	selectedIds?: Array<number | string>,
	selection?: TaskSelection,
	groupId: number | string,
	ownerId: number | string,
	forAll: boolean | string,
	parameters?: GroupActionParameters,
	selectedIdsChunkSize?: number,
	execution?: InteractiveExecution,
	onStart?: () => mixed,
	onFinish?: () => mixed,
	onClose?: () => mixed,
	onStep?: (state: string, result: Object) => mixed,
};

type Stepper = {
	showDialog: () => mixed,
};

type StepperFactory = (params: {
	action: string,
	data: Action,
	selectedIdsChunkSize?: number,
	execution?: InteractiveExecution,
	requestStartFunction: () => mixed,
	requestStopFunction: () => mixed,
	dialogClosedFunction: () => mixed,
	stepCompletedFunction: (state: string, result: Object) => mixed,
}) => Stepper;

type GroupActionExecutorOptions = {
	stepperFactory?: StepperFactory,
};

export class GroupActionExecutor
{
	#stepperFactory: StepperFactory;

	constructor(options: GroupActionExecutorOptions = {})
	{
		this.#stepperFactory = options.stepperFactory ?? ((params) => new GroupActionsStepper(params));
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
		onStep = () => {},
	}: GroupActionExecution): mixed
	{
		let isClosed = false;
		const isStageSelection = selection?.mode === 'stage';
		if (selection && !['explicit', 'stage'].includes(selection.mode))
		{
			throw new TypeError('Unknown task selection mode');
		}

		if (isStageSelection && !selection.sourceStageId)
		{
			throw new TypeError('Stage selection requires a source stage');
		}

		if (isStageSelection && Array.isArray(selectedIds) && selectedIds.length > 0)
		{
			throw new TypeError('Stage selection cannot contain selected task IDs');
		}

		const selectionData = isStageSelection
			? {
				selectionMode: 'stage',
				sourceStageId: selection.sourceStageId,
				stagesEntityId: selection.stagesEntityId,
				boardMode: selection.boardMode,
				sprintId: selection.sprintId ?? 0,
				parentTaskId: selection.parentTaskId ?? 0,
			}
			: { selectedIds }
		;
		const data: Action = {
			...parameters,
			...selectionData,
			groupId,
			ownerId: isStageSelection && selection.boardMode !== 'personal' ? 0 : ownerId,
			forAll: this.#normalizeForAll(forAll),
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
				if (!isClosed)
				{
					isClosed = true;

					return onClose();
				}

				return null;
			},
		});

		return stepper.showDialog();
	}

	#normalizeForAll(forAll: boolean | string): string
	{
		return forAll === true || forAll === 'Y' ? 'Y' : 'N';
	}
}
