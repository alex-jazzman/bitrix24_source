import { ajax, Event, Dom, Tag, Reflection, Type, Text } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { Api } from 'sign.v2.api';
import { type UserSelector } from 'ui.form-elements.view';
import { type Dialog } from 'ui.entity-selector';

const namespace = Reflection.namespace('BX.Sign');

const roles = {
	HEAD: '1',
	DEPUTY_HEAD: '3',
};

const responsibleSelector = '#id_responsible';
const assigneeSelector = '#id_representative';
const reviewerSelector = '#id_reviewer';
const editorSelector = '#id_editor';
const employeeSelector = '#id_employee';
const signersListEntityId = 'signers-list';
const signersListAvatar = '/bitrix/js/sign/v2/b2e/user-party/images/signers-list.svg';
const createdTemplateUidSliderDataKey = 'signB2eDocumentActivityCreatedTemplateUid';
const employeeGroupLinePrefix = '\u2063';

const normalizeEmployeeGroupTitle = (title: string): string => title.replaceAll(/[\n\r]+/g, ' ').trim();

type EmployeeGroup = {
	id: number;
	title: string;
	available: boolean;
};

type DocumentData = {
	title: string;
	document_uid: string;
	responsibleSelectorValue: number | string | null;
	assigneeSelectorValue: number | string | null;
	editorSelectorValue?: number | string | null;
	reviewerSelectorValue?: number | string | null;
}

const createUserSelectorValueHandlers = (
	userSelector: UserSelector,
	convertItemToValue: Function,
): Object => {
	const selector = userSelector;
	const setValue = selector.setValue.bind(selector);
	const unsetValue = selector.unsetValue.bind(selector);
	const convertValue = (item, type): string => {
		if (type === signersListEntityId)
		{
			return selector.getValueId(item, type);
		}

		return convertItemToValue(item, type);
	};

	const updateValue = (item, shouldAdd: boolean): void => {
		if (!selector.multiple)
		{
			(shouldAdd ? setValue : unsetValue)(item);

			return;
		}

		const id = selector.getValueId(item, item.getEntityId());
		const pairs = selector.valueNode.value.split(',').filter((pair) => {
			const normalizedPair = pair.trim();

			return normalizedPair !== ''
				&& normalizedPair !== id
				&& !normalizedPair.endsWith(` ${id}`)
			;
		});

		if (shouldAdd)
		{
			pairs.push(convertValue(item, item.getEntityId()));
		}

		selector.valueNode.value = pairs.join(',');
	};

	return {
		convertItemToValue: convertValue,
		setValue: (item): void => updateValue(item, true),
		unsetValue: (item): void => updateValue(item, false),
	};
};

export class SignB2EDocumentActivity extends EventEmitter
{
	#buttonNode: HTMLElement | null = null;
	#select: HTMLElement | null = null;
	#documentType: Array = [];
	#formName: string;
	#api: Api;
	#templateId: string;
	#employeeGroups: EmployeeGroup[] = [];
	#employeeText: ?string = null;
	#employeeGroupsTabTitle: string = '';
	#automationDocumentSigned: string = '';
	#loadedEmployeeGroupQueries: Set<string> = new Set();
	#previousData = {};
	#initialListWasEmpty: ?boolean = null;
	#initialTemplateListPromise: Promise<void> | null = null;
	#firstTemplateApplyInProgress: boolean = false;

	constructor(options: Object)
	{
		super();
		this.setEventNamespace('BX.Sign.SignB2EDocumentActivity');
		this.#buttonNode = options.buttonNode;
		this.#documentType = options.documentType;
		this.#select = options.select;
		this.#api = new Api();
		this.#templateId = options.templateId;
		this.#employeeGroups = Type.isArray(options.employeeGroups) ? options.employeeGroups : [];
		this.#employeeText = Type.isString(options.employeeText) ? options.employeeText : null;
		this.#employeeGroupsTabTitle = Type.isString(options.employeeGroupsTabTitle)
			? options.employeeGroupsTabTitle
			: ''
		;
		this.#automationDocumentSigned = Type.isString(options.automationDocumentSigned)
			? options.automationDocumentSigned
			: ''
		;

		if (!Type.isStringFilled(options.formName))
		{
			throw new Error('formName must be filled string');
		}
		this.#formName = options.formName;
	}

	init(): void
	{
		const employeeInput = document.querySelector(employeeSelector);
		if (Type.isDomNode(employeeInput) && employeeInput.tagName === 'TEXTAREA')
		{
			this.#prepareEmployeeGroupsTextarea(employeeInput);
		}
		else
		{
			this.#prepareEmployeeGroupsSelector();
		}
		this.#initialTemplateListPromise = this.#setTemplateList();

		if (!this.#buttonNode)
		{
			return;
		}

		Event.bind(this.#buttonNode, 'click', this.#openSlider.bind(this));
	}

	#prepareEmployeeGroupsSelector(): void
	{
		const userSelector = this.#getUserSelector(employeeSelector);
		const dialog = userSelector?.tagSelector?.getDialog();
		if (!userSelector || !dialog)
		{
			return;
		}

		const canUseAllEmployeeGroups = Type.isStringFilled(this.#automationDocumentSigned);
		if (!dialog.hasEntity(signersListEntityId))
		{
			dialog.addEntity({
				id: signersListEntityId,
				dynamicLoad: !canUseAllEmployeeGroups,
				dynamicSearch: !canUseAllEmployeeGroups,
				itemOptions: {
					default: {
						avatar: signersListAvatar,
					},
				},
				tagOptions: {
					default: {
						avatar: signersListAvatar,
					},
				},
			});
		}

		if (canUseAllEmployeeGroups && !dialog.getTab(signersListEntityId))
		{
			dialog.addTab({
				id: signersListEntityId,
				title: this.#employeeGroupsTabTitle,
				icon: {
					default: 'o-autofill',
				},
			});
		}

		const getValueId = userSelector.getValueId.bind(userSelector);
		userSelector.getValueId = (item, type): string => {
			if (type === signersListEntityId)
			{
				return `[SL${item.getId()}]`;
			}

			return getValueId(item, type);
		};

		const convertItemToValue = userSelector.convertItemToValue.bind(userSelector);
		Object.assign(userSelector, createUserSelectorValueHandlers(userSelector, convertItemToValue));

		const parseValue = userSelector.parseValue.bind(userSelector);
		userSelector.parseValue = (value): Array => {
			return userSelector.prepareValueString(value).split(',').flatMap((pair) => {
				const matches = pair.trim().match(/^(?:(.*)\s+)?\[SL(\d+)]$/);
				if (!matches)
				{
					return parseValue(pair);
				}
				const id = Text.toInteger(matches[2]);
				const employeeGroup = this.#employeeGroups.find((group) => group.id === id);

				return [{
					id,
					entityId: signersListEntityId,
					title: employeeGroup?.title ?? matches[1]?.trim() ?? '',
				}];
			});
		};

		const selectEmployeeGroups = (): void => {
			this.#employeeGroups.forEach(({ id, title, available }) => {
				const item = dialog.addItem({
					id,
					entityId: signersListEntityId,
					title,
					avatar: signersListAvatar,
					searchable: available,
					tabs: canUseAllEmployeeGroups ? [signersListEntityId] : [],
				});

				if (!item.isSelected())
				{
					item.select();
				}
			});
		};

		selectEmployeeGroups();

		if (canUseAllEmployeeGroups)
		{
			dialog.subscribe('onFirstShow', (): void => {
				void this.#loadEmployeeGroups(dialog);
			});
			dialog.subscribe('onSearch', (event): void => {
				const rawQuery = event.getData().query;
				const query = Type.isString(rawQuery) ? rawQuery.trim() : '';
				if (query === '' || this.#loadedEmployeeGroupQueries.has(query))
				{
					return;
				}

				void this.#loadEmployeeGroups(dialog, query, true);
			});
		}
	}

	#prepareEmployeeGroupsTextarea(inputNode: HTMLTextAreaElement): void
	{
		const employeeInput = inputNode;
		if (Type.isString(this.#employeeText))
		{
			employeeInput.value = this.#employeeText;
		}
		else
		{
			this.#employeeGroups.forEach(({ id, title }) => {
				this.#appendEmployeeGroup(employeeInput, id, title);
			});
		}
	}

	#appendEmployeeGroup(inputNode: HTMLTextAreaElement, id: number, title: string): void
	{
		const employeeInput = inputNode;
		const separator = employeeInput.value === '' || /[\n\r]$/.test(employeeInput.value) ? '' : '\n';
		const normalizedTitle = normalizeEmployeeGroupTitle(title);
		employeeInput.value += `${separator}${employeeGroupLinePrefix}${normalizedTitle} [SL${id}]`;
	}

	async #loadEmployeeGroups(dialog, query: string = '', repeatSearch: boolean = false): Promise<void>
	{
		this.#loadedEmployeeGroupQueries.add(query);
		try
		{
			const { data } = await ajax.runAction('bizproc.activity.request', {
				data: this.#appendEditorTemplate({
					activity: 'SignB2EDocumentActivity',
					documentType: this.#documentType,
					params: {
						form_name: this.#formName,
						request: 'employeeGroups',
						query,
						automationDocumentSigned: this.#automationDocumentSigned,
					},
				}),
			});

			if (Type.isArray(data))
			{
				data.forEach((item) => dialog.addItem({ ...item, avatar: signersListAvatar }));
			}

			if (repeatSearch && dialog.getTagSelectorQuery() === query)
			{
				dialog.search(query);
			}
		}
		catch (error)
		{
			this.#loadedEmployeeGroupQueries.delete(query);
			console.error(error);
		}
	}

	#openSlider(): void
	{
		BX.SidePanel.Instance.open('/sign/b2e/doc/0/?mode=template&IFRAME=Y&IFRAME_TYPE=SIDE_SLIDER&FROM_ROBOT=1', {
			width: 1250,
			cacheable: false,
			events: {
				onClose: (event: BX.SidePanel.Event): void => {
					this.#onSliderClose(event);
				},
			},
		});
	}

	async #onSliderClose(event: BX.SidePanel.Event): void
	{
		const slider = event.getSlider();
		if (!slider)
		{
			return;
		}

		await this.#initialTemplateListPromise;

		if (this.#initialListWasEmpty !== true)
		{
			await this.#setTemplateList(true, true);

			return;
		}

		const templateUid = slider.getData().get(createdTemplateUidSliderDataKey);
		if (!Type.isStringFilled(templateUid) || this.#firstTemplateApplyInProgress)
		{
			return;
		}

		this.#firstTemplateApplyInProgress = true;
		try
		{
			if (await this.#applyCreatedFirstTemplate(templateUid))
			{
				this.#initialListWasEmpty = false;
			}
		}
		finally
		{
			this.#firstTemplateApplyInProgress = false;
		}
	}

	#setTemplateList(needUpdateTagSelectors: boolean = false, isSliderClose: boolean = false): Promise<void>
	{
		return this.#loadTemplatesList()
			.then(async ({ data }): Promise<void> => {
				const isEmptyList = Type.isArray(data) && data.length === 0;
				if (Type.isPlainObject(data) || isEmptyList)
				{
					const isTemplateListEmpty = Object.keys(data).length === 0;
					if (this.#initialListWasEmpty === null)
					{
						this.#initialListWasEmpty = isTemplateListEmpty;
					}

					if (!isEmptyList)
					{
						this.#updateTemplateListSelect(data, isSliderClose);
					}

					if (!isTemplateListEmpty)
					{
						Object.entries(this.#getUserSelectorsMap()).forEach(([key, selector]) => {
							const dialog = this.#getDialog(selector);
							if (dialog === null)
							{
								return;
							}

							dialog.subscribe('onLoad', () => {
								const templateId = this.#templateId === '' ? 0 : this.#templateId;
								const defaultUserId = Object.values(data)[templateId]?.[`${key}SelectorValue`];
								if (defaultUserId)
								{
									this.#setSelectorValues([defaultUserId], selector);
								}
							});

							dialog.load();
						});
					}

					if (needUpdateTagSelectors === true)
					{
						this.#updateTagSelectors(data);
					}

					this.#select.onchange = () => {
						this.#updateTagSelectors(data);
					};
				}
			})
			.catch((response): void => console.error(response.errors))
		;
	}

	async #applyCreatedFirstTemplate(templateUid: string): Promise<boolean>
	{
		try
		{
			const { data } = await this.#loadTemplatesList();
			if (!Type.isPlainObject(data) || !Type.isPlainObject(data[templateUid]))
			{
				return false;
			}

			const selectedItem = data[templateUid];
			this.#setPreselectedUserItems(selectedItem);
			await this.#waitForUserSelectors();
			await this.#loadMissingUserItems(selectedItem);

			this.#templateId = templateUid;
			this.#updateTemplateListSelect(data, false);
			if (!this.#selectMembers(selectedItem, false))
			{
				throw new Error('Unable to select template members');
			}
			this.#select.onchange = () => {
				this.#updateTagSelectors(data);
			};

			return true;
		}
		catch (response)
		{
			console.error(response?.errors ?? response);

			return false;
		}
	}

	#setPreselectedUserItems(selectedItem: DocumentData): void
	{
		const selectorValuesMap = {
			[responsibleSelector]: [selectedItem.responsibleSelectorValue],
			[assigneeSelector]: [selectedItem.assigneeSelectorValue],
			[reviewerSelector]: selectedItem.reviewerSelectorValue,
			[editorSelector]: [selectedItem.editorSelectorValue],
		};

		Object.entries(selectorValuesMap).forEach(([selector, selectorValues]) => {
			const dialog = this.#getDialog(selector);
			if (dialog === null)
			{
				return;
			}

			const values = Type.isArray(selectorValues) ? selectorValues : [selectorValues];
			const preselectedItems = values
				.filter((value) => (
					roles[value] === undefined
					&& Type.isInteger(Number(value))
					&& Number(value) > 0
				))
				.map((value) => ['user', value])
			;

			if (preselectedItems.length > 0)
			{
				dialog.setPreselectedItems(preselectedItems);
			}
		});
	}

	async #loadMissingUserItems(selectedItem: DocumentData): Promise<void>
	{
		const selectorValuesMap = {
			[responsibleSelector]: [selectedItem.responsibleSelectorValue],
			[assigneeSelector]: [selectedItem.assigneeSelectorValue],
			[reviewerSelector]: selectedItem.reviewerSelectorValue,
			[editorSelector]: [selectedItem.editorSelectorValue],
		};

		const promises = Object.entries(selectorValuesMap).map(async ([selector, selectorValues]) => {
			const dialog = this.#getDialog(selector);
			if (dialog === null)
			{
				return;
			}

			const values = Type.isArray(selectorValues) ? selectorValues : [selectorValues];
			const missingUserIds = values.filter((value) => (
				roles[value] === undefined
				&& Type.isInteger(Number(value))
				&& Number(value) > 0
				&& dialog.getItem(['user', value]) === null
			));

			if (missingUserIds.length === 0)
			{
				return;
			}

			const response = await ajax.runAction('ui.entityselector.load', {
				json: {
					dialog: {
						...dialog.getAjaxJson(),
						preselectedItems: missingUserIds.map((userId) => ['user', userId]),
					},
				},
				getParameters: {
					context: dialog.getContext(),
				},
			});

			if (!Type.isPlainObject(response?.data?.dialog))
			{
				throw new Error('Unable to load user selector items');
			}

			dialog.setOptions(response.data.dialog);
		});

		await Promise.all(promises);
	}

	async #waitForUserSelectors(): Promise<void>
	{
		const promises = Object.values(this.#getUserSelectorsMap()).map((selector) => {
			const dialog = this.#getDialog(selector);
			if (dialog === null || dialog.isLoaded() || !dialog.hasDynamicLoad())
			{
				return Promise.resolve();
			}

			return new Promise((resolve, reject) => {
				const unsubscribe = (): void => {
					dialog.unsubscribe('onLoad', handleLoad);
					dialog.unsubscribe('onLoadError', handleLoadError);
				};
				const handleLoad = (): void => {
					unsubscribe();
					resolve();
				};
				const handleLoadError = (event): void => {
					unsubscribe();
					reject(event.getData().error);
				};

				dialog.subscribe('onLoad', handleLoad);
				dialog.subscribe('onLoadError', handleLoadError);
				dialog.load();
			});
		});

		await Promise.all(promises);
	}

	#setSelectorValues(
		selectorValues: Array | null,
		selector: string,
		clearSelectedItems: boolean = true,
	): boolean
	{
		const values = (Type.isArray(selectorValues) ? selectorValues : [])
			.filter((value) => (
				roles[value] !== undefined
					|| (Type.isInteger(Number(value)) && Number(value) > 0)
			))
		;
		const dialog = this.#getDialog(selector);
		if (dialog === null)
		{
			return values.length === 0;
		}

		if (clearSelectedItems)
		{
			dialog.getSelectedItems().forEach(
				(item) => {
					item.deselect();
				},
			);
		}

		let allItemsSelected = true;
		values.forEach((value) => {
			let item = null;
			const roleId = roles[value];
			if (roleId !== undefined)
			{
				item = dialog.getItem([roleId, value]);
			}
			else if (Type.isInteger(Number(value)))
			{
				item = dialog.getItem(['user', value]);
			}

			if (item && !item.isSelected())
			{
				item.select();
			}

			allItemsSelected = allItemsSelected && item?.isSelected() === true;
		});

		return allItemsSelected;
	}

	#getUserSelectorsMap(): Record<string, string>
	{
		return {
			responsible: responsibleSelector,
			assignee: assigneeSelector,
			reviewer: reviewerSelector,
			editor: editorSelector,
		};
	}

	#getDialog(selector: string): ?Dialog
	{
		const userSelector = this.#getUserSelector(selector);
		if (!userSelector)
		{
			return null;
		}

		return userSelector.tagSelector.getDialog();
	}

	#getUserSelector(selector: string): ?UserSelector
	{
		return BX.Bizproc.UserSelector.getByNode(document.querySelector(selector));
	}

	#updateTemplateListSelect(data: Object, isSliderClose: boolean): void
	{
		if (this.#previousData && isSliderClose)
		{
			const previousFirstTemplateId = Object.keys(this.#previousData)[0];
			const currentFirstTemplateId = Object.keys(data)[0];

			if (previousFirstTemplateId !== currentFirstTemplateId)
			{
				this.#templateId = currentFirstTemplateId;
			}
		}

		if (this.#select)
		{
			this.#select.innerHTML = '';
		}

		Object.entries(data).forEach(([id, { title }]): void => {
			const selected = this.#templateId === id ? 'selected' : '';
			const idValue = Text.encode(id);
			const titleValue = Text.encode(title);
			const option = Tag.render`<option value="${idValue}" ${selected}>${titleValue}</option>`;
			Dom.append(option, this.#select);
		});

		this.#previousData = { ...data };
	}

	#updateTagSelectors(data: Record<string, DocumentData>): void
	{
		const selectedId = this.#select.value;
		if (!(selectedId in data))
		{
			return;
		}

		const selectedItem = data[selectedId];
		if (selectedItem)
		{
			this.#selectMembers(selectedItem);
		}
	}

	#selectMembers(selectedItem: Object, clearSelectedItems: boolean = true): boolean
	{
		if (!selectedItem)
		{
			return false;
		}

		return [
			this.#setSelectorValues(
				[selectedItem.responsibleSelectorValue],
				responsibleSelector,
				clearSelectedItems,
			),
			this.#setSelectorValues(
				[selectedItem.assigneeSelectorValue],
				assigneeSelector,
				clearSelectedItems,
			),
			this.#setSelectorValues(
				selectedItem.reviewerSelectorValue,
				reviewerSelector,
				clearSelectedItems,
			),
			this.#setSelectorValues(
				[selectedItem.editorSelectorValue],
				editorSelector,
				clearSelectedItems,
			),
		].every((isSelected) => isSelected);
	}

	#loadTemplatesList(): Promise
	{
		return ajax.runAction(
			'bizproc.activity.request',
			{
				data: this.#appendEditorTemplate({
					activity: 'SignB2EDocumentActivity',
					documentType: this.#documentType,
					params: {
						form_name: this.#formName,
					},
				}),
			},
		);
	}

	#appendEditorTemplate(data: Object): Object
	{
		return Reflection.getClass('BX.Bizproc.EditorTemplateContext')?.appendTo(data) ?? data;
	}
}

namespace.SignB2EDocumentActivity = SignB2EDocumentActivity;
