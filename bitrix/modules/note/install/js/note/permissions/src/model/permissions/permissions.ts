import { Loc } from 'main.core';
import { defineStore } from 'ui.vue3.pinia';

import {
	GRANT_LEVELS,
	GrantLevel,
	GrantScope,
	PermissionsKind,
	PermissionsMode,
	SECTION_LAYOUT,
	type GrantLevelValue,
} from '../../const';
import {
	type GrantsByLevel,
	type LevelSection,
	type MemberModel,
	type NotePermissionsState,
	type PermissionsModel,
	type PermissionsSnapshot,
	WriteState,
} from './types';

function createEmptyGrants(): GrantsByLevel
{
	return Object.fromEntries(GRANT_LEVELS.map((level) => [level, {}])) as GrantsByLevel;
}

// What the window would send right now, in an order the grants themselves cannot change. Comparing
// it with the fingerprint taken at hydrate is what tells an edited window from an untouched one.
function signGrants(byLevel: GrantsByLevel): string
{
	return GRANT_LEVELS
		.flatMap((level) => Object.values(byLevel?.[level] ?? {})
			.map((member) => `${level}:${member.subjectCode}:${member.scope}`)
			.sort())
		.join('|');
}

// A snapshot outlives the batch it was taken for, so the members are copied and not referenced:
// `setSubtreeScope` rewrites the scope of the very objects the store holds.
function cloneGrants(byLevel: GrantsByLevel): GrantsByLevel
{
	return Object.fromEntries(GRANT_LEVELS.map((level) => [
		level,
		Object.fromEntries(
			Object.entries(byLevel?.[level] ?? {}).map(([code, member]) => [code, { ...member }]),
		),
	])) as GrantsByLevel;
}

function hasSubtreeGrant(byLevel: GrantsByLevel): boolean
{
	return GRANT_LEVELS.some(
		(level) => Object.values(byLevel?.[level] ?? {}).some((member) => member.scope === GrantScope.Subtree),
	);
}

function getMessage(code: string): string
{
	return Loc.getMessage(code) || '';
}

// MANAGE and EDIT are the same offer worded once: a collection files it under MANAGE, an article
// under EDIT, and the window names both "editing".
function getLevelTitle(level: GrantLevelValue): string
{
	if (level === GrantLevel.Moderate)
	{
		return getMessage('NOTE_PERMISSIONS_POPUP_LEVEL_MODERATE');
	}

	if (level === GrantLevel.View)
	{
		return getMessage('NOTE_PERMISSIONS_POPUP_LEVEL_VIEW');
	}

	return getMessage('NOTE_PERMISSIONS_POPUP_LEVEL_EDIT');
}

function getLevelHint(level: GrantLevelValue, kind: string): string
{
	const suffix = kind === PermissionsKind.Document ? '_DOCUMENT' : '';

	return getMessage(`NOTE_PERMISSIONS_POPUP_HINT_${level.toUpperCase()}${suffix}`);
}

export const useNotePermissionsStore = defineStore('notePermissions', {
	state: (): NotePermissionsState => ({
		kind: PermissionsKind.Collection,
		mode: PermissionsMode.Edit,
		targetId: null,
		name: '',
		initialName: '',
		byLevel: createEmptyGrants(),
		inheritedByLevel: createEmptyGrants(),
		subtreeScopeEnabled: false,
		initialSignature: signGrants(createEmptyGrants()),
		confirmed: {
			byLevel: createEmptyGrants(),
			name: '',
			subtreeScopeEnabled: false,
		},
		isLoading: false,
		error: null,
		writeState: WriteState.Idle,
		writeError: null,
	}),
	getters: {
		sections: (state): LevelSection[] => SECTION_LAYOUT[state.kind].map((section) => ({
			level: section.level,
			title: getLevelTitle(section.level),
			hintText: getLevelHint(section.level, state.kind),
			required: section.required,
		})),

		// A knowledge base must be named and must keep at least one moderator; an article demands
		// neither, so its sections are all optional and its name is not the window's to edit.
		isValid: (state): boolean => {
			if (state.kind === PermissionsKind.Collection && state.name.trim() === '')
			{
				return false;
			}

			return SECTION_LAYOUT[state.kind].every(
				(section) => !section.required || Object.keys(state.byLevel[section.level] ?? {}).length > 0,
			);
		},

		isDirty: (state): boolean => (
			state.name.trim() !== state.initialName.trim() || signGrants(state.byLevel) !== state.initialSignature
		),

		hasExplicitMember: (state) => (level: GrantLevelValue, subjectCode: string): boolean => (
			state.byLevel[level]?.[subjectCode] !== undefined
		),

		inheritedMembers: (state) => (level: GrantLevelValue): MemberModel[] => (
			Object.values(state.inheritedByLevel[level] ?? {})
		),
	},
	actions: {
		hydrate(model: PermissionsModel): void
		{
			this.byLevel = model.byLevel;
			this.inheritedByLevel = model.inheritedByLevel;
			this.subtreeScopeEnabled = hasSubtreeGrant(model.byLevel);
			this.initialName = this.name;
			this.initialSignature = signGrants(model.byLevel);
			// Where a refused batch puts the window back: the set the server has answered for.
			this.confirmed = {
				byLevel: cloneGrants(this.byLevel),
				name: this.name,
				subtreeScopeEnabled: this.subtreeScopeEnabled,
			};
			this.error = null;
		},

		/**
		 * The server has taken the grants: this is the set an untouched window shows from now on.
		 * A hit of the batch refused after this one leaves them alone — they are on the server.
		 */
		confirmGrants(byLevel: GrantsByLevel): void
		{
			this.confirmed.byLevel = cloneGrants(byLevel);
			this.confirmed.subtreeScopeEnabled = hasSubtreeGrant(byLevel);
			this.initialSignature = signGrants(byLevel);
		},

		/** The rename went through; until it does, the base is still called what the server calls it. */
		confirmName(name: string): void
		{
			this.confirmed.name = name;
			this.initialName = name;
		},

		beginWrite(): void
		{
			this.writeState = WriteState.Writing;
			this.writeError = null;
		},

		commitWrite(): void
		{
			this.writeState = WriteState.Saved;
			this.writeError = null;
		},

		/**
		 * A refusal puts the window back onto the state the server has confirmed — the set from
		 * before the batch, or, when a later hit of the same batch was the one refused, the set
		 * that hit left behind. A batch that never left the window has nothing to put back and
		 * passes no snapshot — only the requirement it waits for.
		 */
		rollbackWrite(snapshot: PermissionsSnapshot | null, message: string): void
		{
			if (snapshot !== null)
			{
				this.byLevel = cloneGrants(snapshot.byLevel);
				this.name = snapshot.name;
				this.subtreeScopeEnabled = snapshot.subtreeScopeEnabled;
			}

			this.writeState = WriteState.Failed;
			this.writeError = message;
		},

		setName(name: string): void
		{
			this.name = String(name ?? '');
		},

		moveMemberToLevel(level: GrantLevelValue, member: MemberModel): void
		{
			for (const other of GRANT_LEVELS)
			{
				if (other !== level)
				{
					delete this.byLevel[other][member.subjectCode];
				}
			}

			this.byLevel[level][member.subjectCode] = member;
		},

		removeMember(level: GrantLevelValue, subjectCode: string): void
		{
			delete this.byLevel[level][subjectCode];
		},

		/**
		 * One switch drives every editable grant uniformly. Untouched hydrated scope is preserved
		 * (the switch is only rewritten on an explicit flip), so a mixed initial state is never
		 * silently changed.
		 */
		setSubtreeScope(enabled: boolean): void
		{
			this.subtreeScopeEnabled = enabled === true;
			const scope = this.subtreeScopeEnabled ? GrantScope.Subtree : GrantScope.Document;
			for (const level of GRANT_LEVELS)
			{
				for (const member of Object.values(this.byLevel[level] ?? {}))
				{
					member.scope = scope;
				}
			}
		},
	},
});
