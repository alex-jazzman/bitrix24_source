import { type Component } from 'ui.vue3';

import { ReminderSheet as ReminderSheetComponent } from './components/reminder-sheet/reminder-sheet';

export {
	showClearFutureExceptionsDialog,
	showScopeDialog,
} from './components/scope-dialog/show-scope-dialog';

export const ReminderSheet: Component = ReminderSheetComponent;
