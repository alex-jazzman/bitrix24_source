import { Dom, Event, Loc, Runtime, Tag, Text, Type } from 'main.core';
import { ButtonManager } from 'ui.buttons';
import { Center } from 'ui.notification';
import 'ui.system.tooltip';

import { BaseGrid, type GridRow } from 'sign.v2.grid.b2e.base';

type SendReminderResult = {
	all?: number;
	sent?: number;
	skipped?: number;
	failed?: number;
	disabledUntilByMemberUid?: Record<string, number>,
}

type ReminderApi = {
	sendReminder: (
		documentUid: string,
		memberUids: string[],
	) => Promise<SendReminderResult>,
};

type ApiConstructor = new () => ReminderApi;

type SignApiExtension = {
	Api: ApiConstructor,
};

type RowMeta = {
	uid: string,
	disabledUntil: number,
};

const SEND_REMINDER_MANUAL_BUTTON_ID = 'sign-document-list-remind-button';
const SEND_REMINDER_MANUAL_MENU_ITEM_ID = 'sign-document-list-reminder-manual-action-%memberUid%';

export class Reminder extends BaseGrid
{
	readonly #documentUid: string;
	#api: ReminderApi | null = null;
	#running: boolean = false;
	#memberUidDisabledUntilMap: Map<string, number> = new Map();
	#unlockTimeout: ReturnType<typeof setTimeout> | null = null;
	#massActionDisabledUntil: number = 0;
	#subscribed: boolean = false;

	constructor(
		gridId: string,
		documentUid: string,
	)
	{
		super(gridId);
		this.#documentUid = documentUid;
	}

	public subscribeOnEvents()
	{
		if (this.#subscribed)
		{
			return;
		}

		this.subscribeOnGridEvents();
		Event.bind(document, 'pointerover', this.handleTooltipTrigger, { capture: true });
		Event.bind(document, 'focusin', this.handleTooltipTrigger, { capture: true });

		this.#subscribed = true;
	}

	private handleTooltipTrigger = (event: globalThis.Event): void => {
		const target = event.target;
		if (!Type.isElementNode(target))
		{
			return;
		}

		const massActionButton = target.closest<HTMLElement>(
			`#${SEND_REMINDER_MANUAL_BUTTON_ID}`,
		);

		if (massActionButton)
		{
			this.updateMassActionTooltip(massActionButton);

			return;
		}

		const singleActionButton = target.closest<HTMLElement>(
			'[data-reminder-tooltip-target]',
		);

		if (singleActionButton)
		{
			this.updateSingleActionTooltip(singleActionButton);
		}
	};

	private updateMassActionTooltip(massActionButton: HTMLElement): void
	{
		let text = null;
		if (this.#running)
		{
			text = Loc.getMessage('SIGN_V2_GRID_REMINDER_IS_SENDING_HINT') ?? '';
		}
		else
		{
			const disabledUntil = this.#massActionDisabledUntil;
			text = disabledUntil === 0 ? null : this.getTextForTooltip(disabledUntil);
		}

		Dom.attr(
			massActionButton,
			'data-ui-tooltip',
			text,
		);
	}

	private updateSingleActionTooltip(singleActionButton: HTMLElement):void
	{
		const uid = singleActionButton.dataset?.reminderManualMemberUid ?? null;
		if (!uid)
		{
			return;
		}

		let text = null;
		if (this.#running)
		{
			text = Loc.getMessage('SIGN_V2_GRID_REMINDER_IS_SENDING_HINT') ?? '';
		}
		else
		{
			const disabledUntil = this.#memberUidDisabledUntilMap.get(uid) ?? 0;
			text = disabledUntil === 0 ? null : this.getTextForTooltip(disabledUntil);
		}

		Dom.attr(
			singleActionButton,
			'data-ui-tooltip',
			text,
		);
	}

	async sendReminderOne(memberUid: string): Promise<void>
	{
		if (this.#running || this.isReminderManualDisabled(memberUid))
		{
			return;
		}

		const row = this.getGridRowByMemberUid(memberUid);
		if (!row)
		{
			return;
		}

		const buttonNode = this.getDirectButton(row);
		let button = null;
		if (buttonNode)
		{
			button = ButtonManager.createFromNode(buttonNode);
		}

		this.#running = true;
		if (button)
		{
			button.setWaiting(true);
		}

		try
		{
			const api = await this.getApi();
			const {
				all = 0,
				sent = 0,
				skipped = 0,
				failed = 0,
				disabledUntilByMemberUid = {},
			} = await api.sendReminder(this.#documentUid, [memberUid]);

			const message = this.prepareNotifyMsg(all, sent, skipped, failed);
			Center.notify({
				content: message,
				autoHideDelay: 4000,
			});
			if (sent === 0 || all === 0)
			{
				this.reload();

				return;
			}

			if (sent === 1)
			{
				this.updateMemberUidDisabledUntilMap(disabledUntilByMemberUid);
			}
		}
		catch
		{
			// A failed request is already reported by the API layer; a failed load of
			// that layer leaves the grid as it was, which is the same outcome.
		}
		finally
		{
			button?.setWaiting(false);
			this.#running = false;
			this.syncWithGridState();
		}
	}

	async sendReminder(): Promise<void>
	{
		if (this.#running)
		{
			return;
		}

		const { uids } = this.getSelection();
		if (uids.length <= 0)
		{
			this.syncWithGridState();

			return;
		}

		this.#running = true;
		this.setReminderControlsDisabled(true);

		try
		{
			const api = await this.getApi();
			const timeout = setTimeout(
				() => {
					this.sendSendingNotification(uids.length);
				},
				2000,
			);
			let response: SendReminderResult = {};

			try
			{
				response = await api.sendReminder(this.#documentUid, uids);
			}
			finally
			{
				clearTimeout(timeout);
			}

			const {
				all = 0,
				sent = 0,
				skipped = 0,
				failed = 0,
				disabledUntilByMemberUid = {},
			} = response;
			const message = this.prepareNotifyMsg(all, sent, skipped, failed);
			Center.notify({
				content: message,
				autoHideDelay: 4000,
			});
			if (sent === 0 || all === 0)
			{
				this.reload();

				return;
			}

			this.updateMemberUidDisabledUntilMap(disabledUntilByMemberUid);
			this.reload();
		}
		catch
		{
			// A failed request is already reported by the API layer; a failed load of
			// that layer leaves the grid as it was, which is the same outcome.
		}
		finally
		{
			this.setReminderControlsDisabled(false);
			this.#running = false;
			this.syncWithGridState();
		}
	}

	private isReminderManualDisabled(memberUid: string): boolean
	{
		const disabledUntil = this.#memberUidDisabledUntilMap.get(memberUid) ?? 0;
		const now = Math.floor(Date.now() / 1000);

		return disabledUntil > now;
	}

	private updateMemberUidDisabledUntilMap(newMap: Record<string, number>)
	{
		for (const [uid, disabledUntil] of Object.entries(newMap))
		{
			this.#memberUidDisabledUntilMap.set(uid, disabledUntil);
		}
	}

	private async getApi(): Promise<ReminderApi>
	{
		if (this.#api === null)
		{
			const extension = await Runtime.loadExtension('sign.v2.api') as unknown as SignApiExtension;
			this.#api = new extension.Api();
		}

		return this.#api;
	}

	syncWithGridState(): void
	{
		const { uids } = this.syncReminderAvailability();
		this.setActionButtonVisible(SEND_REMINDER_MANUAL_BUTTON_ID, uids.length > 0);
	}

	private syncReminderAvailability(): { uids: string[] }
	{
		this.refreshReminderAvailability();

		const now = Math.floor(Date.now() / 1000);
		for (const [uid, disabledUntil] of this.#memberUidDisabledUntilMap)
		{
			const disabled = disabledUntil > now;
			this.setRowActionDisabledByUid(uid, disabled);

			if (!disabled)
			{
				this.#memberUidDisabledUntilMap.delete(uid);
			}
		}

		const { uids } = this.getSelection();
		this.#massActionDisabledUntil = this.getMassActionDisabledUntil(uids) ?? 0;
		this.syncActionButton(uids);
		this.scheduleNextUnlock();

		return { uids };
	}

	private scheduleNextUnlock(): void
	{
		if (this.#unlockTimeout !== null)
		{
			clearTimeout(this.#unlockTimeout);
		}

		const now = Math.floor(Date.now() / 1000);
		let nextDisabledUntil = Number.POSITIVE_INFINITY;

		for (const disabledUntil of this.#memberUidDisabledUntilMap.values())
		{
			if (disabledUntil > now)
			{
				nextDisabledUntil = Math.min(disabledUntil, nextDisabledUntil);
			}
		}

		if (!Number.isFinite(nextDisabledUntil))
		{
			this.#unlockTimeout = null;

			return;
		}

		this.#unlockTimeout = setTimeout(
			() => {
				this.syncReminderAvailability();
			},
			Math.max(0, nextDisabledUntil - now) * 1000,
		);
	}

	private refreshReminderAvailability()
	{
		const grid = this.getGrid();
		if (!Type.isObject(grid))
		{
			return;
		}

		grid.getRows().getRows().forEach((row) => {
			const meta = this.extractMeta(row);

			if (meta === null || meta.uid === '' || meta.disabledUntil === 0)
			{
				return;
			}

			this.#memberUidDisabledUntilMap.set(
				meta.uid,
				Math.max(
					this.#memberUidDisabledUntilMap.get(meta.uid) ?? 0,
					meta.disabledUntil,
				),
			);
		});
	}

	private syncActionButton(selectedUids: string[]): void
	{
		const now = Math.floor(Date.now() / 1000);
		for (const selectedUid of selectedUids)
		{
			if ((this.#memberUidDisabledUntilMap.get(selectedUid) ?? 0) <= now)
			{
				this.setActionButtonDisabled(SEND_REMINDER_MANUAL_BUTTON_ID, false);

				return;
			}
		}

		this.setActionButtonDisabled(SEND_REMINDER_MANUAL_BUTTON_ID, true);
	}

	private getSelection(): {
		uids: string[]
		}
	{
		const grid = this.getGrid();
		if (!Type.isObject(grid))
		{
			return { uids: [] };
		}

		const uids = new Set<string>();
		grid.getRows().getRows().forEach((row) => {
			if (!row.getCheckbox()?.checked)
			{
				return;
			}

			const meta = this.extractMeta(row);
			if (meta === null || meta.uid === '' || uids.has(meta.uid))
			{
				return;
			}

			uids.add(meta.uid);
		});

		return { uids: [...uids] };
	}

	private extractMeta(row: GridRow): RowMeta
	{
		const uid = row.getDataset().reminderManualMemberUid ?? '';
		let disabledUntil = parseInt(row.getDataset().reminderManualDisabledUntil ?? '0', 10);

		if (Number.isNaN(disabledUntil))
		{
			disabledUntil = 0;
		}

		return { uid, disabledUntil };
	}

	private setReminderControlsDisabled(disabled: boolean): void
	{
		this.setDirectButtonsDisabled(disabled);
		this.setActionButtonDisabled(SEND_REMINDER_MANUAL_BUTTON_ID, disabled);
	}

	private setDirectButtonsDisabled(disabled: boolean): void
	{
		const grid = this.getGrid();
		if (!Type.isObject(grid))
		{
			return;
		}

		grid.getRows().getRows().forEach((row) => {
			this.setDirectButtonDisabled(row, disabled);
		});
	}

	private setRowActionDisabledByUid(memberUid: string, disabled: boolean): void
	{
		const row = this.getGridRowByMemberUid(memberUid);

		if (!row)
		{
			return;
		}

		this.setDirectButtonDisabled(row, disabled);
		this.setMenuItemDisabled(row, memberUid, disabled);
	}

	private getGridRowByMemberUid(memberUid: string): GridRow | null
	{
		const grid = this.getGrid();
		if (!Type.isObject(grid))
		{
			return null;
		}

		let rowByUid = null;

		grid.getRows().getRows().forEach((row) => {
			const meta = this.extractMeta(row);
			if (meta?.uid === memberUid)
			{
				rowByUid = row;
			}
		});

		return rowByUid;
	}

	private setDirectButtonDisabled(row: GridRow, disabled: boolean): void
	{
		const remindButton = this.getDirectButton(row);

		if (remindButton)
		{
			ButtonManager.createFromNode(remindButton).setDisabled(disabled);
		}
	}

	private getDirectButton(row: GridRow): HTMLButtonElement | null
	{
		const actionCell = row.getCellById('ACTION');

		if (!actionCell)
		{
			return null;
		}

		const remindButton: Element | null = actionCell.querySelector(
			'[data-action="remind-once"]',
		);

		return remindButton && remindButton instanceof HTMLButtonElement ? remindButton : null;
	}

	private setMenuItemDisabled(row: GridRow, memberUid: string, disabled: boolean): void
	{
		const itemId = SEND_REMINDER_MANUAL_MENU_ITEM_ID.replace('%memberUid%', memberUid);
		const action = row.getActions()?.find(({ id }) => id === itemId);

		if (action)
		{
			action.disabled = disabled;
		}

		const menuItem = row.actionsMenu?.getMenuItem(itemId);
		if (menuItem)
		{
			disabled ? menuItem.disable() : menuItem.enable();
		}
	}

	private getMassActionDisabledUntil(uids: string[]): number | null
	{
		if (uids.length === 0)
		{
			return null;
		}

		let disabledUntil = Number.POSITIVE_INFINITY;

		for (const uid of uids)
		{
			disabledUntil = Math.min(this.#memberUidDisabledUntilMap.get(uid) ?? 0, disabledUntil);
		}

		return disabledUntil;
	}

	private getTextForTooltip(disabledUntil: number): string
	{
		let seconds = this.getDisabledTime(disabledUntil);
		if (seconds <= 0)
		{
			seconds = 0;
		}
		const time = this.formatDisabledTime(seconds);

		return Loc.getMessage(
			'SIGN_V2_GRID_REMINDER_RECENTLY_SENT_HINT',
			{ '#TIME#': time },
		) ?? '';
	}

	private getDisabledTime(disabledUntil: number): number
	{
		return Math.ceil(
			disabledUntil - Math.floor(Date.now() / 1000),
		);
	}

	private formatDisabledTime(totalSeconds: number): string
	{
		const hours = Math.floor(totalSeconds / 3600);
		const minutes = Math.floor((totalSeconds % 3600) / 60);
		const seconds = totalSeconds % 60;

		const formattedHours = String(hours).padStart(2, '0');
		const formattedMinutes = String(minutes).padStart(2, '0');
		const formattedSeconds = String(seconds).padStart(2, '0');

		if (hours === 0)
		{
			return `${formattedMinutes}:${formattedSeconds}`;
		}

		return `${formattedHours}:${formattedMinutes}:${formattedSeconds}`;
	}

	private sendSendingNotification(count: number): void
	{
		const title = Loc.getMessagePlural(
			'SIGN_V2_GRID_REMINDER_MASS_SENDING_START',
			count,
			{ '#COUNT#': String(count) },
		) ?? '';

		const description = Loc.getMessage(
			'SIGN_V2_GRID_REMINDER_MASS_SENDING_START_DESCRIPTION',
		) ?? '';

		Center.notify({
			content: Tag.render`
				<div>
					<div>${Text.encode(title)}</div>
					<div>${Text.encode(description)}</div>
				</div>
			`,
		});
	}

	private prepareNotifyMsg(all: number, sent: number, skipped: number, failed: number): HTMLElement
	{
		if (all === 0)
		{
			return Tag.render`
				<div>${Loc.getMessage('SIGN_V2_GRID_REMINDER_SEND_FAILED') ?? ''}. ${Loc.getMessage('SIGN_V2_GRID_REMINDER_SEND_FAILED_DESCRIPTION') ?? ''}</div>
			`;
		}

		if (all === sent)
		{
			if (sent === 1)
			{
				return Tag.render`<div>${Loc.getMessage('SIGN_V2_GRID_REMINDER_SEND_SUCCESS') ?? ''}</div>`;
			}

			return Tag.render`
				<div>
					<div>${Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_SUCCESS') ?? ''}</div>
					<div>${Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_SENT', { '#COUNT#': String(sent) }) ?? ''}</div>
				</div>
			`;
		}

		let message: string = '';
		if (all === 1)
		{
			message = `<div>${Loc.getMessage('SIGN_V2_GRID_REMINDER_SEND_FAILED') ?? ''}.`;
			if (skipped > 0)
			{
				message += ` ${Loc.getMessage('SIGN_V2_GRID_REMINDER_SEND_SKIPPED_DESCRIPTION') ?? ''}`;
			}

			if (failed > 0)
			{
				message += ` ${Loc.getMessage('SIGN_V2_GRID_REMINDER_SEND_FAILED_DESCRIPTION') ?? ''}</div>`;
			}

			return Tag.render`${message}`;
		}

		if (sent === 0)
		{
			message = `<div>${Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_NONE') ?? ''}`;
		}
		else
		{
			message = `<div>${Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_PARTIAL') ?? ''}`;
			message += `<div>${Loc.getMessage(
				'SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_SENT',
				{ '#COUNT#': String(sent) },
			) ?? ''}</div>`;
		}

		if (skipped > 0)
		{
			message += `<div>${Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_SKIPPED', { '#COUNT#': String(skipped) }) ?? ''}</div>`;
		}

		if (failed > 0)
		{
			message += `<div>${Loc.getMessage('SIGN_V2_GRID_REMINDER_MASS_SENDING_RESULT_FAILED', { '#COUNT#': String(failed) }) ?? ''}</div></div>`;
		}

		return Tag.render`${message}`;
	}
}
