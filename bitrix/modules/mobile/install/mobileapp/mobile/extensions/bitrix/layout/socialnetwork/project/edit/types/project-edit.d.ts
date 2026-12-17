import type {
	ProjectAvatarTypes,
	ProjectId,
	ProjectMemberData,
	ProjectPrivacyType,
	ProjectSubject,
} from './project-data';

/**
 * Data ProjectEditManager.open takes: the fields of the workgroup the view has already loaded.
 */
export type ProjectEditOptions = {
	userId: number | string,
	/** Disk folder for the uploaded avatar; false until the view has read it, null without disk. */
	userUploadedFilesFolder: number | null | false,
	id: ProjectId,
	name: string,
	description: string,
	/** Path or URL of the custom avatar; empty when the workgroup has a default one. */
	avatar?: string | null,
	avatarId?: number | string | null,
	/** Code of the default avatar, a key of `avatarTypes`. */
	avatarType?: string | null,
	avatarTypes: ProjectAvatarTypes,
	isProject: boolean,
	isOpened: boolean,
	isVisible: boolean,
	ownerData: ProjectMemberData,
	moderatorsData: ProjectMemberData[],
	type: ProjectPrivacyType,
	/** Unix timestamp in seconds. */
	dateStart: number | null,
	/** Unix timestamp in seconds. */
	dateFinish: number | null,
	subject?: number | string,
	subjects: ProjectSubject[],
	tags: string[],
	initiatePerms: string,
};

export type ProjectEditProps = ProjectEditOptions & {
	layoutWidget: LayoutWidget,
};

export type ProjectEditState = {
	userId: number | string,
	userUploadedFilesFolder: number | null | false,
	/** Marks the avatar upload tasks started by this form. */
	guid: string,
	id: ProjectId,
	name: string,
	description: string,
	avatarId?: number | string | null,
	/** Disk file of the newly chosen custom avatar. */
	avatarFileId: number | string | null,
	avatarPreview: string | null,
	/** 'loaded' for a custom avatar, otherwise the code of a default one. */
	avatarSelected: string,
	avatarIsLoading: boolean,
	avatarDefaultTypes: ProjectAvatarTypes,
	isProject: boolean,
	isOpened: boolean,
	isVisible: boolean,
	ownerData: ProjectMemberData,
	moderatorsData: ProjectMemberData[],
	type: ProjectPrivacyType,
	/** Unix timestamp in seconds. */
	dateStart: number | null,
	/** Unix timestamp in seconds. */
	dateFinish: number | null,
	subject?: number | string,
	subjects: ProjectSubject[],
	tags: string[],
	initiatePerms: string,
};

/**
 * Data of the `onFileUploadStatusChanged` event the form reads for its avatar upload task.
 */
export type ProjectAvatarUploadPayload = {
	file: {
		params: {
			guid: string,
		},
	},
	/** Sent with FILE_CREATED only. */
	result?: {
		data: {
			file: {
				id: number | string,
			},
		},
	},
};
