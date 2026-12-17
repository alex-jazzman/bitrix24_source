import { Loc, Type } from 'main.core';

import { type EntityStorage } from '../entity/entity.storage';
import { type RequestSender } from '../utility/request.sender';

type Params = {
	requestSender: RequestSender,
	entityStorage: EntityStorage,
	groupId: number | string
}

type PushParams = {
	oldTagName?: string,
	newTagName?: string,
	groupId: number | string,
	oldTagsNames?: Array<string>,
}

type TagChange = {
	type: 'rename' | 'massDelete',
	oldTagName?: string,
	newTagName?: string,
	oldTagsNames?: Array<string>,
	message: string,
}

type FocusReference = {
	cardId: string,
	tagName: ?string,
}

export class PullTag
{
	constructor(params: Params)
	{
		this.requestSender = params.requestSender;
		this.entityStorage = params.entityStorage;
		this.groupId = params.groupId;
		this.focusOperationId = 0;
		this.pendingFocusReference = null;
	}

	getModuleId()
	{
		return 'tasks';
	}

	getMap()
	{
		return {
			tag_changed: this.onTagChanged.bind(this),
		};
	}

	onTagChanged(params: PushParams)
	{
		const ownGroupId = this.normalizeGroupId(this.groupId);
		const eventGroupId = this.normalizeGroupId(params?.groupId);
		if (ownGroupId === null || eventGroupId === null || ownGroupId !== eventGroupId)
		{
			return;
		}

		const change = this.getSupportedChange(params);
		if (change === null)
		{
			if (params.oldTagName === '' && params.newTagName === '' && !('oldTagsNames' in params))
			{
				this.hideDialogs(this.getTagDialogs(ownGroupId)).catch((error) => {
					console.error('tasks.scrum: failed to close tag selectors after tag deletion', error);
				});
			}

			return;
		}

		const operationId = ++this.focusOperationId;
		const dialogs = this.getTagDialogs(ownGroupId);
		const focusSnapshot = this.getFocusSnapshot(dialogs);
		this.pendingFocusReference = this.getNextFocusReference(focusSnapshot, change);
		const hideBarrier = this.hideDialogs(dialogs);

		this.updateItems(change);
		BX.UI.Accessibility.LiveAnnouncer.announce(change.message, 'polite');

		hideBarrier.then(() => {
			if (operationId !== this.focusOperationId)
			{
				return;
			}

			const focusReference = this.pendingFocusReference;
			this.pendingFocusReference = null;
			this.restoreFocus(focusSnapshot, focusReference);
		}).catch((error) => {
			if (operationId === this.focusOperationId)
			{
				this.pendingFocusReference = null;
			}

			console.error('tasks.scrum: failed to restore focus after tag update', error);
		});
	}

	normalizeGroupId(groupId): ?number
	{
		if (Type.isNumber(groupId))
		{
			return Number.isSafeInteger(groupId) && groupId > 0 ? groupId : null;
		}

		if (!Type.isString(groupId) || !/^\d+$/.test(groupId))
		{
			return null;
		}

		const normalizedGroupId = Number(groupId);

		return Number.isSafeInteger(normalizedGroupId) && normalizedGroupId > 0 ? normalizedGroupId : null;
	}

	getSupportedChange(params: PushParams): ?TagChange
	{
		const oldTagName = params?.oldTagName;
		const newTagName = params?.newTagName;
		if (Type.isStringFilled(oldTagName) && Type.isStringFilled(newTagName))
		{
			return {
				type: 'rename',
				oldTagName,
				newTagName,
				message: Loc.getMessage('TASKS_SCRUM_A11Y_TAG_RENAMED', {
					'#oldName#': oldTagName,
					'#newName#': newTagName,
				}),
			};
		}

		if (!this.isEmptyTagName(oldTagName) || !this.isEmptyTagName(newTagName))
		{
			return null;
		}

		const oldTagsNames = params?.oldTagsNames;
		if (
			Type.isArrayFilled(oldTagsNames)
			&& oldTagsNames.every((tagName: string) => Type.isStringFilled(tagName))
		)
		{
			return {
				type: 'massDelete',
				oldTagsNames,
				message: Loc.getMessage('TASKS_SCRUM_A11Y_TAGS_REMOVED'),
			};
		}

		return null;
	}

	isEmptyTagName(tagName): boolean
	{
		return Type.isNil(tagName) || (Type.isString(tagName) && tagName === '');
	}

	getTagDialogs(groupId: number): Array
	{
		const dialogs = BX.UI.EntitySelector.Dialog.getInstances()
			.filter((dialog) => {
				const tagEntity = dialog.getEntity('task-tag');
				const dialogGroupId = this.normalizeGroupId(tagEntity?.getOptions?.().groupId);

				return dialog.isOpen() && dialogGroupId === groupId;
			})
		;

		return [...new Set(dialogs)];
	}

	getFocusSnapshot(dialogs: Array): Object
	{
		const activeElement = BX.UI.Accessibility.FocusNavigator.getActiveElement();
		const containers = dialogs
			.map((dialog) => this.getDialogPopupContainer(dialog))
			.filter((container) => Type.isElementNode(container))
		;
		const activeDialog = dialogs.find((dialog) => {
			const container = this.getDialogPopupContainer(dialog);

			return Type.isElementNode(container)
				&& Type.isElementNode(activeElement)
				&& container.contains(activeElement)
			;
		});
		const dialogTarget = activeDialog?.getTargetNode?.();
		const dialogTargetNode = Type.isElementNode(dialogTarget) ? dialogTarget : null;

		return {
			containers,
			dialogTarget: dialogTargetNode,
			focusReference: this.getFocusReference(dialogTargetNode) ?? this.getFocusReference(activeElement),
		};
	}

	getNextFocusReference(focusSnapshot: Object, change: TagChange): ?FocusReference
	{
		const focusReference = focusSnapshot.focusReference
			?? (this.hasValidExternalFocus(focusSnapshot.containers) ? null : this.pendingFocusReference)
		;
		if (focusReference === null)
		{
			return null;
		}

		return {
			cardId: focusReference.cardId,
			tagName: this.getMappedTagName(focusReference.tagName, change),
		};
	}

	getDialogPopupContainer(dialog): ?HTMLElement
	{
		const popup = dialog.getPopup?.();
		const container = popup?.getPopupContainer?.();

		return Type.isElementNode(container) ? container : null;
	}

	getFocusReference(node: ?HTMLElement): ?FocusReference
	{
		if (!Type.isElementNode(node))
		{
			return null;
		}

		const cardNode = node.closest('.tasks-scrum__item[data-id]');
		if (!Type.isElementNode(cardNode))
		{
			return null;
		}

		const tagNode = node.closest('.tasks-scrum__item--hashtag');
		const tagName = Type.isElementNode(tagNode) && cardNode.contains(tagNode)
			? tagNode.dataset.tagName
			: null
		;

		return {
			cardId: cardNode.dataset.id,
			tagName: Type.isStringFilled(tagName) ? tagName : null,
		};
	}

	hideDialogs(dialogs: Array): Promise
	{
		if (dialogs.length === 0)
		{
			return Promise.resolve();
		}

		return new Promise((resolve) => {
			let pending = dialogs.length;
			const finish = () => {
				pending--;
				if (pending === 0)
				{
					resolve();
				}
			};

			dialogs.forEach((dialog) => {
				let settled = false;
				const settle = () => {
					if (settled)
					{
						return;
					}

					settled = true;
					finish();
				};

				dialog.subscribeOnce('onHide', settle);
			});

			dialogs.forEach((dialog) => dialog.hide());
		});
	}

	updateItems(change: TagChange)
	{
		this.entityStorage.getAllItems().forEach((item) => {
			const currentTags = item.getTags().getValue();
			const updatedTags = this.getUpdatedTags(currentTags, change);

			if (!this.areTagsEqual(currentTags, updatedTags))
			{
				item.setTags(updatedTags);
			}
		});
	}

	getUpdatedTags(tags: Array<string>, change: TagChange): Array<string>
	{
		if (change.type === 'rename')
		{
			return tags.map((tag: string) => {
				return tag === change.oldTagName ? change.newTagName : tag;
			});
		}

		const oldTagsNames = new Set(change.oldTagsNames);

		return tags.filter((tag: string) => !oldTagsNames.has(tag));
	}

	areTagsEqual(left: Array<string>, right: Array<string>): boolean
	{
		return left.length === right.length && left.every((tag: string, index: number) => tag === right[index]);
	}

	restoreFocus(focusSnapshot: Object, focusReference: ?FocusReference)
	{
		if (this.hasValidExternalFocus(focusSnapshot.containers))
		{
			return;
		}

		const item = this.getItemByFocusReference(focusReference);
		const candidates = [
			focusSnapshot.dialogTarget,
			this.getTagNode(item, focusReference?.tagName),
			item?.getNode?.(),
		];

		candidates.some((candidate) => this.tryRestoreFocus(candidate, focusSnapshot.containers));
	}

	hasValidExternalFocus(containers: Array<HTMLElement>): boolean
	{
		const focusNavigator = BX.UI.Accessibility.FocusNavigator;
		const activeElement = focusNavigator.getActiveElement();

		return !focusNavigator.isFocusLost()
			&& this.isValidFocusTarget(activeElement, containers)
		;
	}

	getItemByFocusReference(focusReference: ?FocusReference)
	{
		if (!Type.isStringFilled(focusReference?.cardId))
		{
			return null;
		}

		return [...this.entityStorage.getAllItems().values()].find((item) => {
			return String(item.getNode()?.dataset?.id) === focusReference.cardId;
		}) ?? null;
	}

	getMappedTagName(tagName: ?string, change: TagChange): ?string
	{
		if (!Type.isStringFilled(tagName))
		{
			return null;
		}

		if (change.type === 'rename')
		{
			return tagName === change.oldTagName ? change.newTagName : tagName;
		}

		return change.oldTagsNames.includes(tagName) ? null : tagName;
	}

	getTagNode(item, tagName: ?string): ?HTMLElement
	{
		if (!item || !Type.isStringFilled(tagName))
		{
			return null;
		}

		return item.getTags().getNodeByValue(tagName);
	}

	tryRestoreFocus(target: ?HTMLElement, containers: Array<HTMLElement>): boolean
	{
		if (!this.isValidFocusTarget(target, containers))
		{
			return false;
		}

		BX.UI.Accessibility.FocusNavigator.restoreFocus(target, { preventScroll: true });

		return BX.UI.Accessibility.FocusNavigator.getActiveElement() === target;
	}

	isValidFocusTarget(target: ?HTMLElement, containers: Array<HTMLElement>): boolean
	{
		return Type.isElementNode(target)
			&& target.isConnected
			&& BX.UI.Accessibility.InteractivityChecker.isFocusable(target)
			&& !containers.some((container: HTMLElement) => container === target || container.contains(target))
		;
	}
}
