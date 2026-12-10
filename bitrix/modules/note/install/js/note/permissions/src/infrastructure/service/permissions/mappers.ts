import { Loc } from 'main.core';
import {
	ALL_USERS_SUBJECT_CODE,
	EntityType,
	GRANT_LEVELS,
	GrantScope,
	META_USER_ALL_USERS,
	PermissionsKind,
	POLICY_LEVEL_NONE,
	SUBTREE_CAPABLE_LEVELS,
	type GrantLevelValue,
	type GrantScopeValue,
	type PermissionsKindValue,
} from '../../../const';
import { decodeSubjectCode, normalizeSubjectCode } from '../../../lib/subject-code/subject-code';
import {
	type GrantsByLevel,
	type MemberModel,
	type PermissionsModel,
} from '../../../model/permissions/types';
import {
	type CollectionDto,
	type CollectionGrantDto,
	type CollectionModel,
	type DocumentGrantDto,
	type PermissionRowDto,
	type PermissionsDto,
	type SavePermissionsDto,
} from './types';

function createEmptyGrants(): GrantsByLevel
{
	return Object.fromEntries(GRANT_LEVELS.map((level) => [level, {}])) as GrantsByLevel;
}

function normalizeLevel(level: unknown): GrantLevelValue | null
{
	const value = String(level ?? '').toLowerCase().trim() as GrantLevelValue;

	return GRANT_LEVELS.includes(value) ? value : null;
}

function normalizeScope(scope: unknown): GrantScopeValue
{
	return String(scope ?? '').toLowerCase().trim() === GrantScope.Subtree
		? GrantScope.Subtree
		: GrantScope.Document;
}

function buildMember(
	row: PermissionRowDto,
	subjectCode: string,
	wireCode: string,
	scope: GrantScopeValue,
): MemberModel
{
	const decoded = decodeSubjectCode(subjectCode);
	const inherited = row.inherited === true;

	return {
		subjectCode,
		wireCodes: [wireCode],
		title: String(row.name ?? '') || subjectCode,
		entityId: decoded?.entityId ?? '',
		entityItemId: decoded?.entityItemId ?? '',
		scope,
		inherited,
		sourceDocumentId: inherited ? (Number(row.sourceDocumentId) || null) : null,
		sourceDocumentTitle: inherited ? String(row.sourceDocumentTitle ?? '') : '',
	};
}

function buildAllUsersMember(): MemberModel
{
	return {
		subjectCode: ALL_USERS_SUBJECT_CODE,
		wireCodes: [ALL_USERS_SUBJECT_CODE],
		title: Loc.getMessage('NOTE_PERMISSIONS_POPUP_ALL_EMPLOYEES') || '',
		entityId: EntityType.MetaUser,
		entityItemId: META_USER_ALL_USERS,
		scope: GrantScope.Document,
		inherited: false,
		sourceDocumentId: null,
		sourceDocumentTitle: '',
	};
}

/**
 * Turns an answer of getPermissions into what the window holds. Inherited rows are kept apart from
 * the editable ones: they are shown inside the selector as non-removable tags and never take part in
 * the save body. The "all employees" policy arrives in its own field and is put into the grants as
 * the wildcard subject, which is where the window shows it.
 */
export function mapDtoToModel(dto: PermissionsDto): PermissionsModel
{
	const byLevel = createEmptyGrants();
	const inheritedByLevel = createEmptyGrants();

	const rows = Array.isArray(dto?.permissions) ? dto.permissions : [];
	for (const row of rows)
	{
		const wireCode = String(row?.subjectCode ?? '').trim();
		const subjectCode = normalizeSubjectCode(wireCode);
		if (subjectCode === '' || subjectCode === ALL_USERS_SUBJECT_CODE)
		{
			continue;
		}

		const level = normalizeLevel(row?.level);
		if (!level)
		{
			continue;
		}

		const target = row?.inherited === true ? inheritedByLevel : byLevel;
		const known = target[level][subjectCode];
		// Every spelling of one group lands on the same key, so the wiki roles take one tag. The
		// codes themselves are kept: each of them names its own circle of people, and a save has to
		// hand back exactly the set it was given.
		if (known)
		{
			if (!known.wireCodes.includes(wireCode))
			{
				known.wireCodes.push(wireCode);
			}

			continue;
		}

		const scope = row?.inherited === true ? GrantScope.Document : normalizeScope(row?.scope);
		target[level][subjectCode] = buildMember(row, subjectCode, wireCode, scope);
	}

	const policyLevel = normalizeLevel(dto?.policyLevel);
	if (policyLevel)
	{
		byLevel[policyLevel][ALL_USERS_SUBJECT_CODE] = buildAllUsersMember();
	}

	return {
		byLevel,
		inheritedByLevel,
	};
}

// A grant keeps the codes it came with; one made in the window has only the code it is filed under.
function wireCodesOf(member: MemberModel): string[]
{
	return (member.wireCodes?.length ?? 0) > 0 ? member.wireCodes : [member.subjectCode];
}

function mapCollectionModelToDto(byLevel: GrantsByLevel): SavePermissionsDto
{
	const permissions: CollectionGrantDto[] = [];
	let policyLevel = POLICY_LEVEL_NONE;

	for (const level of GRANT_LEVELS)
	{
		for (const member of Object.values(byLevel?.[level] ?? {}))
		{
			if (member.subjectCode === ALL_USERS_SUBJECT_CODE)
			{
				policyLevel = level;
				continue;
			}

			for (const subjectCode of wireCodesOf(member))
			{
				permissions.push({ subjectCode, level });
			}
		}
	}

	return { policyLevel, permissions };
}

function mapDocumentModelToDto(byLevel: GrantsByLevel): SavePermissionsDto
{
	const permissions: DocumentGrantDto[] = [];

	for (const level of GRANT_LEVELS)
	{
		for (const member of Object.values(byLevel?.[level] ?? {}))
		{
			if (member.subjectCode === ALL_USERS_SUBJECT_CODE)
			{
				continue;
			}

			// Subtree scope is valid only for positive levels; mirror the backend guard so a
			// malformed level never ships an invalid scope pairing.
			const scope = (member.scope === GrantScope.Subtree && SUBTREE_CAPABLE_LEVELS.includes(level))
				? GrantScope.Subtree
				: GrantScope.Document;

			for (const subjectCode of wireCodesOf(member))
			{
				permissions.push({ subjectCode, level, scope });
			}
		}
	}

	return { permissions };
}

/**
 * Turns the editable grants into a save body. A collection lifts the wildcard subject out into
 * policyLevel; an article carries a scope on every grant and knows no policy.
 */
export function mapModelToDto(kind: PermissionsKindValue, byLevel: GrantsByLevel): SavePermissionsDto
{
	return kind === PermissionsKind.Collection
		? mapCollectionModelToDto(byLevel)
		: mapDocumentModelToDto(byLevel);
}

export function mapCollectionDtoToModel(dto: CollectionDto | null, fallbackName: string): CollectionModel | null
{
	const id = Number(dto?.id ?? 0);
	if (!id)
	{
		return null;
	}

	return {
		id,
		name: String(dto?.name ?? '') || fallbackName,
		position: Number(dto?.position ?? 0),
	};
}
