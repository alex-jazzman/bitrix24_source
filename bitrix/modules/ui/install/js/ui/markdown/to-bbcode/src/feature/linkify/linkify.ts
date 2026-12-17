import { Type } from 'main.core';
import { DefaultBBCodeScheme, type BBCodeRootNode } from 'ui.bbcode.model';
import { encodeTagValue, isAllowedUrl, UNLINKED_TAGS } from 'ui.bbcode.parser';
import { LinkParser, type LinkParserToken } from 'ui.link-parser';

import { type NodePlan } from '../../model/result/result';

export type LinkPlanner = (name: string, children?: readonly NodePlan[], value?: string) => NodePlan;
// Takes back the plans of a text run that linked plans replace.
export type PlanRelease = (count: number) => void;

// Texts of a built tree that linkify has already read whole and found without links: reading them again costs
// as much as the first time, and it is quadratic in a long run without spaces.
export const linklessTexts: WeakMap<BBCodeRootNode, ReadonlySet<string>> = new WeakMap();

const linkParser = new LinkParser();
// Schemes the converters link besides the former ones: only as the address the text spells, never one built from it.
const SPELLED_SCHEMES: ReadonlySet<string> = new Set(['ftp', 'bitrix24', 'skype', 'callto', 'magnet']);
const SCHEME = /^([a-z][\d+.a-z-]*):/i;

/**
 * Links the addresses the editor links on import, so the proof reads back the tree the editor will hold.
 * An address the policy rejects, or one that touches literal code, stays text for the proof to refuse.
 */
export function linkify(
	plans: readonly NodePlan[],
	target: string,
	planner: LinkPlanner,
	release: PlanRelease,
	linkless: Set<string>,
): NodePlan[]
{
	const scheme = new DefaultBBCodeScheme({ fileTag: 'none' } as never);

	return linkifyChildren(plans, target, scheme, { planner, release, linkless });
}

type Planning = { readonly planner: LinkPlanner; readonly release: PlanRelease; readonly linkless: Set<string> };

function linkifyChildren(
	plans: readonly NodePlan[],
	parent: string,
	scheme: DefaultBBCodeScheme,
	planning: Planning,
): NodePlan[]
{
	const result: NodePlan[] = [];
	let run: NodePlan[] = [];
	const flush = (): void => {
		result.push(...linkifyRun(run, parent, scheme, planning));
		run = [];
	};

	for (const plan of plans)
	{
		if (plan.name === '#text')
		{
			run.push(plan);
			continue;
		}
		flush();
		const linked = UNLINKED_TAGS.has(plan.name) || plan.children.length === 0
			? plan
			: { ...plan, children: linkifyChildren(plan.children, plan.name, scheme, planning) }
		;
		result.push(linked);
	}
	flush();

	return result;
}

function linkifyRun(
	run: readonly NodePlan[],
	parent: string,
	scheme: DefaultBBCodeScheme,
	{ planner, release, linkless }: Planning,
): readonly NodePlan[]
{
	if (run.length === 0 || !scheme.isChildAllowed(parent, 'url'))
	{
		return run;
	}
	const joined = run.map((plan) => plan.value).join('');
	const tokens = tokenize(joined);
	if (!tokens.some((token) => !Type.isNull(hrefOf(token))))
	{
		linkless.add(joined);

		return run;
	}
	release(run.length);
	const literals = literalRanges(run);
	// The tokens and the literal ranges both go in the order of the text, so a range that ends before a link
	// is left behind for good: looking through all of them for every link cost a square of their number
	let literal = 0;
	const isLiteral = (start: number, end: number): boolean => {
		while (literal < literals.length && literals[literal][1] <= start)
		{
			literal++;
		}

		return literal < literals.length && literals[literal][0] < end;
	};
	const result: NodePlan[] = [];
	let text = '';
	let offset = 0;
	for (const token of tokens)
	{
		const value = token.value;
		const start = offset;
		const end = start + value.length;
		offset = end;
		const href = tagValueOf(token);
		if (Type.isNull(href) || !isAllowedUrl(href) || isLiteral(start, end))
		{
			text += value;
			continue;
		}

		if (text.length > 0)
		{
			result.push(planner('#text', [], text));
			text = '';
		}
		result.push(planner('url', [planner('#text', [], value)], href));
	}

	if (text.length > 0)
	{
		result.push(planner('#text', [], text));
	}

	return result;
}

function literalRanges(run: readonly NodePlan[]): Array<[number, number]>
{
	const ranges: Array<[number, number]> = [];
	let offset = 0;
	for (const plan of run)
	{
		if (plan.literal)
		{
			ranges.push([offset, offset + plan.value.length]);
		}
		offset += plan.value.length;
	}

	return ranges;
}

// Whether the reader makes a link out of some part of the text of one of its text nodes.
export function holdsLink(text: string): boolean
{
	return tokenize(text).some((token) => !Type.isNull(hrefOf(token)));
}

function tokenize(text: string): LinkParserToken[]
{
	return linkParser.parse(text);
}

// The href in the spelling a tag value holds, as the reader writes it.
function tagValueOf(token: LinkParserToken): string | null
{
	const href = hrefOf(token);

	return Type.isNull(href) ? null : encodeTagValue(href);
}

// The href of the link the token becomes, or null when the token stays text.
function hrefOf(token: LinkParserToken): string | null
{
	if (token.type === 'text')
	{
		return null;
	}

	const scheme = SCHEME.exec(token.href)?.[1]?.toLowerCase() ?? '';
	if (SPELLED_SCHEMES.has(scheme) && token.href !== token.value)
	{
		return null;
	}

	return token.href;
}
