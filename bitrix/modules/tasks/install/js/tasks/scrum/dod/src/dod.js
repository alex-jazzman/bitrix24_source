import { Loc, Runtime, Type } from 'main.core';
import {EventEmitter} from 'main.core.events';
import type { BaseEvent } from 'main.core.events';

import {getMessageBoxPopupSize, RequestSender} from './request.sender';
import {List} from './list';
import {ItemType} from './item.type';
import {TypeStorage} from './type.storage';
import {ChecklistAccessibilityAdapter} from './checklist-accessibility-adapter';
import {ChecklistFocusDispatcher} from './checklist-focus-dispatcher';

import 'ui.fonts.opensans';
import 'ui.design-tokens.air';

import '../css/base.css';

type Params = {
	view?: 'settings' | 'list',
	groupId: number,
	taskId?: number,
	skipNotifications?: boolean,
	skipErrorAlert?: boolean,
	initiator?: HTMLElement,
}

type ChecklistEntityType = 'SCRUM_ITEM' | 'SCRUM_ENTITY';

type ChecklistResolveOptions = {
	ignorePendingRemoval?: boolean,
};

type SettingsOpenRequest = {
	directInitiator?: HTMLElement,
	fallbackInitiator?: HTMLElement,
	generation: number,
};

type SettingsLoadResult = {
	settings: ?Object,
	error: mixed,
};

const PENDING_REMOVAL_SELECTOR = '[data-checklist-pending-removal]';

let checklistRenderQueue = Promise.resolve();

export class Dod extends EventEmitter
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.Dod');

		this.view = params.view;

		this.groupId = parseInt(params.groupId, 10);
		this.taskId = parseInt(params.taskId, 10);
		this.skipErrorAlert = params.skipErrorAlert === true;
		this.initiator = params.initiator;

		// eslint-disable-next-line unicorn/no-abusive-eslint-disable
		this.sidePanelManager = BX.SidePanel.Instance;
		/* eslint-enable */

		this.requestSender = new RequestSender({
			initiator: this.initiator,
		});
		this.settings = null;
		this.settingsExtensionPromise = null;
		this.settingsOpenRequest = null;
		this.settingsOpenGeneration = 0;

		this.list = new List({
			requestSender: this.requestSender,
			groupId: this.groupId,
			taskId: this.taskId,
			skipNotifications: params.skipNotifications,
			initiator: this.initiator,
			resolveChecklistInstance: this.resolveChecklistInstance.bind(this),
			scheduleChecklistRender: this.scheduleChecklistRender.bind(this),
		});

		this.list.subscribe('resolve', () => {
			this.emit('resolve');
		});
		this.list.subscribe('reject', () => {
			this.emit('reject');
		});
		this.list.subscribe('showSettings', (baseEvent: BaseEvent) => {
			const data = baseEvent.getData();
			const close: boolean = Type.isPlainObject(data) ? data.close : data;
			const initiator = Type.isPlainObject(data) ? data.initiator : null;
			if (close)
			{
				this.sidePanelManager.close(false, () => this.showSettings(initiator));
			}
			else
			{
				this.showSettings(initiator);
			}
		});
	}

	isNecessary(): Promise
	{
		return this.requestSender.isNecessary({
			groupId: this.groupId,
			taskId: this.taskId,
		})
			.then((response) => {
				return response.data;
			})
			.catch((response) => {
				if (!this.skipErrorAlert)
				{
					this.requestSender.showErrorAlert(response);
				}

				throw response;
			})
		;
	}

	show()
	{
		// eslint-disable-next-line default-case
		switch (this.view)
		{
			case 'settings':
				this.showSettings();
				break;
			case 'list':
				this.showList();
				break;
		}
	}

	showSettings(initiator?: HTMLElement)
	{
		const request = Object.freeze({
			directInitiator: initiator,
			fallbackInitiator: this.getFallbackInitiator(),
			generation: (this.settingsOpenGeneration || 0) + 1,
		});
		this.settingsOpenGeneration = request.generation;
		this.settingsOpenRequest = request;

		if (this.settings)
		{
			this.settingsOpenRequest = null;

			return this.settings.show(request.directInitiator, request.fallbackInitiator);
		}

		this.loadSettings().then((result: SettingsLoadResult) => {
			if (!this.isSettingsOpenRequestCurrent(request))
			{
				return;
			}

			this.settingsOpenRequest = null;
			if (!result.settings || result.settings !== this.settings)
			{
				this.reportSettingsLoadFailure(request, result.error);

				return;
			}

			try
			{
				result.settings.show(request.directInitiator, request.fallbackInitiator);
			}
			catch (error)
			{
				this.reportSettingsLoadFailure(request, error);
			}
		});

		return true;
	}

	showList(initiator?: HTMLElement)
	{
		this.settingsOpenGeneration = (this.settingsOpenGeneration || 0) + 1;
		this.settingsOpenRequest = null;
		this.list.show(initiator, this.getFallbackInitiator());
	}

	loadSettings(): Promise<SettingsLoadResult>
	{
		if (this.settings)
		{
			return Promise.resolve({ settings: this.settings, error: null });
		}

		if (!this.settingsExtensionPromise)
		{
			this.settingsExtensionPromise = Promise.resolve()
				.then(() => Runtime.loadExtension('tasks.scrum.dod.settings'))
				.then(
					exports => this.createSettingsLoadResult(exports?.Settings),
					error => ({ settings: null, error }),
				)
			;
		}

		return this.settingsExtensionPromise;
	}

	createSettingsLoadResult(SettingsClass): SettingsLoadResult
	{
		if (typeof SettingsClass !== 'function')
		{
			return { settings: null, error: new TypeError('Invalid tasks.scrum.dod.settings export') };
		}

		try
		{
			const settings = new SettingsClass({
				requestSender: this.requestSender,
				groupId: this.groupId,
				taskId: this.taskId,
				initiator: this.initiator,
				resolveChecklistInstance: this.resolveChecklistInstance.bind(this),
				scheduleChecklistRender: this.scheduleChecklistRender.bind(this),
			});
			if (typeof settings?.show !== 'function')
			{
				settings?.destroy?.();

				return { settings: null, error: new TypeError('Invalid Settings instance') };
			}

			this.settings = settings;

			return { settings, error: null };
		}
		catch (error)
		{
			return { settings: null, error };
		}
	}

	isSettingsOpenRequestCurrent(request: SettingsOpenRequest): boolean
	{
		return this.settingsOpenRequest === request
			&& this.settingsOpenGeneration === request.generation
		;
	}

	reportSettingsLoadFailure(request: SettingsOpenRequest, error: mixed): void
	{
		this.restoreSettingsLoadFocus(request);
		if (!this.skipErrorAlert)
		{
			this.requestSender.showErrorAlert(
				this.normalizeSettingsLoadError(error),
				undefined,
				{
					initiator: request.directInitiator,
					fallbackInitiator: request.fallbackInitiator,
					targetContainer: document.body,
				},
			);
		}
	}

	restoreSettingsLoadFocus(request: SettingsOpenRequest): void
	{
		const activeElement = document.activeElement;
		if (
			this.requestSender.isFocusTarget(activeElement)
			&& activeElement !== document.body
			&& activeElement !== document.documentElement
		)
		{
			return;
		}

		const target = this.requestSender.getFirstFocusTarget([
			request.directInitiator,
			request.fallbackInitiator,
			this.initiator,
		]);
		target?.focus({ preventScroll: true });
	}

	normalizeSettingsLoadError(error: mixed): Object
	{
		if (Type.isPlainObject(error) && Type.isArray(error.errors))
		{
			return error;
		}

		return {
			errors: [{ message: Loc.getMessage('TSD_ERROR_POPUP_TITLE') || '' }],
		};
	}

	getFallbackInitiator(): ?HTMLElement
	{
		const activeElement = document.activeElement;

		return Type.isElementNode(activeElement) && activeElement.isConnected ? activeElement : null;
	}

	scheduleChecklistRender(render: Function): Promise
	{
		const result = checklistRenderQueue.then(render, render);
		checklistRenderQueue = result.then(() => {}, () => {});

		return result;
	}

	resolveChecklistInstance(
		root: HTMLElement,
		expectedEntityType: ChecklistEntityType,
		options: ChecklistResolveOptions = {},
	): ?Object
	{
		const checklistClass = root?.ownerDocument?.defaultView?.BX?.Tasks?.CheckList;
		if (
			!Type.isElementNode(root)
			|| !checklistClass
			|| !Type.isFunction(checklistClass.getInstanceByNode)
		)
		{
			return null;
		}

		const renderTargets = [...root.querySelectorAll('[id^="checklistArea_"]')];
		if (renderTargets.length !== 1)
		{
			return null;
		}

		const renderTo = renderTargets[0];
		const instance = checklistClass.getInstanceByNode(renderTo);
		if (
			!instance
			|| !Type.isFunction(instance.getInstanceId)
			|| !Type.isFunction(instance.getRenderTo)
			|| !Type.isFunction(instance.getTreeStructure)
			|| !Type.isFunction(instance.destroy)
		)
		{
			return null;
		}

		const instanceId = instance.getInstanceId();
		const ownedRenderTo = instance.getRenderTo();
		const suffix = String(instance.suffixDomId || '');
		const safeSuffix = suffix.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/^-+|-+$/g, '');
		const instanceIdPrefix = `tasks-checklist-${safeSuffix || 'instance'}-`;
		const tree = instance.getTreeStructure();
		if (
			!Type.isStringFilled(instanceId)
			|| !Type.isStringFilled(suffix)
			|| !instanceId.startsWith(instanceIdPrefix)
			|| !/^\d+$/.test(instanceId.slice(instanceIdPrefix.length))
			|| ownedRenderTo !== renderTo
			|| ownedRenderTo === root
			|| !root.contains(ownedRenderTo)
			|| checklistClass.getInstanceByNode(ownedRenderTo) !== instance
			|| renderTo.id !== `checklistArea_${suffix}`
			|| instance.optionManager?.entityType !== expectedEntityType
			|| !tree
			|| !Type.isFunction(tree.findChild)
		)
		{
			return null;
		}

		const containers = renderTo.querySelectorAll('.tasks-checklist-wrapper, .tasks-checklist-item');
		const nodesById = Type.isFunction(tree.getNodesById) ? tree.getNodesById() : null;
		const ignorePendingRemoval = options.ignorePendingRemoval === true;
		for (const container of containers)
		{
			if (!Type.isStringFilled(container.id))
			{
				return null;
			}

			const node = nodesById ? nodesById.get(container.id) || null : tree.findChild(container.id);
			if (
				!node
				|| !Type.isFunction(node.getContainer)
				|| node.getContainer() !== container
			)
			{
				if (ignorePendingRemoval && container.closest(PENDING_REMOVAL_SELECTOR))
				{
					continue;
				}

				return null;
			}
		}

		return instance;
	}
}

export {
	ChecklistAccessibilityAdapter,
	ChecklistFocusDispatcher,
	getMessageBoxPopupSize,
	ItemType,
	RequestSender,
	TypeStorage,
};
export type { ItemTypeParams } from './item.type';
