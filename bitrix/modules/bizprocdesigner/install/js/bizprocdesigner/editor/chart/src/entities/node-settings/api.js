import { ajax, Type } from 'main.core';
import { ApiError } from '../../shared/api';
import { type ActivityData, type BaseSettingsSummaryItem } from '../../shared/types';
import {
	type ActionDictEntry,
	type AvailableBlocks,
	type CapabilityCatalog,
	type NodeSettings,
	type Rule,
	type AutofillConflict,
} from './types';

const post = async (action: string, data: Object): Promise<Object | null> => {
	const response = await ajax.runAction(`bizprocdesigner.v2.${action}`, {
		method: 'POST',
		json: data,
	});

	if (response.status === 'success')
	{
		return response.data;
	}

	throw new ApiError(response);
};

// Reserved name of the rules container of a node without input ports: the transport keys that
// container by this name instead of a port id (server side: ComplexActivityService::PORTLESS_RULES_KEY).
// It is not a port: no port is created on the canvas, none reaches the saved template, and the node
// keeps no incoming wire.
export const PORTLESS_RULES_KEY = 'n0';

export type RelationPackageEntry = {
	id: string,
	fieldId: string,
	targetDocumentType: Array<string>,
	required?: boolean,
}

export type RelationSource = {
	blockId: string,
	documentType: Array<string>,
	outputs: Array<string>,
	documentOutput: string,
	distance?: number,
	package?: Array<RelationPackageEntry>,
}

export type ComplexNodeLoadSettingsPayload = {
	title: string,
	description: string,
	// Keyed by input port id, or by PORTLESS_RULES_KEY for a node without input ports: the value has
	// the same shape either way.
	rules: { [string]: Rule },
	actions: { [string]: ActionDictEntry },
	fixedDocumentType: Array<string> | null,
	fixedDocumentTypeSigned: string | null,
	filterSupported: boolean,
	availableBlocks?: AvailableBlocks,
	// Field code -> bizproc expression "{=blockId:propertyId}". Absent/empty when there is no match.
	// Backend checks complexNodeConnections and template access; empty map = autofill inactive.
	autofillMap?: { [string]: string },
	// Document the condition block of the node is decided on, as the node stands saved. Null for every
	// node the server declares no such channel for.
	conditionDocumentType: Array<string> | null,
	// Names of the form properties the document of the condition is derived from. An empty list is what
	// says the node has no such channel at all, so the panel never asks the server about it.
	conditionDocumentSourceFields: Array<string>,
	autofillRequiredFields?: Array<string>,
	autofillConflicts?: Array<AutofillConflict>,
	// Summary of the values of the node for the unbound block of its general settings seeded on open, when
	// the saved rules hold no such block to carry it. Absent or null otherwise and while rulesSummary is off.
	baseSettingsSummary?: Array<BaseSettingsSummaryItem> | null,
}

// Answer of the condition-document channel: always an object, and a null type inside it is an answer of
// its own - "the condition is decided on the document of the template". A refusal is the bare null of a
// response that carries errors instead (see post).
export type ConditionDocumentTypePayload = {
	conditionDocumentType: Array<string> | null,
}

export type SettingsTemplateContext = {
	viewTemplateId?: number,
	draftId?: number,
	authoringDocumentType?: Array<string>,
};

export const complexNodeApi = Object.freeze({
	loadSettings: async (
		activity: ActivityData,
		sources: Array<RelationSource> = [],
		documentType: Array<string> = [],
		templateId: number = 0,
		context: SettingsTemplateContext = {},
	): ComplexNodeLoadSettingsPayload | null => {
		const payload: {
			activity: ActivityData,
			sources?: Array<RelationSource>,
			documentType?: Array<string>,
			templateId: number,
			draftId?: number,
			authoringDocumentType?: Array<string>,
		} = { activity, templateId, ...context };
		// The template names the declarations the server resolves the preview of a rule against, so it goes
		// with every load; relation sources are what makes the request an autofill one on top of that.
		if (sources.length > 0)
		{
			payload.sources = sources;
		}

		if (documentType.length > 0)
		{
			payload.documentType = documentType;
		}

		const data = context.viewTemplateId > 0
			? await post('Integration.AiAgent.TemplateView.loadComplexNodeSettings', {
				templateId: context.viewTemplateId,
				activityName: activity.Name,
			})
			: await post('Activity.Complex.loadSettings', payload)
		;
		if (!data)
		{
			return null;
		}

		return {
			...data,
			autofillMap: Type.isPlainObject(data.autofillMap) ? data.autofillMap : {},
			autofillRequiredFields: Type.isArray(data.autofillRequiredFields) ? data.autofillRequiredFields : [],
			autofillConflicts: Type.isArray(data.autofillConflicts) ? data.autofillConflicts : [],
		};
	},
	saveSettings: async (
		settings: NodeSettings,
		activity: ActivityData,
		documentType,
		templateId: number = 0,
		context: SettingsTemplateContext = {},
	): ActivityData | null => {
		const nodeSettingsPayload = {
			...settings,
			rules: Object.fromEntries(settings.rules),
			relations: Object.fromEntries(settings.relations),
			actions: Object.fromEntries(settings.actions),
		};

		const data = await post('Activity.Complex.saveSettings', {
			saveSettingsRequest: nodeSettingsPayload,
			activity,
			documentType,
			templateId,
			...context,
		});
		if (!data?.activity)
		{
			return null;
		}

		return data.activity;
	},
	getCapabilityCatalog: async (
		activity: ActivityData,
		documentType: Array<string>,
		templateId: number = 0,
		context: SettingsTemplateContext = {},
	): Promise<CapabilityCatalog | null> => {
		if (context.viewTemplateId > 0)
		{
			return post('Integration.AiAgent.TemplateView.getComplexNodeCapabilityCatalog', {
				templateId: context.viewTemplateId,
				activityName: activity.Name,
			});
		}

		const data = await post('Activity.Complex.getCapabilityCatalog', {
			activity,
			documentType,
			templateId,
			...context,
		});

		return data ?? null;
	},
	/**
	 * The document the condition of the node is decided on for the values its settings form holds right
	 * now. The form data goes as it stands, unconverted and unvalidated: the server reads the declared
	 * source properties out of it and answers by them alone, so an unfilled required property of the form
	 * costs neither a stale document nor a second round trip.
	 */
	getConditionDocumentType: async (
		activity: ActivityData,
		formData: Object,
		documentType: Array<string>,
		templateId: number = 0,
		context: SettingsTemplateContext = {},
	): Promise<ConditionDocumentTypePayload | null> => {
		return post('Activity.Complex.getConditionDocumentType', {
			activity,
			formData,
			documentType,
			templateId,
			...context,
		});
	},
	saveRuleSettings: async (
		rule: Rule,
		documentType,
		templateId: number = 0,
		activity: ?ActivityData = null,
		context: SettingsTemplateContext = {},
	): Promise<Rule | null> => {
		const data = await post('Activity.Complex.saveRule', {
			portRule: rule,
			documentType,
			templateId,
			...(activity ? { activity } : {}),
			...context,
		});
		if (!data)
		{
			return null;
		}

		return data;
	},
});
