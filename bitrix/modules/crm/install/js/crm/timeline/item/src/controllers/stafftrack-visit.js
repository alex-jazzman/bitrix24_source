import { Loc, Runtime, Type } from 'main.core';
import { UI } from 'ui.notification';

import { ActionType } from '../action';
import type ConfigurableItem from '../configurable-item';
import { type ActionParams, Base } from './base';

const EDIT_EVENT = 'StaffTrackVisit:Edit';
const COMPLETE_WITH_RESULT_ACTION = 'crm.timeline.stafftrackvisit.completeWithResult';
const RESULT_FAILED = 'failed';
const VISIT_FORM_EXTENSION = 'stafftrack.delivery-visit';
const MENU_BAR_ITEM_ID = 'stafftrack_visit';
const NOTIFICATION_HIDE_DELAY = 5000;

/**
 * The card of the activity «Visit» of a deal: the form of the module of visits (stafftrack) edits a visit not issued
 * in a popup. The card itself is refreshed by the pull event of the timeline after the visit is saved.
 */
export class StaffTrackVisit extends Base
{
	#isFormLoading: boolean = false;

	onItemAction(item: ConfigurableItem, actionParams: ActionParams): void
	{
		const { action, actionType, actionData } = actionParams;

		if (ActionType.isJsEvent(actionType) && action === EDIT_EVENT)
		{
			void this.#openVisitForm(Number(actionData?.visitId ?? 0));

			return;
		}

		if (
			actionType === ActionType.AJAX_ACTION.FINISHED
			&& action === COMPLETE_WITH_RESULT_ACTION
			&& actionData?.result === RESULT_FAILED
		)
		{
			this.#showFailedResultNotification();
		}
	}

	async #openVisitForm(visitId: number): Promise<void>
	{
		if (visitId <= 0 || this.#isFormLoading)
		{
			return;
		}

		this.#isFormLoading = true;
		const VisitForm = await this.#loadVisitForm();
		this.#isFormLoading = false;

		if (!VisitForm)
		{
			UI.Notification.Center.notify({
				content: Loc.getMessage('CRM_TIMELINE_ITEM_STAFFTRACK_VISIT_LOAD_ERROR'),
				autoHideDelay: NOTIFICATION_HIDE_DELAY,
			});

			return;
		}

		// the action of the card carries no element, the form is shown in the middle of the page
		(new VisitForm({ visitId })).openPopup(null);
	}

	async #loadVisitForm(): Promise<?Function>
	{
		try
		{
			const exports = await Runtime.loadExtension(VISIT_FORM_EXTENSION);

			return Type.isFunction(exports?.VisitForm) ? exports.VisitForm : null;
		}
		catch (error)
		{
			console.error(error);

			return null;
		}
	}

	#showFailedResultNotification(): void
	{
		UI.Notification.Center.notify({
			content: Loc.getMessage('CRM_TIMELINE_ITEM_STAFFTRACK_VISIT_COMPLETED_FAILED'),
			autoHideDelay: NOTIFICATION_HIDE_DELAY,
			actions: [
				{
					title: Loc.getMessage('CRM_TIMELINE_ITEM_STAFFTRACK_VISIT_CREATE'),
					events: {
						click: (event, balloon): void => {
							balloon?.close();
							this.#openCreateVisitItem();
						},
					},
				},
			],
		});
	}

	#openCreateVisitItem(): void
	{
		const menuBar = BX.Crm?.Timeline?.MenuBar?.getDefault();
		if (!menuBar?.getItemById(MENU_BAR_ITEM_ID))
		{
			return;
		}

		menuBar.setActiveItemById(MENU_BAR_ITEM_ID);
		menuBar.scrollIntoView();
	}

	static isItemSupported(item: ConfigurableItem): boolean
	{
		return item.getType() === 'Activity:StaffTrackVisit';
	}
}
