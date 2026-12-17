import { Dom, Tag } from 'main.core';
import { EventEmitter } from 'main.core.events';

import {
	type EditorLayout,
	type Layout,
	type ProgressbarStages,
	type TabsLayout,
} from '../../infrastructure/service/layout-service/layout-service';
import { type Fragment, loadFragmentAssets, mountFragment } from '../../lib/fragment/fragment';

export const STAGES_APPLY_EVENT = 'BX.Crm.EntityDetails.ViewSync:onStagesApply';

type TabManager = {
	applyOrder?: (order: string[]) => void,
	applyContext?: (context: TabsLayout['context']) => string[],
};

// looked up at the time of the apply: the progress bar and the timeline menu are recreated by their fragments
export type CardPorts = {
	entityTypeId: number,
	entityId: number,
	editorGuid: string,
	categoryChangerTarget: string,
	getEditor(): { applyLayout(layout: EditorLayout): void, getContainer(): HTMLElement | null } | null,
	getTabManager(): TabManager | null,
	getProgressControl(): { release(): void } | null,
	getProgressBarRoot(): HTMLElement | null,
	getMenuBar(): { destroy(): void } | null,
	// the node that holds the whole markup of the menu of the timeline
	getMenuBarRoot(): HTMLElement | null,
	rerenderCategoryChanger(target: string, params: Object): void,
};

export type ApplyLayoutOptions = {
	loadAssets?: (fragments: Fragment[]) => Promise<void>,
};

export class ApplyLayoutError extends Error
{
	// the old layout is broken: a part of the new one is already on the page
	isDomChanged: boolean;
	reason: unknown;

	constructor(isDomChanged: boolean, reason: unknown = null)
	{
		super(reason instanceof Error ? reason.message : 'The layout is not applied');
		this.name = 'ApplyLayoutError';
		this.isDomChanged = isDomChanged;
		this.reason = reason;
	}
}

function applyStages(stages: NonNullable<Layout['stages']>, card: CardPorts): void
{
	if (stages.kind === 'stageflow')
	{
		EventEmitter.emit(STAGES_APPLY_EVENT, {
			entityTypeId: card.entityTypeId,
			entityId: card.entityId,
			stages,
		});

		return;
	}

	const { categoryChanger } = stages as ProgressbarStages;
	card.rerenderCategoryChanger(card.categoryChangerTarget, {
		entityTypeId: card.entityTypeId,
		entityId: card.entityId,
		editorGuid: card.editorGuid,
		...categoryChanger,
	});
}

async function mountProgressBar(stages: ProgressbarStages, card: CardPorts): Promise<void>
{
	const root = card.getProgressBarRoot();
	if (!root)
	{
		return;
	}

	card.getProgressControl()?.release();
	await mountFragment(stages.fragment, root);
}

async function mountMenuBar(fragment: Fragment, card: CardPorts): Promise<void>
{
	const root = card.getMenuBarRoot();
	if (!root)
	{
		return;
	}

	// the new menu is created with the id of the old one
	card.getMenuBar()?.destroy();
	const target = Tag.render`<div></div>`;
	Dom.clean(root);
	Dom.append(target, root);
	await mountFragment(fragment, target);
}

function applyTabs(tabs: TabsLayout, card: CardPorts): void
{
	const tabManager = card.getTabManager();
	tabManager?.applyOrder?.(tabs.order);
	tabManager?.applyContext?.(tabs.context);
}

export async function applyLayout(layout: Layout, card: CardPorts, options: ApplyLayoutOptions = {}): Promise<void>
{
	const loadAssets = options.loadAssets ?? loadFragmentAssets;
	const progressbar = layout.stages?.kind === 'progressbar' ? layout.stages as ProgressbarStages : null;
	// the assets of the whole response come on the first of its fragments
	const fragments = [progressbar?.fragment, layout.menubar].filter(Boolean) as Fragment[];
	const editor = card.getEditor();
	const editorContainer = editor?.getContainer() ?? null;

	Dom.attr(editorContainer, 'inert', true);
	try
	{
		try
		{
			await loadAssets(fragments);
		}
		catch (error)
		{
			throw new ApplyLayoutError(false, error);
		}

		try
		{
			if (progressbar)
			{
				await mountProgressBar(progressbar, card);
			}

			if (layout.menubar)
			{
				await mountMenuBar(layout.menubar, card);
			}

			if (layout.tabs)
			{
				applyTabs(layout.tabs, card);
			}

			if (layout.stages)
			{
				applyStages(layout.stages, card);
			}

			if (layout.editor)
			{
				editor?.applyLayout(layout.editor);
			}
		}
		catch (error)
		{
			throw new ApplyLayoutError(true, error);
		}
	}
	finally
	{
		Dom.attr(editorContainer, 'inert', null);
	}
}
