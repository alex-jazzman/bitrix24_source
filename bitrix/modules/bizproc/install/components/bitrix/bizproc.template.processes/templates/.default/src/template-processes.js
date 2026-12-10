import { Loc, Reflection, Type } from 'main.core';

// The classes of these extensions are read off their globals when they are needed, not bound by a named
// import: a named import hands the bundle an external that is read as soon as the script runs, and a page
// that has not loaded the extension (the unit harness of the template does not) would fail on it at once.
// The bare imports keep the extensions among the dependencies of the template.
import 'ui.dialogs.messagebox';
import 'ui.design-tokens';
import 'ui.design-tokens.air';
import 'bizproc.router';

import { ActivityColumn } from './activity-column';
import { ForgottenList } from './forgotten-list';
import { StartPointsColumn } from './start-points-cell';
import { openTemplateEditor } from './template-editor';
import { openTemplateJournal } from './template-journal';

import './style.css';

type TemplateProcessesOptions = {
	signedParameters: string,
	componentName: string,
	gridId: string,
	numberThousandsSeparator: string,
	journalUrl: string,
	journalEntryParam: string,
};

export class TemplateProcesses
{
	#componentName: string;
	#gridId: string;
	#journalUrl: string;
	#journalEntryParam: string;

	constructor(options: TemplateProcessesOptions)
	{
		this.#componentName = options.componentName;
		this.#gridId = options.gridId;
		this.#journalUrl = options.journalUrl;
		this.#journalEntryParam = options.journalEntryParam;

		const forgottenList = new ForgottenList({
			componentName: this.#componentName,
			gridId: this.#gridId,
			// a page without the router of the module opens nothing instead of failing on the click
			openWorkflow: (workflowId: string) => Reflection.getClass('BX.Bizproc.Router')?.openWorkflow(workflowId),
			openTask: (taskId: number, userId: number) => Reflection.getClass('BX.Bizproc.Router')
				?.openWorkflowTask(taskId, userId),
			// the list is moved to the new number of the template, or closed when none is left, only by a
			// fresh answer: a stale one means the grid has reloaded, and the reload closes the list itself
			onBulkDone: (templateId: number): Promise<void> => activityColumn.reloadTemplate(templateId)
				.then(({ fresh, anchor }) => {
					if (fresh)
					{
						forgottenList.rebind(templateId, anchor);
					}
				}),
		});

		const activityColumn = new ActivityColumn({
			componentName: this.#componentName,
			gridId: this.#gridId,
			thousandsSeparator: options.numberThousandsSeparator,
			onForgottenOpen: (anchor: HTMLElement, templateId: number) => forgottenList.open(anchor, templateId),
		});
		activityColumn.subscribe();
		activityColumn.load();

		// the cells are drawn only while the start points are on, so without them nothing is done
		const startPointsColumn = new StartPointsColumn({ gridId: this.#gridId });
		startPointsColumn.subscribe();
		startPointsColumn.collapseAll();
	}

	#getSelectedTemplateIds(): string[]
	{
		const grid = this.#getGrid();

		if (Type.isNull(grid))
		{
			return [];
		}

		const $templateIds = grid.getRows().getSelectedIds();

		if ($templateIds.length === 0)
		{
			return [];
		}

		return $templateIds;
	}

	deleteBulkTemplateAction(): void
	{
		const templateIds = this.#getSelectedTemplateIds();

		if (templateIds.length === 0)
		{
			return;
		}

		BX.ajax.runComponentAction(this.#componentName, 'deleteBulkTemplate', {
			mode: 'class',
			data: {
				ids: templateIds,
			},
		}).then(() => {
			this.#reloadGrid();
		}).catch((response) => {
			getMessageBox().MessageBox.alert(response.errors[0].message);
		});
	}

	editTemplateAction(id: number): void
	{
		openTemplateEditor(id);
	}

	openJournalAction(id: number): Promise<void>
	{
		return openTemplateJournal(this.#journalUrl, id, this.#journalEntryParam);
	}

	deleteTemplateAction(id: number): void
	{
		const { MessageBox, MessageBoxButtons } = getMessageBox();

		new MessageBox({
			message: Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_DELETE_CONFIRMATION'),
			okCaption: Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_DELETE_OK_CAPTION_TEXT'),
			onOk: (messageBox) => {
				BX.ajax.runComponentAction(this.#componentName, 'deleteTemplate', {
					mode: 'class',
					data: {
						id,
					},
				}).then(() => {
					this.#reloadGrid();
					messageBox.close();
				}).catch((response) => {
					MessageBox.alert(response.errors[0].message);

					messageBox.close();
				});
			},
			buttons: MessageBoxButtons.OK_CANCEL,
			popupOptions: {
				events: {
					onAfterShow: (event) => {
						const okBtn = event.getTarget().getButton('ok');

						if (okBtn)
						{
							okBtn.getContainer().focus();
						}
					},
				},
			},
			useAirDesign: true,
		}).show();
	}

	#reloadGrid()
	{
		const grid = this.#getGrid();

		if (grid)
		{
			grid.reload();
		}
	}

	#getGrid(): BX.Main.grid | null
	{
		if (this.#gridId)
		{
			return BX.Main.gridManager && BX.Main.gridManager.getInstanceById(this.#gridId);
		}

		return null;
	}

	applyActionPanelValues(): void
	{
		const grid = this.#getGrid();
		const actionsPanel = grid?.getActionsPanel();

		if (!Type.isObject(grid) || !Type.isObject(actionsPanel))
		{
			return;
		}

		const action: Object = actionsPanel.getValues();

		if (!Object.prototype.hasOwnProperty.call(action, 'groupAction'))
		{
			return;
		}

		if (action.groupAction === 'delete')
		{
			this.deleteBulkTemplateAction();
		}
	}
}

function getMessageBox(): { MessageBox: Function, MessageBoxButtons: Object }
{
	return Reflection.getClass('BX.UI.Dialogs');
}
