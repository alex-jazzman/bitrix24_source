// Use-case: everything `template-bar` needs beyond the initial load (`feature/load-fields` already
// fetches the list once) — applying a template's rule, saving the current rule as a new template,
// deleting one, and re-reading the list after either mutation.
import { fromDto } from '../../model/rule/rule';
import { searchService } from '../../infrastructure/service/search/search';
import { SearchServiceError } from '../../infrastructure/service/search/mappers';
import { ErrorBranch, resolveErrorView } from '../../lib/error-view/error-view';
import type { SearchRule, Template } from '../../types';

/** A template with `isApplicable: false` cannot be selected — there is nothing in this delivery
 * that fixes it, so the interface only offers to delete it. */
export function isTemplateSelectable(template: Template): boolean
{
	return template.isApplicable;
}

export function applyTemplate(template: Template): SearchRule
{
	return fromDto(template.rule);
}

export type TemplateActionOutcome =
	| { type: 'ruleEmpty', message: string }
	| { type: 'strictnessNotAllowed', message: string, fieldId: string, allowedStrictness: string[] }
	| { type: 'templateNotFound', message: string }
	| { type: 'restricted', message: string }
	| { type: 'error', message: string }
;

export type SaveTemplateResult =
	| { status: 'success', templateId: number }
	| { status: 'failure', outcome: TemplateActionOutcome }
;

export async function saveTemplate(entityTypeId: number, title: string, rule: SearchRule): Promise<SaveTemplateResult>
{
	try
	{
		const response = await searchService.saveTemplate(entityTypeId, title, rule);

		return { status: 'success', templateId: response.templateId };
	}
	catch (error)
	{
		return { status: 'failure', outcome: classify(error) };
	}
}

export type DeleteTemplateResult =
	| { status: 'success' }
	| { status: 'failure', outcome: TemplateActionOutcome }
;

export async function deleteTemplate(templateId: number): Promise<DeleteTemplateResult>
{
	try
	{
		await searchService.deleteTemplate(templateId);

		return { status: 'success' };
	}
	catch (error)
	{
		return { status: 'failure', outcome: classify(error) };
	}
}

export type ListTemplatesResult =
	| { status: 'success', templates: Template[] }
	| { status: 'failure', outcome: TemplateActionOutcome }
;

export async function listTemplates(entityTypeId: number): Promise<ListTemplatesResult>
{
	try
	{
		const response = await searchService.loadTemplates(entityTypeId);

		return { status: 'success', templates: response.templates };
	}
	catch (error)
	{
		return { status: 'failure', outcome: classify(error) };
	}
}

function classify(error: unknown): TemplateActionOutcome
{
	if (!(error instanceof SearchServiceError))
	{
		return { type: 'error', message: String(error) };
	}

	const view = resolveErrorView(error);

	switch (view.branch)
	{
		case ErrorBranch.Restricted:
			return { type: 'restricted', message: view.message };

		case ErrorBranch.RuleEmpty:
			return { type: 'ruleEmpty', message: view.message };

		case ErrorBranch.StrictnessNotAllowed:
			return {
				type: 'strictnessNotAllowed',
				message: view.message,
				fieldId: view.fieldId,
				allowedStrictness: view.allowedStrictness,
			};

		case ErrorBranch.TemplateNotFound:
			return { type: 'templateNotFound', message: view.message };

		default:
			return { type: 'error', message: view.message };
	}
}
