import { defineStore } from 'ui.vue3.pinia';

import { RightsPopupMode } from '../../const/rights-popup';
import {
	type RightsLevel,
	type RightsMember,
	type RightsSnapshot,
	type RightsState,
	type RightsTarget,
	type SavedRights,
} from './types';

function copyMembers(members: RightsMember[]): RightsMember[]
{
	return members.map((member: RightsMember) => ({ ...member }));
}

export const useRightsStore = defineStore('diskRightsPopup', {
	state: (): RightsState => ({
		mode: RightsPopupMode.Storage,
		title: '',
		objectName: '',
		isFolder: false,
		levels: [],
		members: [],
		showExtendedRights: false,
		systemFolderNames: [],
		storageId: 0,
		objectId: null,
		isBitrix24: false,
		detached: {},
		isChanged: false,
		applyToSystemFolders: false,
		saved: { members: [], showExtendedRights: false, applyToSystemFolders: false },
		openedShowExtendedRights: false,
		isSaving: false,
		hasPendingChanges: false,
		isSelectorOpen: false,
		isLevelMenuOpen: false,
	}),
	getters: {
		visibleMembers(state: RightsState): RightsMember[]
		{
			return state.members.filter((member: RightsMember) => !member.isHidden);
		},
		// the levels a member can be given: the ones of granted rights only name their rows
		assignableLevels(state: RightsState): RightsLevel[]
		{
			return state.levels.filter((level: RightsLevel) => level.isAssignable);
		},
		firstLevelId(state: RightsState): string | null
		{
			return state.levels.find((level: RightsLevel) => level.isAssignable)?.id ?? null;
		},
		getLevelTitle(state: RightsState): (taskId: string) => string
		{
			return (taskId: string) => state.levels.find((level: RightsLevel) => level.id === taskId)?.title ?? '';
		},
		hasMember(state: RightsState): (accessCode: string) => boolean
		{
			return (accessCode: string) => state.members.some((member: RightsMember) => member.accessCode === accessCode);
		},
	},
	actions: {
		fill(snapshot: RightsSnapshot, target: RightsTarget): void
		{
			this.mode = snapshot.mode;
			this.objectName = snapshot.objectName;
			this.isFolder = snapshot.isFolder;
			this.storageId = target.storageId;
			this.objectId = target.objectId;
			this.isBitrix24 = target.isBitrix24;
			this.applyToSystemFolders = false;
			this.isSaving = false;
			this.hasPendingChanges = false;
			this.isSelectorOpen = false;
			this.isLevelMenuOpen = false;
			this.refill(snapshot);
			this.openedShowExtendedRights = snapshot.showExtendedRights;
		},
		/**
		 * The rights read again after a save. The target of the popup and the state of its controls stay,
		 * and so does the flag of the system folders: the server keeps no value of it to read.
		 */
		refill(snapshot: RightsSnapshot): void
		{
			this.title = snapshot.title;
			this.levels = [...snapshot.levels];
			this.members = copyMembers(snapshot.members);
			this.showExtendedRights = snapshot.showExtendedRights;
			this.systemFolderNames = [...snapshot.systemFolderNames];
			this.saved = this.getSavedRights();
			this.detached = {};
			this.isChanged = false;
		},
		getSavedRights(): SavedRights
		{
			return {
				members: copyMembers(this.members),
				showExtendedRights: this.showExtendedRights,
				applyToSystemFolders: this.applyToSystemFolders,
			};
		},
		/**
		 * The rights a save has sent become the ones to come back to, and the rows it detached are gone
		 * for good. A change made while the save was on the way stays a change: the next save sends it.
		 */
		commitSaved(sent: SavedRights, sentDetached: string[]): void
		{
			this.saved = sent;
			sentDetached.forEach((accessCode: string) => {
				delete this.detached[accessCode];
			});

			if (!this.hasPendingChanges)
			{
				this.isChanged = false;
			}
		},
		restoreSaved(): void
		{
			const saved: SavedRights = this.saved;
			this.members = copyMembers(saved.members);
			this.showExtendedRights = saved.showExtendedRights;
			this.applyToSystemFolders = saved.applyToSystemFolders;
			this.detached = {};
			this.isChanged = false;
		},
		putMember(member: RightsMember): void
		{
			this.members.push(member);
		},
		dropMember(accessCode: string): void
		{
			this.members = this.members.filter((member: RightsMember) => member.accessCode !== accessCode);
		},
		setMemberTask(accessCode: string, taskId: string): void
		{
			const member = this.members.find((item: RightsMember) => item.accessCode === accessCode);

			if (member)
			{
				member.taskId = taskId;
			}
		},
		putDetached(member: RightsMember): void
		{
			this.detached[member.accessCode] = member;
		},
		takeDetached(accessCode: string): RightsMember | null
		{
			const member = this.detached[accessCode] ?? null;

			if (member)
			{
				delete this.detached[accessCode];
			}

			return member;
		},
		markChanged(): void
		{
			this.isChanged = true;
		},
		setSaving(isSaving: boolean): void
		{
			this.isSaving = isSaving;
		},
		setPendingChanges(hasPendingChanges: boolean): void
		{
			this.hasPendingChanges = hasPendingChanges;
		},
		setSelectorOpen(isSelectorOpen: boolean): void
		{
			this.isSelectorOpen = isSelectorOpen;
		},
		setLevelMenuOpen(isLevelMenuOpen: boolean): void
		{
			this.isLevelMenuOpen = isLevelMenuOpen;
		},
		setShowExtendedRights(showExtendedRights: boolean): void
		{
			this.showExtendedRights = showExtendedRights;
		},
		setApplyToSystemFolders(applyToSystemFolders: boolean): void
		{
			this.applyToSystemFolders = applyToSystemFolders;
		},
	},
});

/**
 * The store of a single popup. Everything that runs outside the injection context of a component
 * takes it as a parameter: `useRightsStore()` called from there resolves through the global active Pinia.
 */
export type RightsStore = ReturnType<typeof useRightsStore>;
