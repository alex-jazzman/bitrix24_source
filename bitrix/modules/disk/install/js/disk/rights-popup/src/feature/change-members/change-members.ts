import { Loc } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

import { type RightsStore } from '../../model/rights/rights';
import { type RightsMember } from '../../model/rights/types';

/**
 * An item of the entity selector reduced to what the rights list needs.
 */
export type MemberEntry = {
	accessCode: string,
	title: string,
};

// the list changes without a message on screen, so the change is announced to the screen reader
function announce(phraseCode: string, name: string): void
{
	LiveAnnouncer.announce(Loc.getMessage(phraseCode, { '#NAME#': name }) ?? '', 'polite');
}

/**
 * A member removed and picked again before saving gets its own record back, so the level it had
 * is not reset and no detached right reaches the server for it.
 */
export function addMember(store: RightsStore, entry: MemberEntry): boolean
{
	if (store.hasMember(entry.accessCode))
	{
		return false;
	}

	const member: RightsMember = store.takeDetached(entry.accessCode) ?? {
		accessCode: entry.accessCode,
		name: entry.title,
		taskId: store.firstLevelId ?? '',
		isReadOnly: false,
		isHidden: false,
	};

	store.putMember(member);
	store.markChanged();
	announce('JS_DISK_RIGHTS_POPUP_ANNOUNCE_ADDED', entry.title);

	return true;
}

export function removeMember(store: RightsStore, accessCode: string): boolean
{
	const member = store.members.find((item: RightsMember) => item.accessCode === accessCode);

	if (!member || member.isReadOnly)
	{
		return false;
	}

	store.putDetached({ ...member });
	store.dropMember(accessCode);
	store.markChanged();
	announce('JS_DISK_RIGHTS_POPUP_ANNOUNCE_REMOVED', member.name);

	return true;
}
