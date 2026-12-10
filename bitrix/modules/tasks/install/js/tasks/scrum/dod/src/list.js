import {Loc, Tag, Text, Type, Event, Dom, Runtime} from 'main.core';
import {EventEmitter} from 'main.core.events';
import {Loader} from 'main.loader';

import {MessageBox, MessageBoxButtons} from 'ui.dialogs.messagebox';
import {Button, CancelButton} from 'ui.buttons';
import {Layout} from 'ui.sidepanel.layout';
import { InteractivityChecker, LiveAnnouncer, RESTORE_FOCUS_EVENT } from 'ui.a11y';

import {getMessageBoxPopupSize, RequestSender} from './request.sender';
import {TypeStorage} from './type.storage';
import {ItemType} from './item.type';
import type { ItemTypeParams } from './item.type';
import {ChecklistAccessibilityAdapter} from './checklist-accessibility-adapter';
import {ChecklistFocusDispatcher} from './checklist-focus-dispatcher';

import 'ui.layout-form';

let listInstanceSequence = 0;

type Params = {
	requestSender: RequestSender,
	groupId: number,
	taskId?: number,
	skipNotifications?: boolean,
	initiator?: HTMLElement,
	resolveChecklistInstance?: Function,
	scheduleChecklistRender?: Function,
}

type SettingsResponse = {
	data: {
		types: Array<ItemTypeParams>,
		activeTypeId: number
	}
}

export class List extends EventEmitter
{
	constructor(params: Params)
	{
		super(params);

		this.setEventNamespace('BX.Tasks.Scrum.Dod.List');

		this.sidePanelManager = BX.SidePanel.Instance;

		this.requestSender = params.requestSender;

		this.groupId = parseInt(params.groupId, 10);
		this.taskId = parseInt(params.taskId, 10);
		this.initiator = params.initiator;
		this.resolveChecklistInstance = params.resolveChecklistInstance;
		this.scheduleChecklistRender = params.scheduleChecklistRender;

		this.skipNotifications = Type.isBoolean(params.skipNotifications) ? params.skipNotifications : false;

		this.typeStorage = new TypeStorage();

		this.empty = true;

		this.node = null;
		this.slider = null;
		this.directInitiator = null;
		this.externalInitiator = null;
		this.fallbackInitiator = null;
		this.liveAnnouncer = null;
		this.checklistAccessibilityAdapter = null;
		this.checklistFocusDispatcher = null;
		this.checklistInstance = null;
		this.checklistRoot = null;
		this.checklistContext = null;
		this.checklistGeneration = 0;
		this.checklistLoader = null;
		this.checklistLoadingHost = null;
		this.checklistReadiness = null;
		this.checklistSaveGeneration = 0;
		this.checklistSaveRequest = null;
		this.openingGeneration = 0;
		listInstanceSequence++;
		this.typeSelectId = `tasks-scrum-dod-type-select-${listInstanceSequence}`;
		this.typeSelectLabelId = `${this.typeSelectId}-label`;
		this.typeSelectValueId = `${this.typeSelectId}-value`;
		this.typeOptionsId = `${this.typeSelectId}-options`;
		this.typeDisclosureOutsideClose = null;
		this.sliderClosedExplicitly = false;
		this.outcome = null;
	}

	show(directInitiator?: HTMLElement, fallbackInitiator?: HTMLElement)
	{
		this.startOpeningCycle(directInitiator, fallbackInitiator);

		const opened = this.sidePanelManager.open(
			'tasks-scrum-dod-list-side-panel',
			{
				cacheable: false,
				width: 800,
				title: Loc.getMessage('TASKS_SCRUM_DOD_TITLE'),
				focusTrap: {
					initialFocus: [() => this.getInitialFocusTarget(), 'container'],
					restoreFocus: () => {
						return this.getRestoreFocusTarget(
							this.slider ? this.slider.getContainer() : null,
							[this.directInitiator, this.externalInitiator, this.fallbackInitiator],
						);
					},
				},
				contentCallback: (slider) => {
					this.slider = slider;

					return Layout.createContent({
						extensions: ['tasks.scrum.dod', 'tasks'],
						title: Loc.getMessage('TASKS_SCRUM_DOD_TITLE'),
						content: this.renderContent.bind(this),
						design: {
							section: false
						},
						toolbar: ({Button}) => {
							const settingsButton = new Button({
								color: Button.Color.LIGHT_BORDER,
								text: Loc.getMessage('TASKS_SCRUM_DOD_TOOLBAR_SETTINGS'),
								onclick: (button) => {
									this.emit('showSettings', {
										close: false,
										initiator: button.getContainer(),
									});
								},
							});

							return [
								settingsButton,
							];
						},
						buttons: ({SaveButton}) => {
							return [
								new SaveButton({
									text: this.getListButtonText(),
									onclick: (button) => this.onSaveList(button.getContainer()),
								}),
								new CancelButton({
									onclick: () => {
										this.settleOutcome('reject');
										this.closeSidePanel();
									},
								}),
							];
						}
					});
				},
				events: {
					onLoad: this.onLoadList.bind(this),
					onClosing: this.onCloseList.bind(this),
					onDestroy: this.destroyOpeningCycle.bind(this),
				}
			}
		);

		if (opened === false)
		{
			this.destroyOpeningCycle();
			this.settleOutcome('reject');
		}
	}

	startOpeningCycle(directInitiator?: HTMLElement, fallbackInitiator?: HTMLElement): void
	{
		this.invalidateChecklistLoading();
		this.invalidateChecklistSave();
		this.releaseOwnedChecklist();
		this.destroyChecklistAccessibilityAdapter();
		this.unbindTypeDisclosureOutsideClose();
		this.openingGeneration++;
		this.liveAnnouncer?.destroy();
		this.liveAnnouncer = new LiveAnnouncer();
		this.directInitiator = directInitiator;
		this.externalInitiator = this.isFocusTarget(this.initiator) ? this.initiator : null;
		this.fallbackInitiator = fallbackInitiator;
		this.slider = null;
		this.node = null;
		this.empty = true;
		this.sliderClosedExplicitly = false;
	}

	destroyOpeningCycle(): void
	{
		this.invalidateChecklistLoading();
		this.invalidateChecklistSave();
		this.releaseOwnedChecklist();
		this.destroyChecklistAccessibilityAdapter();
		this.unbindTypeDisclosureOutsideClose();
		this.openingGeneration++;
		this.liveAnnouncer?.destroy();
		this.liveAnnouncer = null;
		this.directInitiator = null;
		this.externalInitiator = null;
		this.fallbackInitiator = null;
		this.slider = null;
		this.node = null;
	}

	onCloseList(): void
	{
		this.invalidateChecklistLoading();
		this.invalidateChecklistSave();
		this.releaseOwnedChecklist();
		const wasClosedExplicitly = this.sliderClosedExplicitly;
		this.sliderClosedExplicitly = false;

		if (!wasClosedExplicitly)
		{
			this.settleOutcome('reject');
		}
	}

	onLoadList()
	{
		if (this.isEmpty())
		{
			return;
		}

		this.renderList();
	}

	onSaveList(initiator?: HTMLElement)
	{
		if (this.isEmpty())
		{
			return;
		}

		this.save(initiator)
			.then((decision: string) => {
				if (decision === 'resolve' || decision === 'reject')
				{
					this.settleOutcome(decision);
					this.closeSidePanel();
				}
			})
		;
	}

	closeSidePanel(): void
	{
		this.sliderClosedExplicitly = true;
		this.sidePanelManager.close(false);
	}

	settleOutcome(outcome: 'resolve' | 'reject'): boolean
	{
		if (this.outcome)
		{
			return false;
		}

		this.outcome = outcome;
		this.emit(outcome);

		return true;
	}

	getListButtonText(): string
	{
		if (this.isSkipNotifications())
		{
			return Loc.getMessage('TASKS_SCRUM_DOD_CONFIRM_SAVE_BUTTON_TEXT')
		}
		else
		{
			return Loc.getMessage('TASKS_SCRUM_DOD_CONFIRM_COMPLETE_BUTTON_TEXT')
		}
	}

	renderContent(): Promise
	{
		const openingGeneration = this.openingGeneration;

		return this.requestSender.getSettings({
			groupId: this.groupId,
			taskId: this.taskId,
			saveRequest: this.isSkipNotifications() ? 'Y' : 'N'
		})
			.then((response: SettingsResponse) => {
				if (openingGeneration !== this.openingGeneration)
				{
					return document.createElement('div');
				}

				const types = Type.isArray(response.data.types) ? response.data.types : [];
				const activeTypeId = (
					Type.isInteger(response.data.activeTypeId)
						? parseInt(response.data.activeTypeId, 10)
						: 0
				);

				this.empty = (types.length === 0);

				const itemTypes = new Map();

				types.forEach((typeData: ItemTypeParams) => {
					const itemType = new ItemType(typeData);
					itemTypes.set(itemType.getId(), itemType);
				});

				this.typeStorage.setTypes(itemTypes);

				this.typeStorage.setActiveType(itemTypes.get(activeTypeId));

				if (this.isEmpty())
				{
					if (!this.isSkipNotifications())
					{
						this.settleOutcome('resolve');
					}

					return this.renderEmpty();
				}

				return this.render();
			})
			.catch((response) => {
				if (openingGeneration !== this.openingGeneration)
				{
					return document.createElement('div');
				}

				this.requestSender.showErrorAlert(response, undefined, this.getAlertOptions());
			})
		;
	}

	renderList(initiator?: HTMLElement)
	{
		this.invalidateChecklistSave();
		const listNode = this.node.querySelector('.tasks-scrum-dod-checklist');
		const typeId = this.getActiveType()?.getId();
		if (!Type.isInteger(typeId) && !Type.isStringFilled(typeId))
		{
			return;
		}
		const checklistContext = this.createChecklistContext(typeId);
		const generation = this.startChecklistLoading(listNode);

		this.requestSender.getList({
			groupId: this.groupId,
			taskId: this.taskId,
			typeId,
		})
			.then((response) => {
				if (!this.isChecklistGenerationCurrent(generation, listNode))
				{
					return null;
				}

				return this.runChecklistRender(async () => {
					if (!this.isChecklistGenerationCurrent(generation, listNode))
					{
						return;
					}

					const isReady = await this.waitForChecklistReadiness(listNode);
					if (!isReady)
					{
						this.finishFailedChecklistMount(generation, listNode, 'readiness', initiator);

						return;
					}
					if (!this.isChecklistGenerationCurrent(generation, listNode))
					{
						return;
					}

					const root = this.createChecklistStagingRoot(listNode);
					try
					{
						await this.executeChecklistHtml(root, response.data.html);
						if (!this.isChecklistGenerationCurrent(generation, listNode))
						{
							this.releaseChecklistCandidate(root, this.getChecklistCandidate(root));
							Dom.remove(root);

							return;
						}
						const instance = await this.resolveRenderedChecklist(root, 'SCRUM_ITEM');
						if (!this.isChecklistGenerationCurrent(generation, listNode))
						{
							this.releaseChecklistCandidate(root, this.getChecklistCandidate(root));
							Dom.remove(root);

							return;
						}

						if (
							!instance
							|| !this.replaceOwnedChecklist(root, instance, listNode, checklistContext)
						)
						{
							this.releaseChecklistCandidate(root, this.getChecklistCandidate(root));
							Dom.remove(root);
							this.finishFailedChecklistMount(
								generation,
								listNode,
								instance ? 'ownership' : 'instance',
								initiator,
							);

							return;
						}

						this.finishChecklistLoading(generation, listNode);
						this.liveAnnouncer?.announce(
							Loc.getMessage('TASKS_SCRUM_DOD_CHECKLIST_LOADED_ANNOUNCEMENT') || '',
							'polite',
						);
					}
					catch (error)
					{
						this.releaseChecklistCandidate(root, this.getChecklistCandidate(root));
						Dom.remove(root);
						throw error;
					}
				});
			})
			.catch((response) => {
				if (!this.isChecklistGenerationCurrent(generation, listNode))
				{
					return;
				}

				this.finishChecklistLoading(generation, listNode);
				this.requestSender.showErrorAlert(response, undefined, this.getAlertOptions(initiator));
			})
		;
	}

	finishFailedChecklistMount(
		generation: number,
		host: HTMLElement,
		reason: string,
		initiator?: HTMLElement,
	): void
	{
		const isCurrent = this.isChecklistGenerationCurrent(generation, host);
		this.finishChecklistLoading(generation, host);
		if (isCurrent)
		{
			this.reportChecklistMountFailure(reason, initiator);
		}
	}

	reportChecklistMountFailure(reason: string, initiator?: HTMLElement): void
	{
		console.error(`tasks.scrum.dod: list checklist is not mounted (${reason})`);
		const message = Loc.getMessage('TASKS_SCRUM_DOD_CHECKLIST_LOAD_FAILED') || '';
		this.liveAnnouncer?.announce(message, 'assertive');
		this.requestSender.showErrorAlert(
			{ errors: [{ message }] },
			undefined,
			this.getAlertOptions(initiator),
		);
	}

	destroyChecklistAccessibilityAdapter(): void
	{
		this.checklistAccessibilityAdapter?.destroy();
		this.checklistAccessibilityAdapter = null;
	}

	runChecklistRender(render: Function): Promise
	{
		return Type.isFunction(this.scheduleChecklistRender)
			? this.scheduleChecklistRender(render)
			: Promise.resolve().then(render)
		;
	}

	createChecklistStagingRoot(host: HTMLElement): HTMLElement
	{
		const root = host.ownerDocument.createElement('div');
		root.hidden = true;
		root.setAttribute('inert', '');
		root.setAttribute('aria-hidden', 'true');
		root.dataset.checklistGeneration = String(this.checklistGeneration);
		host.ownerDocument.body.insertBefore(root, host.ownerDocument.body.firstChild);

		return root;
	}

	executeChecklistHtml(root: HTMLElement, html: string): Promise
	{
		const ownerRuntime = root?.ownerDocument?.defaultView?.BX?.Runtime;
		const runtime = Type.isFunction(ownerRuntime?.html) ? ownerRuntime : Runtime;

		return runtime.html(root, html);
	}

	resolveRenderedChecklist(root: HTMLElement, entityType: string): Promise
	{
		if (!Type.isFunction(this.resolveChecklistInstance))
		{
			return Promise.resolve(null);
		}

		return this.waitForChecklistReadiness(root).then((isReady) => (
			isReady ? this.resolveChecklistInstance(root, entityType) : null
		));
	}

	waitForChecklistReadiness(node: HTMLElement): Promise
	{
		const ownerWindow = node?.ownerDocument?.defaultView;
		const ready = ownerWindow?.BX?.ready;
		if (!Type.isFunction(ready))
		{
			return Promise.resolve(false);
		}

		this.cancelChecklistReadiness();

		return new Promise((resolve, reject) => {
			const readiness = {
				node,
				settled: false,
				cancel: () => {
					if (readiness.settled)
					{
						return;
					}

					readiness.settled = true;
					if (this.checklistReadiness === readiness)
					{
						this.checklistReadiness = null;
					}
					resolve(false);
				},
			};
			this.checklistReadiness = readiness;

			const settle = (callback: Function) => {
				if (readiness.settled)
				{
					return;
				}

				readiness.settled = true;
				if (this.checklistReadiness === readiness)
				{
					this.checklistReadiness = null;
				}

				try
				{
					callback();
				}
				catch (error)
				{
					reject(error);
				}
			};

			try
			{
				ready.call(ownerWindow.BX, () => {
					if (readiness.settled)
					{
						return;
					}
					settle(() => resolve(true));
				});
			}
			catch (error)
			{
				settle(() => reject(error));
			}
		});
	}

	cancelChecklistReadiness(): void
	{
		this.checklistReadiness?.cancel();
		this.checklistReadiness = null;
	}

	getChecklistCandidate(root: HTMLElement): ?Object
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

		const renderTargets = root.querySelectorAll('[id^="checklistArea_"]');
		return renderTargets.length === 1
			? checklistClass.getInstanceByNode(renderTargets[0])
			: null
		;
	}

	startChecklistLoading(host: HTMLElement): number
	{
		this.cancelChecklistReadiness();
		this.clearChecklistLoader();
		const generation = ++this.checklistGeneration;
		this.checklistLoadingHost = host;
		this.checklistLoader = this.showLoader(host);
		host.setAttribute('aria-busy', 'true');

		return generation;
	}

	finishChecklistLoading(generation: number, host: HTMLElement): void
	{
		if (!this.isChecklistGenerationCurrent(generation, host))
		{
			return;
		}

		this.clearChecklistLoader();
	}

	invalidateChecklistLoading(): void
	{
		this.checklistGeneration++;
		this.cancelChecklistReadiness();
		this.clearChecklistLoader();
	}

	clearChecklistLoader(): void
	{
		this.checklistLoader?.hide();
		this.checklistLoadingHost?.removeAttribute('aria-busy');
		this.checklistLoader = null;
		this.checklistLoadingHost = null;
	}

	isChecklistGenerationCurrent(generation: number, host: HTMLElement): boolean
	{
		return generation === this.checklistGeneration
			&& this.checklistLoadingHost === host
			&& Type.isElementNode(this.node)
			&& this.node.contains(host)
		;
	}

	replaceOwnedChecklist(
		root: HTMLElement,
		instance: Object,
		host: HTMLElement,
		checklistContext: Object,
	): boolean
	{
		if (
			!this.isChecklistCandidateOwned(root, instance)
			|| !this.isChecklistContextCurrent(checklistContext)
			|| !Type.isElementNode(this.node)
			|| !this.node.contains(host)
		)
		{
			return false;
		}

		const adapter = new ChecklistAccessibilityAdapter();
		if (!adapter.mount(root, instance, this.getChecklistFocusDispatcher()))
		{
			adapter.destroy();

			return false;
		}

		const previousRoot = this.checklistRoot;
		const previousInstance = this.checklistInstance;
		if (
			(previousRoot || previousInstance)
			&& (
				!Type.isElementNode(previousRoot)
				|| !previousInstance
				|| !this.isExactChecklistOwnership(previousRoot, previousInstance)
			)
		)
		{
			adapter.destroy();

			return false;
		}

		const focusContext = this.captureChecklistFocusContext(previousRoot, previousInstance);
		this.releaseOwnedChecklist();
		this.destroyChecklistAccessibilityAdapter();

		Dom.append(root, host);
		root.hidden = false;
		root.removeAttribute('inert');
		root.removeAttribute('aria-hidden');
		this.checklistRoot = root;
		this.checklistInstance = instance;
		this.checklistContext = checklistContext;
		this.checklistAccessibilityAdapter = adapter;
		if (Type.isElementNode(previousRoot) && previousRoot !== root)
		{
			Dom.remove(previousRoot);
		}

		this.restoreChecklistFocus(focusContext, root, instance);

		return true;
	}

	isChecklistCandidateOwned(root: HTMLElement, instance: Object): boolean
	{
		return Type.isFunction(this.resolveChecklistInstance)
			&& this.resolveChecklistInstance(root, 'SCRUM_ITEM') === instance
		;
	}

	isChecklistOwnershipForSave(root: HTMLElement, instance: Object): boolean
	{
		return Type.isFunction(this.resolveChecklistInstance)
			&& this.resolveChecklistInstance(
				root,
				'SCRUM_ITEM',
				{ ignorePendingRemoval: true },
			) === instance
		;
	}

	isChecklistInstanceAttached(root: HTMLElement, instance: ?Object): boolean
	{
		const checklistClass = root?.ownerDocument?.defaultView?.BX?.Tasks?.CheckList;
		if (
			!Type.isElementNode(root)
			|| !instance
			|| !Type.isFunction(instance.getRenderTo)
			|| !checklistClass
			|| !Type.isFunction(checklistClass.getInstanceByNode)
		)
		{
			return false;
		}

		const renderTo = instance.getRenderTo();

		return Type.isElementNode(renderTo)
			&& root.contains(renderTo)
			&& checklistClass.getInstanceByNode(renderTo) === instance
		;
	}

	releaseChecklistCandidate(root: HTMLElement, instance: ?Object): boolean
	{
		if (!this.isChecklistInstanceAttached(root, instance))
		{
			return false;
		}

		this.finishChecklistEditing(instance);
		if (Type.isFunction(instance.destroy))
		{
			instance.destroy();
		}

		return true;
	}

	releaseOwnedChecklist(options: { finishEditing?: boolean } = {}): boolean
	{
		const root = this.checklistRoot;
		const instance = this.checklistInstance;
		const adapter = this.checklistAccessibilityAdapter;
		this.checklistRoot = null;
		this.checklistInstance = null;
		this.checklistContext = null;
		if (adapter?.root === root && adapter.instance === instance)
		{
			adapter.destroy();
			this.checklistAccessibilityAdapter = null;
		}

		if (!this.isChecklistInstanceAttached(root, instance))
		{
			return false;
		}

		if (options.finishEditing !== false)
		{
			this.finishChecklistEditing(instance);
		}
		if (Type.isFunction(instance.destroy))
		{
			instance.destroy();
		}

		return true;
	}

	isExactChecklistOwnership(root: HTMLElement, instance: Object): boolean
	{
		return this.isChecklistCandidateOwned(root, instance);
	}

	createChecklistContext(typeId: number | string): ?Object
	{
		if (!Type.isInteger(typeId) && !Type.isStringFilled(typeId))
		{
			return null;
		}

		return Object.freeze({
			openingGeneration: this.openingGeneration,
			taskId: this.taskId,
			typeId,
		});
	}

	isChecklistContextEqual(first: ?Object, second: ?Object): boolean
	{
		return Boolean(first && second)
			&& first.openingGeneration === second.openingGeneration
			&& first.taskId === second.taskId
			&& String(first.typeId) === String(second.typeId)
		;
	}

	isChecklistContextCurrent(context: ?Object): boolean
	{
		const activeTypeId = this.getActiveType()?.getId();

		return this.isChecklistContextEqual(context, this.createChecklistContext(activeTypeId));
	}

	finishChecklistEditing(instance: ?Object): void
	{
		const tree = Type.isFunction(instance?.getTreeStructure) ? instance.getTreeStructure() : null;
		if (Type.isFunction(tree?.disableAllUpdateModes))
		{
			tree.disableAllUpdateModes();
		}
	}

	getChecklistFocusDispatcher(): ChecklistFocusDispatcher
	{
		if (!this.checklistFocusDispatcher)
		{
			this.checklistFocusDispatcher = new ChecklistFocusDispatcher({
				getActiveElement: () => this.getActiveElement(),
				isFocusTarget: (element) => this.isFocusTarget(element),
				getFallbackTarget: () => this.node?.querySelector('.tasks-scrum-dod-types') || null,
			});
		}

		return this.checklistFocusDispatcher;
	}

	captureChecklistFocusContext(root: ?HTMLElement, instance: ?Object): ?Object
	{
		return this.getChecklistFocusDispatcher().captureFocusContext(root, instance);
	}

	getChecklistFocusDescriptor(element: HTMLElement, root: HTMLElement): ?Object
	{
		return this.getChecklistFocusDispatcher().getFocusDescriptor(element, root);
	}

	restoreChecklistFocus(context: ?Object, root: HTMLElement, instance: Object): void
	{
		this.getChecklistFocusDispatcher().restoreFocus(context, root, instance);
	}

	renderEmpty(): HTMLElement
	{
		const node = Tag.render`
				<div class="ui-form ui-form-line tasks-scrum-dod-form" data-testid="tasks-scrum-dod-list-empty">
					<div class="ui-form-row">
						<div class="ui-form-label">
							<div class="ui-ctl-label-text">
								${Loc.getMessage('TASKS_SCRUM_DOD_LABEL_EMPTY')}
							</div>
						</div>
					</div>
				</div>
			`;

		this.node = node;

		const settingsAction = node.querySelector('span');
		if (!settingsAction)
		{
			return node;
		}

		settingsAction.tabIndex = 0;
		settingsAction.setAttribute('role', 'button');
		settingsAction.setAttribute('data-testid', 'tasks-scrum-dod-list-settings');

		Event.bind(settingsAction, 'click', (event) => {
			this.emit('showSettings', {
				close: true,
				initiator: event.currentTarget,
			});
		});
		Event.bind(settingsAction, 'keydown', (event: KeyboardEvent) => {
			if (event.key === 'Enter' || event.key === ' ')
			{
				event.preventDefault();
				this.emit('showSettings', {
					close: true,
					initiator: event.currentTarget,
				});
			}
		});

		return node;
	}

	render(): HTMLElement
	{
		const activeType = this.getActiveType();

		const renderOption = (typeData: ItemTypeParams) => {
			const active = activeType.getId() === typeData.id;

			return `
				<li class="tasks-scrum-dod-type-option-item">
					<button
						type="button"
						class="tasks-scrum-dod-type-option${active ? ' --active' : ''}"
						data-type-id="${parseInt(typeData.id, 10)}"
						data-testid="tasks-scrum-dod-type-option-${parseInt(typeData.id, 10)}"
						${active ? 'aria-current="true"' : ''}
					>
						${Text.encode(typeData.name)}
					</button>
				</li>
			`;
		};

		this.node = Tag.render`
			<div class="ui-form ui-form-line tasks-scrum-dod-form" data-testid="tasks-scrum-dod-list">
				<div class="ui-form-row tasks-scrum-dod-type-row">
					<div class="ui-form-label">
						<label
							class="ui-ctl-label-text"
							id="${this.typeSelectLabelId}"
							for="${this.typeSelectId}"
						>
							${Loc.getMessage('TASKS_SCRUM_DOD_LABEL_TYPES')}
						</label>
					</div>
					<div class="ui-form-content">
						<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown tasks-scrum-dod-type-disclosure">
							<div class="ui-ctl-after ui-ctl-icon-angle"></div>
							<button
								type="button"
								class="ui-ctl-element tasks-scrum-dod-types"
								id="${this.typeSelectId}"
								data-testid="tasks-scrum-dod-type-select"
								aria-expanded="false"
								aria-controls="${this.typeOptionsId}"
								aria-labelledby="${this.typeSelectLabelId} ${this.typeSelectValueId}"
							>
								<span
									class="tasks-scrum-dod-type-value"
									id="${this.typeSelectValueId}"
								>
									${Text.encode(activeType.getName())}
								</span>
							</button>
							<ul
								class="tasks-scrum-dod-type-options"
								id="${this.typeOptionsId}"
								hidden
							>
								${
									[...this.typeStorage.getTypes().values()]
										.map((typeData: ItemTypeParams) => renderOption(typeData)).join('')
								}
							</ul>
						</div>
					</div>
				</div>
				<div class="ui-form-row">
					<div
						class="ui-form-content tasks-scrum-dod-checklist"
						data-testid="tasks-scrum-dod-list-checklist"
					></div>
				</div>
			</div>
		`;

		const typeSelector = this.node.querySelector('.tasks-scrum-dod-types');
		const typeOptions = this.node.querySelector('.tasks-scrum-dod-type-options');
		const typeDisclosure = this.node.querySelector('.tasks-scrum-dod-type-disclosure');

		Event.bind(typeSelector, 'click', () => {
			this.setTypeDisclosureExpanded(typeSelector.getAttribute('aria-expanded') !== 'true');
		});
		Event.bind(typeOptions, 'click', (event) => {
			if (!Type.isElementNode(event.target))
			{
				return;
			}

			const option = event.target.closest('.tasks-scrum-dod-type-option');
			if (!Type.isElementNode(option) || option.disabled || this.checklistSaveRequest)
			{
				return;
			}

			const type = this.typeStorage.getType(parseInt(option.dataset.typeId, 10));
			this.setTypeDisclosureExpanded(false, true);
			if (!(type instanceof ItemType) || type === this.getActiveType())
			{
				return;
			}

			this.typeStorage.setActiveType(type);
			this.syncTypeDisclosureSelection(type);
			this.renderList(typeSelector);
		});
		Event.bind(typeDisclosure, 'keydown', (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || typeSelector.getAttribute('aria-expanded') !== 'true')
			{
				return;
			}

			event.preventDefault();
			event.stopPropagation();
			this.setTypeDisclosureExpanded(false, true);
		});
		Event.bind(typeDisclosure, 'focusout', (event: FocusEvent) => {
			if (
				typeSelector.getAttribute('aria-expanded') !== 'true'
				|| !Type.isElementNode(event.relatedTarget)
				|| typeDisclosure.contains(event.relatedTarget)
			)
			{
				return;
			}

			this.setTypeDisclosureExpanded(false);
		});

		return this.node;
	}

	setTypeDisclosureExpanded(expanded: boolean, restoreFocus: boolean = false): void
	{
		const typeSelector = this.node?.querySelector('.tasks-scrum-dod-types');
		const typeOptions = this.node?.querySelector('.tasks-scrum-dod-type-options');
		if (!Type.isElementNode(typeSelector) || !Type.isElementNode(typeOptions))
		{
			return;
		}

		typeSelector.setAttribute('aria-expanded', expanded ? 'true' : 'false');
		typeOptions.hidden = !expanded;
		if (expanded)
		{
			this.bindTypeDisclosureOutsideClose();
		}
		else
		{
			this.unbindTypeDisclosureOutsideClose();
		}

		if (!expanded && restoreFocus && !typeSelector.disabled)
		{
			typeSelector.focus();
		}
	}

	bindTypeDisclosureOutsideClose(): void
	{
		const ownerDocument = this.node?.ownerDocument;
		if (!ownerDocument || this.typeDisclosureOutsideClose?.ownerDocument === ownerDocument)
		{
			return;
		}

		this.unbindTypeDisclosureOutsideClose();

		const handler = (event) => this.closeTypeDisclosureOnOutsideTarget(event.target);
		this.typeDisclosureOutsideClose = { ownerDocument, handler };
		Event.bind(ownerDocument, 'pointerdown', handler);
		Event.bind(ownerDocument, 'click', handler);
	}

	unbindTypeDisclosureOutsideClose(): void
	{
		const outsideClose = this.typeDisclosureOutsideClose;
		if (!outsideClose)
		{
			return;
		}

		this.typeDisclosureOutsideClose = null;
		Event.unbind(outsideClose.ownerDocument, 'pointerdown', outsideClose.handler);
		Event.unbind(outsideClose.ownerDocument, 'click', outsideClose.handler);
	}

	closeTypeDisclosureOnOutsideTarget(target: ?EventTarget): void
	{
		const typeDisclosure = this.node?.querySelector('.tasks-scrum-dod-type-disclosure');
		if (!Type.isElementNode(typeDisclosure))
		{
			this.unbindTypeDisclosureOutsideClose();

			return;
		}

		if (Type.isElementNode(target) && typeDisclosure.contains(target))
		{
			return;
		}

		const holdsFocus = typeDisclosure.contains(this.getActiveElement());
		this.setTypeDisclosureExpanded(false);
		if (holdsFocus)
		{
			setTimeout(() => this.restoreTypeDisclosureFocusIfLost(), 0);
		}
	}

	restoreTypeDisclosureFocusIfLost(): void
	{
		const typeSelector = this.node?.querySelector('.tasks-scrum-dod-types');
		if (this.isFocusTarget(this.getActiveElement()) || !this.isFocusTarget(typeSelector))
		{
			return;
		}

		typeSelector.focus();
	}

	syncTypeDisclosureSelection(activeType: ItemType): void
	{
		const typeSelector = this.node?.querySelector('.tasks-scrum-dod-types');
		if (!Type.isElementNode(typeSelector))
		{
			return;
		}

		const typeValue = typeSelector.querySelector('.tasks-scrum-dod-type-value');
		if (Type.isElementNode(typeValue))
		{
			typeValue.textContent = activeType.getName();
		}
		this.node.querySelectorAll('.tasks-scrum-dod-type-option').forEach((option) => {
			const active = option.dataset.typeId === String(activeType.getId());
			option.classList.toggle('--active', active);
			if (active)
			{
				option.setAttribute('aria-current', 'true');
			}
			else
			{
				option.removeAttribute('aria-current');
			}
		});
	}

	save(initiator?: HTMLElement): Promise
	{
		const activeType = this.getActiveType();
		if (!(activeType instanceof ItemType) || this.checklistSaveRequest)
		{
			return Promise.resolve('stale');
		}

		const saveState = this.createChecklistSaveState(activeType, initiator);
		if (!saveState)
		{
			return Promise.resolve('stale');
		}

		return Promise.resolve().then(() => this.requestSender.saveList({
			typeId: saveState.context.typeId,
			taskId: this.taskId,
			groupId: this.groupId,
			items: saveState.items
		}))
			.then(() => {
				if (!this.isChecklistSaveStateCurrent(saveState))
				{
					this.finishChecklistSaveRequest(saveState);

					return 'stale';
				}
				this.finishChecklistSaveRequest(saveState);
				this.liveAnnouncer?.announce(
					Loc.getMessage('TASKS_SCRUM_DOD_CHECKLIST_SAVED_ANNOUNCEMENT') || '',
					'polite',
				);

				if (this.isSkipNotifications())
				{
					return this.solve(saveState.allToggled);
				}
				else
				{
					if (this.isListRequired(activeType))
					{
						if (saveState.allToggled)
						{
							return 'resolve';
						}
						else
						{
							this.showInfoPopup(initiator);

							return 'wait';
						}
					}
					else
					{
						if (saveState.allToggled)
						{
							return 'resolve';
						}
						else
						{
							this.showConfirmPopup(initiator);

							return 'wait';
						}
					}
				}
			})
			.catch((response) => {
				if (this.isChecklistSaveStateCurrent(saveState))
				{
					this.finishChecklistSaveRequest(saveState);
					this.requestSender.showErrorAlert(response, undefined, this.getAlertOptions(initiator));
				}
				else
				{
					this.finishChecklistSaveRequest(saveState);
				}

				return 'stale';
			})
		;
	}

	isSkipNotifications(): boolean
	{
		return this.skipNotifications;
	}

	isEmpty(): boolean
	{
		return this.empty;
	}

	getActiveType(): ?ItemType
	{
		return this.typeStorage.getActiveType();
	}

	isListRequired(type: ItemType): boolean
	{
		return type.isDodRequired();
	}

	solve(allToggled: boolean = this.isAllToggled()): string
	{
		if (this.isListRequired(this.getActiveType()))
		{
			if (allToggled)
			{
				return 'resolve';
			}
			else
			{
				return 'reject';
			}
		}
		else
		{
			return 'resolve';
		}
	}

	getListItems(instance: ?Object = this.checklistInstance): ?Array
	{
		const tree = Type.isFunction(instance?.getTreeStructure)
			? instance.getTreeStructure()
			: null
		;
		const items = Type.isFunction(tree?.getRequestData) ? tree.getRequestData() : null;

		return Type.isArray(items) ? items : null;
	}

	isAllToggled(instance: ?Object = this.checklistInstance): boolean
	{
		const treeStructure = Type.isFunction(instance?.getTreeStructure) ? instance.getTreeStructure() : null;
		if (!Type.isFunction(treeStructure?.getDescendants))
		{
			return false;
		}

		let isAllToggled = true;

		treeStructure.getDescendants()
			.forEach((checkList) => {
				if (checkList.countTotalCount() > 0 && !checkList.checkIsComplete())
				{
					isAllToggled = false;
				}
			})
		;

		return isAllToggled;
	}

	createChecklistSaveState(activeType: ItemType, initiator?: HTMLElement): ?Object
	{
		const context = this.createChecklistContext(activeType.getId());
		if (!this.isOwnedChecklistQualifiedForSave(context))
		{
			return null;
		}
		if (this.checklistLoadingHost || this.checklistReadiness)
		{
			this.invalidateChecklistLoading();

			return null;
		}

		this.invalidateChecklistLoading();
		if (!this.isOwnedChecklistReadyForSave(context))
		{
			return null;
		}

		const root = this.checklistRoot;
		const instance = this.checklistInstance;
		this.finishChecklistEditing(instance);
		const requestItems = this.getListItems(instance);
		if (!Type.isArray(requestItems))
		{
			return null;
		}

		const items = this.createImmutableChecklistSnapshot(requestItems);
		const allToggled = this.isAllToggled(instance);
		const saveState = {
			generation: ++this.checklistSaveGeneration,
			openingGeneration: this.openingGeneration,
			context,
			root,
			instance,
			adapter: this.checklistAccessibilityAdapter,
			items,
			allToggled,
			lock: null,
		};
		this.checklistSaveRequest = saveState;
		this.lockChecklistSaveState(saveState, initiator);

		return saveState;
	}

	isOwnedChecklistReadyForSave(context: ?Object): boolean
	{
		return !this.checklistLoadingHost
			&& !this.checklistReadiness
			&& this.isOwnedChecklistQualifiedForSave(context)
		;
	}

	isOwnedChecklistQualifiedForSave(context: ?Object): boolean
	{
		const root = this.checklistRoot;
		const instance = this.checklistInstance;
		const adapter = this.checklistAccessibilityAdapter;

		return Type.isElementNode(this.node)
			&& Type.isElementNode(root)
			&& this.node.contains(root)
			&& Boolean(instance)
			&& adapter?.root === root
			&& adapter.instance === instance
			&& this.isChecklistContextEqual(this.checklistContext, context)
			&& this.isChecklistContextCurrent(context)
			&& this.isChecklistOwnershipForSave(root, instance)
		;
	}

	isChecklistSaveStateCurrent(saveState: Object): boolean
	{
		return this.checklistSaveRequest === saveState
			&& saveState.generation === this.checklistSaveGeneration
			&& saveState.openingGeneration === this.openingGeneration
			&& this.checklistRoot === saveState.root
			&& this.checklistInstance === saveState.instance
			&& this.checklistAccessibilityAdapter === saveState.adapter
			&& this.isOwnedChecklistReadyForSave(saveState.context)
		;
	}

	lockChecklistSaveState(saveState: Object, initiator?: HTMLElement): void
	{
		const typeControl = this.node?.querySelector('.tasks-scrum-dod-types');
		const typeOptions = [...(this.node?.querySelectorAll('.tasks-scrum-dod-type-option') || [])]
			.map((option) => ({ option, disabled: Boolean(option.disabled) }))
		;
		const initiatorKeptFocusable = Type.isElementNode(initiator)
			&& 'disabled' in initiator
			&& this.isFocusedControl(initiator)
		;
		saveState.lock = {
			rootHadInert: saveState.root.hasAttribute('inert'),
			typeControl,
			typeControlDisabled: Boolean(typeControl?.disabled),
			typeOptions,
			initiator,
			initiatorDisabled: Boolean(initiator?.disabled),
			initiatorKeptFocusable,
		};
		this.setTypeDisclosureExpanded(false);
		saveState.root.setAttribute('inert', '');
		if (typeControl)
		{
			typeControl.disabled = true;
		}
		typeOptions.forEach(({ option }) => {
			option.disabled = true;
		});
		if (initiatorKeptFocusable)
		{
			initiator.setAttribute('aria-disabled', 'true');
		}
		else if (Type.isElementNode(initiator) && 'disabled' in initiator)
		{
			initiator.disabled = true;
		}
	}

	unlockChecklistSaveState(saveState: Object): void
	{
		const lock = saveState.lock;
		if (!lock)
		{
			return;
		}

		if (
			this.checklistRoot === saveState.root
			&& this.checklistInstance === saveState.instance
			&& this.isChecklistContextEqual(this.checklistContext, saveState.context)
			&& !lock.rootHadInert
		)
		{
			saveState.root.removeAttribute('inert');
		}
		if (
			Type.isElementNode(lock.typeControl)
			&& lock.typeControl === this.node?.querySelector('.tasks-scrum-dod-types')
		)
		{
			lock.typeControl.disabled = lock.typeControlDisabled;
		}
		lock.typeOptions.forEach(({ option, disabled }) => {
			if (Type.isElementNode(option) && this.node?.contains(option))
			{
				option.disabled = disabled;
			}
		});
		if (Type.isElementNode(lock.initiator) && 'disabled' in lock.initiator)
		{
			if (lock.initiatorKeptFocusable)
			{
				lock.initiator.removeAttribute('aria-disabled');
			}
			lock.initiator.disabled = lock.initiatorDisabled;
		}
		saveState.lock = null;
	}

	finishChecklistSaveRequest(saveState: Object): boolean
	{
		if (this.checklistSaveRequest !== saveState)
		{
			return false;
		}

		this.checklistSaveRequest = null;
		this.unlockChecklistSaveState(saveState);

		return true;
	}

	invalidateChecklistSave(): void
	{
		this.checklistSaveGeneration++;
		const saveState = this.checklistSaveRequest;
		this.checklistSaveRequest = null;
		if (saveState)
		{
			this.unlockChecklistSaveState(saveState);
		}
	}

	createImmutableChecklistSnapshot(value: mixed): mixed
	{
		if (Type.isArray(value))
		{
			return Object.freeze(value.map((item) => this.createImmutableChecklistSnapshot(item)));
		}
		if (Type.isPlainObject(value))
		{
			const snapshot = {};
			Object.keys(value).forEach((key) => {
				snapshot[key] = this.createImmutableChecklistSnapshot(value[key]);
			});

			return Object.freeze(snapshot);
		}

		return value;
	}

	showInfoPopup(initiator?: HTMLElement)
	{
		const title = Loc.getMessage('TASKS_SCRUM_DOD_INFO_POPUP_TITLE');
		let messageBox = null;

		messageBox = new MessageBox({
			title,
			message: Loc.getMessage('TASKS_SCRUM_DOD_INFO_TEXT'),
			modal: true,
			popupOptions: this.getPopupOptions(
				initiator,
				title,
				() => messageBox.getPopupWindow().getPopupContainer(),
			),
			buttons: MessageBoxButtons.OK,
		});

		messageBox.show();
	}

	showConfirmPopup(initiator?: HTMLElement)
	{
		const title = Loc.getMessage('TASKS_SCRUM_DOD_CONFIRM_POPUP_TITLE');
		let messageBox = null;

		messageBox = new MessageBox({
			title,
			popupOptions: this.getPopupOptions(
				initiator,
				title,
				() => messageBox.getPopupWindow().getPopupContainer(),
			),
			message: Loc.getMessage('TASKS_SCRUM_DOD_CONFIRM_TEXT_COMPLETE'),
			modal: true,
			buttons: [
				new Button({
					text: Loc.getMessage('TASKS_SCRUM_DOD_CONFIRM_COMPLETE_BUTTON_TEXT'),
					color: Button.Color.SUCCESS,
					events: {
						click: () => {
							this.settleOutcome('resolve');
							messageBox.close();
							this.closeSidePanel();
						},
					},
				}),
				new Button({
					text: Loc.getMessage('TASKS_SCRUM_DOD_CONFIRM_SAVE_BUTTON_TEXT'),
					color: Button.Color.LINK,
					events: {
						click: () => {
							this.settleOutcome('reject');
							messageBox.close();
							this.closeSidePanel();
						},
					},
				}),
			],
		});

		messageBox.show();
	}

	getInitialFocusTarget(): ?HTMLElement
	{
		if (!Type.isElementNode(this.node))
		{
			return null;
		}

		return this.isEmpty()
			? this.node.querySelector('[role="button"]')
			: this.node.querySelector('.tasks-scrum-dod-types')
		;
	}

	getAlertOptions(initiator?: HTMLElement): Object
	{
		return {
			initiator,
			fallbackInitiator: this.fallbackInitiator,
			targetContainer: this.getTargetContainer(),
		};
	}

	getPopupOptions(initiator: ?HTMLElement, ariaLabel: string, getSurface: Function): Object
	{
		const initiators = [initiator, this.externalInitiator, this.fallbackInitiator];
		const targetContainer = this.getTargetContainer();

		return {
			...getMessageBoxPopupSize(targetContainer),
			closeByEsc: true,
			bindElement: this.getFirstFocusTarget(initiators),
			ariaLabel,
			targetContainer,
			focusTrap: {
				restoreFocus: () => this.getRestoreFocusTarget(getSurface(), initiators),
			},
		};
	}

	getTargetContainer(): HTMLElement
	{
		return this.slider ? this.slider.getContainer() : document.body;
	}

	getActiveElement(): ?HTMLElement
	{
		const activeElement = document.activeElement;

		return Type.isElementNode(activeElement) && activeElement.isConnected ? activeElement : null;
	}

	getFirstFocusTarget(initiators: Array<?HTMLElement>): ?HTMLElement
	{
		return initiators.find((initiator) => this.isFocusTarget(initiator)) || null;
	}

	getRestoreFocusTarget(surface: ?HTMLElement, initiators: Array<?HTMLElement>): ?HTMLElement
	{
		const activeElement = this.getActiveElement();
		if (
			this.isFocusTarget(activeElement)
			&& Type.isElementNode(surface)
			&& !surface.contains(activeElement)
		)
		{
			Event.bindOnce(
				activeElement,
				RESTORE_FOCUS_EVENT,
				(event) => event.preventDefault(),
			);

			return activeElement;
		}

		return this.getFirstFocusTarget(initiators);
	}

	isFocusTarget(element: ?HTMLElement): boolean
	{
		return Type.isElementNode(element) && InteractivityChecker.isFocusable(element);
	}

	isFocusedControl(element: ?HTMLElement): boolean
	{
		return Type.isElementNode(element) && element.ownerDocument?.activeElement === element;
	}

	showLoader(container: HTMLElement): Loader
	{
		const listPosition = Dom.getPosition(container);

		const loader = new Loader({
			target: container,
			size: 60,
			mode: 'inline',
			color: 'rgba(82, 92, 105, 0.9)',
			offset: {
				left: `${(listPosition.width / 2 - 30)}px`
			}
		});

		loader.show();

		return loader;
	}
}
