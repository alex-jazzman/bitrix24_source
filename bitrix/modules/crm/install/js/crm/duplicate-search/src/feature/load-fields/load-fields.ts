// Load the rule editor's initial data or reset its rule to the current default.
// Network calls live only here; `field-picker`
// and `template-bar` stay presentation-only and never call `infrastructure/service` themselves.
import { searchService } from '../../infrastructure/service/search/search';
import { SearchServiceError } from '../../infrastructure/service/search/mappers';
import { fromDto } from '../../model/rule/rule';
import { resolveErrorView } from '../../lib/error-view/error-view';
import { projectSearchFields } from '../../lib/search-capabilities/search-capabilities';
import type { ErrorView } from '../../lib/error-view/error-view';
import type { RuleField, SearchRule, Template } from '../../types';

export type LoadFieldsResult =
	| { status: 'success', fields: RuleField[], rule: SearchRule, templates: Template[] }
	| { status: 'error', view: ErrorView }
;

export type ResetRuleResult =
	| { status: 'success', rule: SearchRule }
	| { status: 'error', view: ErrorView }
;

export async function resetRule(entityTypeId: number): Promise<ResetRuleResult>
{
	try
	{
		const response = await searchService.loadDefaultRule(entityTypeId);

		return { status: 'success', rule: fromDto(response.rule) };
	}
	catch (error)
	{
		return { status: 'error', view: toErrorView(error) };
	}
}

export async function loadRuleEditorData(entityTypeId: number): Promise<LoadFieldsResult>
{
	try
	{
		const [fieldsResponse, templatesResponse] = await Promise.all([
			searchService.loadFields(entityTypeId),
			searchService.loadTemplates(entityTypeId),
		]);

		return {
			status: 'success',
			fields: projectSearchFields(fieldsResponse.fields),
			rule: Array.isArray(fieldsResponse.rule) ? fromDto(fieldsResponse.rule) : [],
			templates: templatesResponse.templates,
		};
	}
	catch (error)
	{
		return { status: 'error', view: toErrorView(error) };
	}
}

function toErrorView(error: unknown): ErrorView
{
	if (error instanceof SearchServiceError)
	{
		return resolveErrorView(error);
	}

	return resolveErrorView({ code: 'DUPLICATE_SEARCH_TRANSPORT_ERROR', message: String(error), customData: null });
}
