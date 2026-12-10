/* eslint-disable */
declare namespace BX.Sign.V2.Grid.B2e {
	class Reminder extends BX.Sign.V2.Grid.B2e.BaseGrid {
		constructor(gridId: string, documentUid: string);
		subscribeOnEvents(): void;
		private handleTooltipTrigger;
		private updateMassActionTooltip;
		private updateSingleActionTooltip;
		sendReminderOne(memberUid: string): Promise<void>;
		sendReminder(): Promise<void>;
		private isReminderManualDisabled;
		private updateMemberUidDisabledUntilMap;
		private getApi;
		syncWithGridState(): void;
		private syncReminderAvailability;
		private scheduleNextUnlock;
		private refreshReminderAvailability;
		private syncActionButton;
		private getSelection;
		private extractMeta;
		private setReminderControlsDisabled;
		private setDirectButtonsDisabled;
		private setRowActionDisabledByUid;
		private getGridRowByMemberUid;
		private setDirectButtonDisabled;
		private getDirectButton;
		private setMenuItemDisabled;
		private getMassActionDisabledUntil;
		private getTextForTooltip;
		private getDisabledTime;
		private formatDisabledTime;
		private sendSendingNotification;
		private prepareNotifyMsg;
	}
}
