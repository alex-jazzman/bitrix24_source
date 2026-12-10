/* eslint-disable */
declare namespace BX.Tasks.V2.Component.Fields.Reminders {
	function showClearFutureExceptionsDialog(): Promise<boolean>;

	function showScopeDialog({ action, allowOccurrence, allowSeries, }: BX.Tasks.V2.Component.Fields.ScopeDialogOptions): Promise<BX.Tasks.V2.Provider.Service.ReminderMutationScope | null>;

	const ReminderSheet: BX.Vue3.Component;
}
