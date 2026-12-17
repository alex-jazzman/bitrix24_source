import type {
	ProjectAvatarTypes,
	ProjectId,
	ProjectSubject,
} from '../../edit/types/project-data';

/** Theme of a workgroup (THEME_DATA): the fields the header of the view reads. */
export type ProjectThemeData = {
	previewImage: string,
	previewColor: string,
	prefetchImages: string[],
};

/** What the current user may do with a workgroup (ACTIONS). */
export type ProjectActions = {
	EDIT: boolean,
	DELETE: boolean,
	INVITE: boolean,
	JOIN: boolean,
	LEAVE: boolean,
	FOLLOW: boolean,
	PIN: boolean,
	EDIT_FEATURES: boolean,
};

/** Relation of the current user to a workgroup (USER_DATA). */
export type ProjectWorkgroupUserData = {
	/** Role code of UserToGroupTable; false when the user has no relation. */
	ROLE: string | false,
	INITIATED_BY_TYPE: string | false,
	IS_SUBSCRIBED: boolean,
};

/** Owner of a workgroup (OWNER_DATA). */
export type ProjectWorkgroupOwnerData = {
	ID: number | string,
	FORMATTED_NAME: string,
	PHOTO: string | null,
};

/**
 * Result of `socialnetwork.api.workgroup.get` with the select of the view: AVATAR, AVATAR_TYPES,
 * OWNER_DATA, SUBJECT_DATA, TAGS, THEME_DATA, ACTIONS, USER_DATA.
 */
export type ProjectWorkgroupData = {
	ID: ProjectId,
	NAME: string,
	DESCRIPTION: string,
	AVATAR: string | null,
	IMAGE_ID: number | string | null,
	AVATAR_TYPE: string | null,
	AVATAR_TYPES: ProjectAvatarTypes,
	PROJECT: 'Y' | 'N',
	OPENED: 'Y' | 'N',
	VISIBLE: 'Y' | 'N',
	NUMBER_OF_MEMBERS: number | string,
	/** Plural form index for the members counter; absent when the workgroup has no members. */
	NUMBER_OF_MEMBERS_PLURAL?: number,
	PROJECT_DATE_START: string | null,
	PROJECT_DATE_FINISH: string | null,
	FORMATTED_PROJECT_DATE_START?: string,
	FORMATTED_PROJECT_DATE_FINISH?: string,
	OWNER_DATA: ProjectWorkgroupOwnerData,
	SUBJECT_DATA: ProjectSubject,
	TAGS: string[],
	/** Null when the workgroup has no theme. */
	THEME_DATA: ProjectThemeData | null,
	ACTIONS: ProjectActions,
	USER_DATA: ProjectWorkgroupUserData,
	INITIATE_PERMS: string,
};
