import { Loc, Type } from 'main.core';

const NAMED_LIMIT = 3;

const DEPARTMENT_ACCESS_STATES = Object.freeze({
	NONE: 'none',
	PARTIAL: 'partial',
});

export type RecipientIssue = { name: string, code: string, text: string };
// The counters come only to a holder of the right to manage BI rights; anyone else gets the state alone.
export type DepartmentIssue = { id: number, state: string, withoutAccess: ?number, total: ?number };

/**
 * The warning under a recipients field grows by reasons, not by people (AC-031): a reason takes one
 * line however many share it, and only the first names are spelled out. The note about people left
 * unchecked and the one about scope values of departments come last, as they speak of the whole list.
 */
export function buildRecipientWarningLines({
	recipients,
	departments,
	departmentTitles,
	isTruncated,
	checkedCount,
	isDepartmentTruncated = false,
	checkedDepartmentCount = 0,
	hasScopeValue,
}: {
	recipients: Array<RecipientIssue>,
	departments: Array<DepartmentIssue>,
	departmentTitles: Map<number, string>,
	isTruncated: boolean,
	checkedCount: number,
	isDepartmentTruncated?: boolean,
	checkedDepartmentCount?: number,
	hasScopeValue: boolean,
}): Array<string>
{
	const titled = departments
		.map((issue) => ({ ...issue, title: departmentTitles.get(issue.id) }))
		.filter((issue) => Type.isStringFilled(issue.title))
	;

	const lines = [
		...buildPeopleLines(recipients),
		...buildNoAccessLines(titled.filter((issue) => issue.state === DEPARTMENT_ACCESS_STATES.NONE)),
		...buildPartialLines(titled.filter(
			(issue) => issue.state === DEPARTMENT_ACCESS_STATES.PARTIAL && (isUncounted(issue) || issue.withoutAccess > 0),
		)),
	];

	if (isTruncated)
	{
		lines.push(Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_RECIPIENT_ACCESS_TRUNCATED', { '#COUNT#': checkedCount }));
	}

	if (isDepartmentTruncated)
	{
		lines.push(Loc.getMessage(
			'BIZPROC_JS_AI_AGENTS_ACTIVATOR_RECIPIENT_DEPARTMENTS_TRUNCATED',
			{ '#COUNT#': checkedDepartmentCount },
		));
	}

	if (hasScopeValue && departmentTitles.size > 0)
	{
		lines.push(Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_RECIPIENT_DEPARTMENT_SCOPE'));
	}

	return lines;
}

function buildPeopleLines(recipients: Array<RecipientIssue>): Array<string>
{
	const groups = new Map();
	recipients.forEach((issue) => {
		const group = groups.get(issue.code) ?? { text: issue.text, names: [] };
		group.names.push(issue.name);
		groups.set(issue.code, group);
	});

	return [...groups.values()].map(({ text, names }) => {
		const rest = names.length - NAMED_LIMIT;
		if (rest > 0)
		{
			return Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_RECIPIENT_ACCESS_ISSUE_MORE', {
				'#NAMES#': joinFirst(names),
				'#COUNT#': rest,
				'#REASON#': text,
			});
		}

		return Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_RECIPIENT_ACCESS_ISSUE', {
			'#NAME#': joinFirst(names),
			'#REASON#': text,
		});
	});
}

function buildNoAccessLines(issues: Array<DepartmentIssue & { title: string }>): Array<string>
{
	if (issues.length === 0)
	{
		return [];
	}

	const titles = issues.map((issue) => issue.title);
	if (titles.length === 1)
	{
		return [Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_RECIPIENT_DEPARTMENT_NO_ACCESS', { '#DEPARTMENT#': titles[0] })];
	}

	const rest = titles.length - NAMED_LIMIT;
	if (rest > 0)
	{
		return [Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_RECIPIENT_DEPARTMENTS_NO_ACCESS_MORE', {
			'#DEPARTMENTS#': joinFirst(titles),
			'#COUNT#': rest,
		})];
	}

	return [Loc.getMessage('BIZPROC_JS_AI_AGENTS_ACTIVATOR_RECIPIENT_DEPARTMENTS_NO_ACCESS', { '#DEPARTMENTS#': joinFirst(titles) })];
}

function buildPartialLines(issues: Array<DepartmentIssue & { title: string }>): Array<string>
{
	const lines = issues.slice(0, NAMED_LIMIT).map((issue) => {
		if (isUncounted(issue))
		{
			return Loc.getMessage(
				'BIZPROC_JS_AI_AGENTS_ACTIVATOR_RECIPIENT_DEPARTMENT_PARTIAL_UNCOUNTED',
				{ '#DEPARTMENT#': issue.title },
			);
		}

		return Loc.getMessage(
			'BIZPROC_JS_AI_AGENTS_ACTIVATOR_RECIPIENT_DEPARTMENT_PARTIAL',
			{ '#DEPARTMENT#': issue.title, '#COUNT#': issue.withoutAccess, '#TOTAL#': issue.total },
		);
	});

	const rest = issues.length - NAMED_LIMIT;
	if (rest > 0)
	{
		lines.push(Loc.getMessagePlural('BIZPROC_JS_AI_AGENTS_ACTIVATOR_RECIPIENT_DEPARTMENTS_PARTIAL_REST', rest, { '#COUNT#': rest }));
	}

	return lines;
}

function isUncounted(issue: DepartmentIssue): boolean
{
	return !Type.isNumber(issue.withoutAccess) || !Type.isNumber(issue.total);
}

function joinFirst(names: Array<string>): string
{
	return names.slice(0, NAMED_LIMIT).join(', ');
}
