import { Extension, Loc, Tag, Uri, Dom } from 'main.core';
import { Popup, PopupManager } from 'main.popup';
import { type Slider, type LinkOptions, type SliderEvent } from 'main.sidepanel';

import { FocusMonitor } from 'ui.a11y';
import { renderSkeleton } from 'ui.system.skeleton';
import { type BitrixVueComponentProps } from 'ui.vue3';

import { idUtils } from 'tasks.v2.lib.id-utils';
import { type TaskModel } from 'tasks.v2.model.tasks';
import { type CheckListCopyDraftPayload } from 'tasks.v2.provider.service.check-list-service';
import './task-card.css';

export type Params = TaskModel & {
	taskId?: number,
	checkListCopyDraft?: CheckListCopyDraftPayload,
	embedded?: boolean,
	analytics: AnalyticsParams,
	url?: string,
	link?: LinkOptions,
	closeCompleteUrl?: string,
	focusVisible?: boolean,
	onCloseEmbedded?: () => void,
	// TaskField.* whose sheet opens automatically
	openField?: string,
	openReplicationSheet?: boolean,
	// ReplicationSheetSection.* to scroll to and highlight once the replication sheet opens
	replicationSheetSection?: string,
	// open the replication agenda right away, optionally pre-filtered
	openReplicationAgenda?: boolean,
	replicationAgendaRange?: { from: ?number, to: ?number },
	// TaskField.* to show unfolded even with no value yet (the opener knows the field is the point)
	filledFields?: string[],
};

export type EmbedParams = {
	mount: () => void,
	unmount: () => void,
	taskId: number | string,
	taskUrl: string,
};

export type AnalyticsParams = {
	context: string,
	additionalContext: string,
	element: string,
	// set by callers that send their own creation event instead of click_create, handled by the full card only
	skipClickCreate?: boolean,
};

export type AppField = {
	title: string,
	component: BitrixVueComponentProps,
	props: { [prop: string]: any },
	chip: AppChip,
	withSeparator: boolean,
	printIgnore?: boolean,
};

export type AppChip = {
	component: BitrixVueComponentProps,
	props: { [prop: string]: any },
	events: { [event: string]: Function },
	collapsed: boolean,
	isEnabled: boolean,
};

type TaskCardSettings = {
	userId: number,
	formV2Enabled: boolean,
	userTaskPath: string,
	groupTaskPath: string,
	templatePath: string,
	userDetailUrlTemplate: string,
	hasMandatoryTaskUserFields: boolean,
	hasMandatoryTemplateUserFields: boolean,
};

const settings: TaskCardSettings = Extension.getSettings('tasks.v2.application.task-card');
const load = top.BX.Runtime.loadExtension;

export class TaskCard
{
	static showCompactCard(params: Params = {}): void
	{
		TaskCard.#captureInputModality(params);

		if (window !== top)
		{
			void load('tasks.v2.application.task-card').then((exports) => exports.TaskCard.showCompactCard(params));

			return;
		}

		const hasMandatoryUserFields = idUtils.isTemplate(params.taskId ?? 0)
			? settings.hasMandatoryTemplateUserFields
			: settings.hasMandatoryTaskUserFields
		;

		if (hasMandatoryUserFields && settings.formV2Enabled)
		{
			this.showFullCard(params);

			return;
		}

		const id = `tasks-compact-card-${params.taskId}`;
		if (PopupManager.getPopupById(id))
		{
			return;
		}

		const content = Tag.render`<div/>`;
		void renderSkeleton(
			'/bitrix/js/tasks/v2/application/task-card/src/skeleton.html?v=2',
			content,
		);

		let card = null;
		const popup = new Popup({
			id,
			className: 'tasks-compact-card-popup',
			width: 580,
			minHeight: 324,
			borderRadius: '16px',
			noAllPaddings: true,
			content,
			cacheable: false,
			closeByEsc: true,
			autoHide: true,
			// Keep and restore focus regardless of the server-side accessibility default (trap is off by default).
			focusTrap: {
				looped: true,
				restoreFocus: true,
				startBoundary: () => card?.getParticipantsHintBoundary('last') ?? null,
				endBoundary: () => card?.getParticipantsHintBoundary('first') ?? null,
			},
			ariaLabel: Loc.getMessage('TASKS_V2_TC_COMPACT_DIALOG_LABEL'),
			events: {
				onClose: (): void => card?.onClose(),
				onAfterClose: (): void => card?.unmount(),
				onDestroy: (): void => card?.unmount(),
			},
			overlay: {
				opacity: 100,
				backgroundColor: '#0363',
				blur: 'blur(2px)',
			},
		});

		void load('tasks.v2.application.task-compact-card').then((exports) => {
			card = new exports.TaskCompactCard(params);
			card.mount(popup);
		});

		// main.popup does not set aria-modal; set it before show() so the dialog is modal even if the app fails to load.
		Dom.attr(popup.getPopupContainer(), 'aria-modal', 'true');

		popup.show();
	}

	static showFullCard(params: Params = {}): void
	{
		TaskCard.#captureInputModality(params);

		let card = null;
		const options = {
			contentCallback: async (slider: Slider): Promise<HTMLElement> => {
				const exports = await load('tasks.v2.application.task-full-card');

				card = new exports.TaskFullCard(params);

				return card.mount(slider);
			},
			events: {
				onClose: (event: SliderEvent): void => card?.onClose(event),
				onCloseComplete: (): void => {
					if (card)
					{
						card.onCloseComplete();
					}
					else if (params.closeCompleteUrl)
					{
						location.href = params.closeCompleteUrl;
					}
				},
			},
		};

		BX.SidePanel.Instance.open(params.url ?? this.getUrl(params.taskId), options);
	}

	static embedFullCard(params: Params): EmbedParams
	{
		let card = null;
		let unmounted = false;

		const loading = load('tasks.v2.application.task-full-card');

		return {
			mount: (container: HTMLElement) => {
				const skeleton = Tag.render`<div style="width: 100%; height: 100%" />`;

				Dom.attr(container, 'aria-busy', 'true');
				Dom.append(skeleton, container);

				void renderSkeleton(
					'/bitrix/js/tasks/v2/application/task-card/src/skeleton-full-embedded.html?v=1',
					skeleton,
				);

				void loading.then((exports) => {
					if (unmounted)
					{
						return;
					}

					Dom.remove(skeleton, container);
					Dom.attr(container, 'aria-busy', null);

					card = new exports.TaskFullCard(params);
					void card.mountEmbedded(container);
				});
			},
			unmount: () => {
				unmounted = true;
				card?.unmountEmbedded();
			},
			taskId: params?.taskId,
			taskUrl: TaskCard.getUrl(params.taskId),
		};
	}

	static getUrl(entityId: number | string, groupId: number): string
	{
		const template = String(entityId).split('template')[1];
		const id = Number(template) || template || entityId;
		const isReal = Number.isInteger(id);

		const path = (entityId?.startsWith?.('template') ? settings.templatePath : (groupId ? settings.groupTaskPath : settings.userTaskPath))
			.replace('#user_id#', settings.userId)
			.replace('#group_id#', groupId)
			.replace('#task_id#', isReal ? id : 0)
			.replace('#template_id#', isReal ? id : 0)
			.replace('#action#', isReal ? 'view' : 'edit')
		;

		if (isReal)
		{
			return path;
		}

		return new Uri(path).setQueryParam('id', id).toString();
	}

	// Written once, at the gesture: showCompactCard runs again in the top window, where a second
	// read would already report a different modality. Pointer and unknown suppress the initial ring.
	static #captureInputModality(params: Params): void
	{
		if (params.focusVisible === undefined && FocusMonitor.Instance.getLastInputModality() !== 'keyboard')
		{
			const cardParams = params;
			cardParams.focusVisible = false;
		}
	}
}
