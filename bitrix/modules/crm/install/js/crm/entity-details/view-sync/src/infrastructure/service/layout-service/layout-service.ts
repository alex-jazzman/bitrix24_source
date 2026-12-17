import { ajax, Type } from 'main.core';

import { type Fragment } from '../../../lib/fragment/fragment';
import { LayoutLoadError } from './layout-load-error';

export { LayoutLoadError };

export type ViewKey = {
	configId: string,
	entityTypeId: number,
	categoryId: number,
	scope: string,
	userScopeId: number,
};

export type LayoutPart = 'editor' | 'stages' | 'tabs' | 'menubar';

export type LayoutRequest = {
	entityTypeId: number,
	entityId: number,
	parts: LayoutPart[],
	tabIds?: string[],
	menuBarId?: string | null,
};

// the keys of arResult of crm.entity.editor that BX.UI.EntityEditor#applyLayout takes
export type EditorLayout = {
	configId: string,
	entityData?: Record<string, unknown>,
	[key: string]: unknown,
};

export type StageflowStages = {
	kind: 'stageflow',
	categoryId: number,
	categories: Object[],
	stages: Object[],
	currentStageId: string,
	isStageFlowActive: boolean,
};

export type ProgressbarStages = {
	kind: 'progressbar',
	fragment: Fragment,
	categoryChanger: {
		categoryId: number,
		categories: Object[],
		labelTemplate: string | null,
	},
};

export type TabsLayout = {
	order: string[],
	context: { [tabId: string]: { url?: string } },
};

export type Layout = {
	view: ViewKey,
	pullTag: string,
	editor?: EditorLayout,
	stages?: StageflowStages | ProgressbarStages,
	tabs?: TabsLayout,
	menubar?: Fragment,
};

export const LayoutErrorCode = Object.freeze({
	AccessDenied: 'ACCESS_DENIED',
	NotFound: 'NOT_FOUND',
	UnsupportedType: 'UNSUPPORTED_TYPE',
	Unknown: 'UNKNOWN',
});

type ErrorResponse = {
	errors?: Array<{ code?: unknown, message?: unknown }>,
};

export class LayoutService
{
	static ACTION: string = 'crm.entitydetails.cardview.load';

	static async load(request: LayoutRequest): Promise<Layout>
	{
		const data: Record<string, unknown> = {
			entityTypeId: request.entityTypeId,
			entityId: request.entityId,
			parts: request.parts,
		};
		if (Type.isArrayFilled(request.tabIds))
		{
			data.tabIds = request.tabIds;
		}

		if (Type.isStringFilled(request.menuBarId))
		{
			data.menuBarId = request.menuBarId;
		}

		try
		{
			const response = await ajax.runAction(LayoutService.ACTION, { data });

			return response.data as Layout;
		}
		catch (response)
		{
			const error = (response as ErrorResponse)?.errors?.[0];
			const code = Type.isStringFilled(error?.code) ? error.code : LayoutErrorCode.Unknown;

			throw new LayoutLoadError(code, Type.isStringFilled(error?.message) ? error.message : '');
		}
	}
}
