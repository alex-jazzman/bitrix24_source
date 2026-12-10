import { Loc, Type } from 'main.core';
import { ChipDesign } from 'ui.system.chip.vue';
import { Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';

import { RemindTo, RemindBy, RemindVia, TaskField } from 'tasks.v2.const';
import {
	type RemindBy as RemindByValue,
	type ReminderRecipient,
	type RemindVia as RemindViaValue,
} from 'tasks.v2.model.reminders';

type RecipientMeta = {
	icon: string,
	title: string,
	listTitle: string,
};

type ViaMeta = {
	icon: string,
	title: string,
	shortTitle: string,
	design: string,
};

export type RemindersMeta = Readonly<{
	id: string,
	title: string,
	recipientOrder: readonly ReminderRecipient[],
	to: Readonly<Record<ReminderRecipient, RecipientMeta>>,
	by: Readonly<Record<RemindByValue, string>>,
	via: Readonly<Record<RemindViaValue, ViaMeta>>,
}>;

export const remindersMeta: RemindersMeta = Object.freeze({
	id: TaskField.Reminders,
	title: Loc.getMessage('TASKS_V2_REMINDERS_TITLE_CHIP') ?? '',
	recipientOrder: Object.freeze([
		RemindTo.Responsible,
		RemindTo.Creator,
		RemindTo.Accomplice,
		RemindTo.Myself,
	]),
	to: {
		[RemindTo.Responsible]: {
			icon: Outline.PERSON,
			title: Loc.getMessage('TASKS_V2_REMINDERS_RECIPIENT_RESPONSIBLE') ?? '',
			listTitle: getRecipientListTitle('RESPONSIBLE'),
		},
		[RemindTo.Creator]: {
			icon: Outline.CROWN,
			title: Loc.getMessage('TASKS_V2_REMINDERS_RECIPIENT_CREATOR') ?? '',
			listTitle: getRecipientListTitle('CREATOR'),
		},
		[RemindTo.Accomplice]: {
			icon: Outline.GROUP,
			title: Loc.getMessage('TASKS_V2_REMINDERS_RECIPIENT_ACCOMPLICE') ?? '',
			listTitle: getRecipientListTitle('ACCOMPLICE'),
		},
		[RemindTo.Myself]: {
			icon: Outline.BOOKMARK,
			title: Loc.getMessage('TASKS_V2_REMINDERS_RECIPIENT_MYSELF') ?? '',
			listTitle: getRecipientListTitle('MYSELF'),
		},
	},
	by: {
		[RemindBy.Date]: Loc.getMessage('TASKS_V2_REMINDERS_REMIND_BY_DATE') ?? '',
		[RemindBy.Deadline]: Loc.getMessage('TASKS_V2_REMINDERS_REMIND_BY_DEADLINE') ?? '',
	},
	via: {
		[RemindVia.Notification]: {
			icon: Outline.EMPTY_MESSAGE,
			title: Loc.getMessage('TASKS_V2_REMINDERS_SEND_VIA_NOTIFICATION') ?? '',
			shortTitle: getViaShortTitle('NOTIFICATION'),
			design: ChipDesign.Tinted,
		},
		[RemindVia.Email]: {
			icon: Outline.MAIL,
			title: Loc.getMessage('TASKS_V2_REMINDERS_SEND_VIA_EMAIL') ?? '',
			shortTitle: getViaShortTitle('EMAIL'),
			// Both delivery channels wear the same chip; the envelope and its caption are what
			// tell them apart.
			design: ChipDesign.Tinted,
		},
	},
});

// The list form of a role exists only where it differs from the plain one, and the roles name the
// recipients cell to a screen reader - an untranslated list form must not leave the cell nameless.
function getRecipientListTitle(recipient: string): string
{
	const listTitle = Loc.getMessage(`TASKS_V2_REMINDERS_RECIPIENT_${recipient}_LIST`);

	return Type.isStringFilled(listTitle)
		? listTitle
		: (Loc.getMessage(`TASKS_V2_REMINDERS_RECIPIENT_${recipient}`) ?? '');
}

// Only the languages whose full title reads as a sentence carry a short form, so falling back
// to the full title is the intended outcome and not a guard against a missing phrase.
function getViaShortTitle(via: string): string
{
	const short = Loc.getMessage(`TASKS_V2_REMINDERS_SEND_VIA_${via}_SHORT`);

	return Type.isStringFilled(short) ? short : (Loc.getMessage(`TASKS_V2_REMINDERS_SEND_VIA_${via}`) ?? '');
}
