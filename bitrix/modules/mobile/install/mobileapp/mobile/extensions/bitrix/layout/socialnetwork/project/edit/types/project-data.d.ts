/**
 * Shapes of a workgroup shared by the project screens: the view reads them from REST,
 * the edit form receives them from the view.
 */

/** Workgroup id: REST answers carry it as a string, callers may pass a number. */
export type ProjectId = number | string;

/** Privacy of a workgroup, derived from its OPENED and VISIBLE flags. */
export type ProjectPrivacyType = 'public' | 'private' | 'secret';

/** An owner or a moderator as the user fields of the form take it. */
export type ProjectMemberData = {
	id: number | string,
	title: string,
	imageUrl: string | null,
};

/** One of the default avatars of a workgroup (Helper\Workgroup::getAvatarTypes). */
export type ProjectAvatarTypeData = {
	sort: number,
	mobileUrl: string,
	webCssClass: string,
	entitySelectorUrl: string,
};

/** Default avatars of a workgroup by the avatar type code. */
export type ProjectAvatarTypes = Record<string, ProjectAvatarTypeData>;

/** Workgroup subject: an item of `sonet_group_subject.get` and SUBJECT_DATA of a workgroup. */
export type ProjectSubject = {
	ID: number | string,
	NAME: string,
};
