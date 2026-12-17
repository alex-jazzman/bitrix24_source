import type {
	ProjectAvatarTypes,
	ProjectId,
	ProjectMemberData,
	ProjectPrivacyType,
	ProjectSubject,
} from '../../edit/types/project-data';
import type { ProjectActions, ProjectThemeData } from './project-workgroup';

export type ProjectViewProps = {
	/** Shows the loading screen until the workgroup is read. */
	showLoading?: boolean,
	userId: number | string,
	projectId: ProjectId,
};

/**
 * State of the view. The fields of the workgroup are absent until `socialnetwork.api.workgroup.get`
 * answers, moderators - until `socialnetwork.api.usertogroup.list` does.
 */
export type ProjectViewState = {
	showLoading: boolean,
	showJoinedButton: boolean,
	userId: number | string,
	/** Disk folder for uploaded files; false until it is read, null without disk. */
	userUploadedFilesFolder: number | null | false,
	id: ProjectId,
	subjects: ProjectSubject[],
	/** Role code of UserToGroupTable; false when the user has no relation to the workgroup. */
	userRole?: string | false,
	userInitiatedByType?: string | false,
	name?: string,
	description?: string,
	avatar?: string | null,
	avatarId?: number | string | null,
	avatarType?: string | null,
	avatarTypes?: ProjectAvatarTypes,
	isProject?: boolean,
	isOpened?: boolean,
	isVisible?: boolean,
	membersCount?: number,
	membersCountPlural?: number,
	/** Unix timestamp in seconds. */
	dateStart?: number | null,
	/** Unix timestamp in seconds. */
	dateFinish?: number | null,
	dateStartFormatted?: string,
	dateFinishFormatted?: string,
	ownerData?: ProjectMemberData,
	moderatorsData?: ProjectMemberData[],
	subjectData?: ProjectSubject,
	tags?: string[],
	themeData?: ProjectThemeData | null,
	actions?: ProjectActions,
	type?: ProjectPrivacyType,
	initiatePerms?: string,
};
