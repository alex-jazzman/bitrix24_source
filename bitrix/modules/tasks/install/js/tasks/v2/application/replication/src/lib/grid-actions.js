import { Loc, Runtime } from 'main.core';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

import { BatchService, type BatchScope } from './batch-service';
import { BatchAction, RowAction } from './batch';

const Pause = 'replication_pause';
const Resume = 'replication_resume';
const SafeBatchErrorCodes = new Set([
	'TASKS_REGULAR_BATCH_LIMIT_EXCEEDED',
	'TASKS_REGULAR_BATCH_ARGUMENT_LIMIT_EXCEEDED',
]);

type Context = {
	gridId: string,
	getFilter: () => Object,
	onApplied: (summary: Object) => void,
	onOpenTemplate: (templateId: number, openField?: string) => void,
	onOpenRepeat: (templateId: number) => void,
};

/**
 * JS applier for the section's group actions (analogous to `BX.Tasks.GridActions`
 * from the task list).
 *
 * Registered as `BX.Tasks.V2.Replication` - the standard grid panel's ONCHANGE
 * callbacks (dropdown items and the "Apply" button) reference these methods. The
 * section is a Vue SPA (`AJAX_MODE => 'N'`), so execution goes not through
 * `Panel::processRequest` but through the ready batch endpoints (`Replication.Batch.*`).
 */
export class ReplicationGridActions
{
	#gridId: string;
	#getFilter: () => Object;
	#onApplied: (summary: Object) => void;
	#onOpenTemplate: (templateId: number, openField?: string) => void;
	#onOpenRepeat: (templateId: number) => void;
	#currentAction: ?string = null;
	#batchService: BatchService;

	constructor({ gridId, getFilter, onApplied, onOpenTemplate, onOpenRepeat }: Context)
	{
		this.#gridId = gridId;
		this.#getFilter = getFilter ?? (() => ({}));
		this.#onApplied = onApplied ?? (() => {});
		this.#onOpenTemplate = onOpenTemplate ?? (() => {});
		this.#onOpenRepeat = onOpenRepeat ?? (() => {});
		this.#batchService = new BatchService();
	}

	/**
	 * Entry point for the native grid row menu (TPL-D1): each item's ONCLICK is
	 * `BX.Tasks.V2.Replication.runRowAction('<actionId>', templateId)`. No frontend
	 * rights check - the server already hid unavailable items and a race is caught by
	 * the per-row batch status. Single actions reuse the group batch path (one id).
	 */
	runRowAction(actionId: string, templateId: number): void
	{
		const id = Number(templateId);
		const scope: BatchScope = { ids: [id] };

		switch (actionId)
		{
			case RowAction.OpenTemplate:
				this.#onOpenTemplate(id);
				break;
			case RowAction.EditRepeat:
				// same path as the CONDITION cell click (ConditionField -> open-repeat):
				// open the template card with the replication sheet expanded
				this.#onOpenRepeat(id);
				break;
			case RowAction.Pause:
				void this.#applyState(scope, false);
				break;
			case RowAction.Resume:
				void this.#applyState(scope, true);
				break;
			case RowAction.Delete:
				this.#confirmDelete(scope);
				break;
			default:
				break;
		}
	}

	/**
	 * The "+" of an empty PROJECT cell (rendered server-side by ReplicationRowService): assigns
	 * a project to the one rule through the same batch path as the group action, with the
	 * selector anchored at the clicked button instead of the panel's "Apply".
	 */
	openProjectSelector(templateId: number, target: HTMLElement): void
	{
		const id = Number(templateId);
		if (!Number.isInteger(id) || id <= 0)
		{
			return;
		}

		void this.#openSelector(
			'project',
			false,
			(ids: number[]) => this.#run({ ids: [id] }, BatchAction.MoveToProject, { groupId: ids[0] }),
			target,
		);
	}

	setGroupAction(value: ?string): void
	{
		this.#currentAction = value ?? null;
	}

	applyGroupAction(): void
	{
		const action = this.#currentAction;
		if (!action)
		{
			return;
		}

		const forAll = this.#isForAll();
		const selectedIds = forAll ? [] : this.#getSelectedIds();
		if (!forAll && selectedIds.length === 0)
		{
			return;
		}

		const scope: BatchScope = forAll
			? { forAll: true, filter: this.#getFilter() }
			: { ids: selectedIds };

		switch (action)
		{
			case Pause:
				void this.#applyState(scope, false);
				break;
			case Resume:
				void this.#applyState(scope, true);
				break;
			case BatchAction.Delete:
				this.#confirmDelete(scope);
				break;
			case BatchAction.ChangeResponsible:
				void this.#openSelector('user', false, (ids) => this.#run(scope, action, { userIds: ids }));
				break;
			case BatchAction.ChangeOriginator:
				void this.#openSelector('user', false, (ids) => this.#run(scope, action, { userId: ids[0] }));
				break;
			case BatchAction.ChangeAccomplices:
			case BatchAction.ChangeAuditors:
				void this.#openSelector('user', true, (ids) => this.#run(scope, action, { userIds: ids }));
				break;
			case BatchAction.MoveToProject:
				void this.#openSelector('project', false, (ids) => this.#run(scope, action, { groupId: ids[0] }));
				break;
			default:
				break;
		}
	}

	#getGridInstance(): ?Object
	{
		return BX.Main?.gridManager?.getInstanceById?.(this.#gridId) ?? null;
	}

	#getSelectedIds(): number[]
	{
		const ids = this.#getGridInstance()?.getRows?.().getSelectedIds?.() ?? [];

		return ids.map((id: string | number) => Number(id)).filter((id: number) => id > 0);
	}

	#isForAll(): boolean
	{
		return this.#getGridInstance()?.getActionsPanel?.().getForAllCheckbox?.()?.checked === true;
	}

	#getApplyAnchor(): HTMLElement
	{
		const container = this.#getGridInstance()?.getContainer?.() ?? document.getElementById(this.#gridId);

		return container?.querySelector('.ui-btn-primary') ?? container ?? document.body;
	}

	/**
	 * The selector is needed only by a few group actions, and it pulls the whole
	 * `ui.entity-selector` graph - so it is loaded on demand instead of with the section.
	 */
	async #openSelector(
		entityId: string,
		multiple: boolean,
		onPick: (ids: number[]) => void,
		anchor: ?HTMLElement = null,
	): Promise<void>
	{
		const { EntitySelectorDialog } = await Runtime.loadExtension('tasks.v2.lib.entity-selector-dialog');

		const anchorNode = anchor ?? this.#getApplyAnchor();
		let handled = false;
		const dialog = new EntitySelectorDialog({
			multiple,
			dropdownMode: true,
			entities: [{ id: entityId }],
			events: {
				onShow: () => this.#setExpanded(anchorNode, true),
				'Item:onSelect': (event: Object) => {
					if (multiple)
					{
						return;
					}

					handled = true;
					const id = Number(event.getData().item.getId());
					dialog.hide();
					onPick([id]);
				},
				onHide: () => {
					this.#setExpanded(anchorNode, false);

					if (!multiple || handled)
					{
						return;
					}

					handled = true;
					const ids = dialog
						.getSelectedItems()
						.map((item: Object) => Number(item.getId()))
						.filter((id: number) => id > 0);

					if (ids.length > 0)
					{
						onPick(ids);
					}
				},
			},
		});

		dialog.showTo(anchorNode);
	}

	#setExpanded(node: ?HTMLElement, expanded: boolean): void
	{
		if (node?.hasAttribute?.('aria-expanded'))
		{
			node.setAttribute('aria-expanded', expanded ? 'true' : 'false');
		}
	}

	#confirmDelete(scope: BatchScope): void
	{
		// one dialog for both paths (row menu and panel): singular for a single row,
		// plural for a group / whole slice. Already created tasks are kept (AC-S-042).
		const isSingle = (scope.ids?.length ?? 0) === 1;

		MessageBox.show({
			useAirDesign: true,
			title: Loc.getMessage(isSingle
				? 'TASKS_V2_REPLICATION_ROW_DELETE_TITLE'
				: 'TASKS_V2_REPLICATION_GROUP_DELETE_TITLE'),
			message: Loc.getMessage(isSingle
				? 'TASKS_V2_REPLICATION_ROW_DELETE_MESSAGE'
				: 'TASKS_V2_REPLICATION_GROUP_DELETE_MESSAGE'),
			buttons: MessageBoxButtons.OK_CANCEL,
			okCaption: Loc.getMessage('TASKS_V2_REPLICATION_GROUP_DELETE_OK'),
			onOk: async () => {
				await this.#run(scope, BatchAction.Delete);

				return true;
			},
		});
	}

	async #applyState(scope: BatchScope, replicate: boolean): Promise<void>
	{
		await this.#execute(() => this.#batchService.setReplicateState(scope, replicate));
	}

	async #run(scope: BatchScope, action: string, payload: Object = {}): Promise<void>
	{
		await this.#execute(() => this.#batchService.run(scope, action, payload));
	}

	async #execute(request: () => Promise<Object>): Promise<void>
	{
		try
		{
			this.#applyResult(await request());
		}
		catch (error)
		{
			this.#currentAction = null;
			this.#notifyText(this.#requestErrorText(error));
		}
	}

	#applyResult(summary: Object): void
	{
		this.#notify(summary);
		this.#currentAction = null;
		this.#onApplied(summary);
	}

	#notify(summary: Object): void
	{
		this.#notifyText(this.#resultText(summary));
	}

	#notifyText(content: string): void
	{
		BX.UI?.Notification?.Center?.notify?.({ content });
	}

	#requestErrorText(error: Object): string
	{
		const firstError = error?.errors?.[0];
		if (
			SafeBatchErrorCodes.has(firstError?.code)
			&& typeof firstError?.message === 'string'
			&& firstError.message !== ''
		)
		{
			return firstError.message;
		}

		return Loc.getMessage('TASKS_V2_REPLICATION_BATCH_REQUEST_ERROR');
	}

	#resultText(summary: Object): string
	{
		// single action (row menu): human-readable outcome for the one row
		if (summary.total === 1)
		{
			if (summary.ok.length === 1)
			{
				return Loc.getMessage('TASKS_V2_REPLICATION_ROW_RESULT_OK');
			}

			return summary.denied.length === 1
				? Loc.getMessage('TASKS_V2_REPLICATION_ROW_RESULT_DENIED')
				: Loc.getMessage('TASKS_V2_REPLICATION_ROW_RESULT_ERROR');
		}

		// group outcome: success / partly unavailable (ERR-S-011), never silent
		return summary.denied.length > 0 || summary.error.length > 0
			? Loc.getMessage('TASKS_V2_REPLICATION_GROUP_RESULT_PARTIAL', {
				'#OK#': summary.ok.length,
				'#TOTAL#': summary.total,
			})
			: Loc.getMessage('TASKS_V2_REPLICATION_GROUP_RESULT_OK', { '#OK#': summary.ok.length });
	}
}
