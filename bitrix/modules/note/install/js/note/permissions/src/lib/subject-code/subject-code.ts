import {
	ALL_USERS_SUBJECT_CODE,
	EntityType,
	META_USER_ALL_USERS,
	type EntityTypeValue,
} from '../../const';

export type SubjectRef = {
	entityId: EntityTypeValue | '',
	entityItemId: string,
};

const USER_CODE = /^U(\d+)$/;
const DEPARTMENT_CODE = /^DR(\d+)$/;
// Socnet group: a bare SG{id} (added through the UI) or a role-suffixed SG{id}_K/_E/_A (written by
// the wiki import). All of them name the same group, but not the same people inside it.
const PROJECT_CODE = /^SG(\d+)(?:_[AEK])?$/;

// The structure node of the selector and a department are the same subject on the wire.
const STRUCTURE_NODE_ENTITY = 'structure-node';

export function decodeSubjectCode(subjectCode: string): SubjectRef | null
{
	const normalized = String(subjectCode ?? '').trim();
	if (normalized === ALL_USERS_SUBJECT_CODE)
	{
		return { entityId: EntityType.MetaUser, entityItemId: META_USER_ALL_USERS };
	}

	const user = USER_CODE.exec(normalized);
	if (user)
	{
		return { entityId: EntityType.User, entityItemId: user[1] };
	}

	const department = DEPARTMENT_CODE.exec(normalized);
	if (department)
	{
		return { entityId: EntityType.Department, entityItemId: department[1] };
	}

	const project = PROJECT_CODE.exec(normalized);
	if (project)
	{
		return { entityId: EntityType.Project, entityItemId: project[1] };
	}

	return null;
}

export function encodeSubjectCode(entityId: string, entityItemId: string): string
{
	const id = String(entityItemId ?? '').trim();
	if (id === '')
	{
		return '';
	}

	const type = String(entityId ?? '');
	if (type === EntityType.MetaUser && id === META_USER_ALL_USERS)
	{
		return ALL_USERS_SUBJECT_CODE;
	}

	switch (type)
	{
		case EntityType.User:
			return `U${id}`;
		case EntityType.Department:
		case STRUCTURE_NODE_ENTITY:
			return `DR${id}`;
		case EntityType.Project:
			// Store the member code: group members carry SG{id}_K in their access codes, so this is
			// the variant that actually grants the group access (a bare SG{id} matches no user's
			// codes and would grant nobody).
			return `SG${id}_K`;
		default:
			return '';
	}
}

/**
 * The key a subject is filed under inside the window: whichever spelling a grant arrived in, the
 * subject takes one tag in the selector and one grant per level. Group codes name one group but
 * different circles of people in it: members carry SG{id}_K, moderators SG{id}_E on top of it and
 * the owner SG{id}_A on top of that. That makes this key good for matching a grant with a tag and
 * unfit for a save body, which has to carry the codes the grant actually came with. A code nothing
 * recognises is kept as it came.
 */
export function normalizeSubjectCode(subjectCode: string): string
{
	const trimmed = String(subjectCode ?? '').trim();
	const decoded = decodeSubjectCode(trimmed);
	if (!decoded)
	{
		return trimmed;
	}

	return encodeSubjectCode(decoded.entityId, decoded.entityItemId) || trimmed;
}
