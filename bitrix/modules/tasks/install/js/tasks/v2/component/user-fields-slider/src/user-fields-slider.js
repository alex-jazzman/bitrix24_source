import { Text, Loc, Type, Dom } from 'main.core';
import { type Slider } from 'main.sidepanel';

import { Notifier } from 'ui.notification-manager';
import type { Store } from 'ui.vue3.vuex';

import { idUtils } from 'tasks.v2.lib.id-utils';
import { Model, Endpoint } from 'tasks.v2.const';
import { Core } from 'tasks.v2.core';
import { apiClient } from 'tasks.v2.lib.api-client';
import { taskService } from 'tasks.v2.provider.service.task-service';
import { templateService } from 'tasks.v2.provider.service.template-service';
import { userFieldsMeta } from 'tasks.v2.component.fields.user-fields';

import './user-fields-slider.css';

export type UserFieldsSliderOpenParams = {
	taskId: number | string,
	isTemplate: boolean,
	templateId: number | null,
	copiedFromId: number | string | null,
};

class UserFieldsSlider
{
	#cacheContent: Map<number | string, HTMLElement>;
	#cacheRequest: Map<number | string, string>;
	#currentParams: UserFieldsSliderOpenParams;
	#isActive: boolean;

	constructor()
	{
		this.#cacheContent = new Map();
		this.#cacheRequest = new Map();
		this.#currentParams = {};
		this.#isActive = false;
	}

	async open(params: UserFieldsSliderOpenParams): void
	{
		if (this.#isActive)
		{
			return;
		}

		this.#isActive = true;
		this.#currentParams = { ...params };
		let sliderOpened = false;

		try
		{
			sliderOpened = this.#openSlider();
		}
		finally
		{
			if (!sliderOpened)
			{
				this.#isActive = false;
			}
		}
	}

	async #loadContent(slider: Slider, params: UserFieldsSliderOpenParams): Promise<HTMLElement | string>
	{
		try
		{
			const cachedContent = this.#cacheContent.get(params.taskId);
			if (cachedContent)
			{
				return cachedContent;
			}

			const content = await this.#getContent(params);
			if (this.#currentParams !== params || !slider.isOpen())
			{
				return '';
			}

			const element = document.createElement('div');
			Dom.append(element, slider.getContentContainer());
			await BX.Runtime.html(element, content, { useAdjacentHTML: true });
			if (this.#currentParams !== params || !slider.isOpen())
			{
				return '';
			}

			this.#cacheRequest.set(params.taskId, content);
			this.#cacheContent.set(params.taskId, element);

			return '';
		}
		catch (error)
		{
			if (this.#currentParams === params && slider.isOpen())
			{
				this.#showError(error?.errors?.[0] ?? error);
				slider.close();
			}

			return '';
		}
	}

	async #getContent(params: UserFieldsSliderOpenParams): Promise<string>
	{
		const { taskId, isTemplate, templateId, copiedFromId } = params;
		if (this.#cacheRequest.has(taskId))
		{
			return this.#cacheRequest.get(taskId);
		}

		let html = '';
		if (copiedFromId)
		{
			if (isTemplate)
			{
				const id = idUtils.unbox(copiedFromId);

				html = await this.#getTemplateContent(id);
			}
			else
			{
				const id = Type.isNumber(copiedFromId) ? copiedFromId : 0;

				html = await this.#getTasksContent(id);
			}
		}
		else if (isTemplate)
		{
			const id = idUtils.unbox(taskId);

			html = await this.#getTemplateContent(id);
		}
		else if (templateId)
		{
			const id = templateId ?? 0;

			html = await this.#getTaskFromTemplateContent(id);
		}
		else
		{
			const id = Type.isNumber(taskId) ? taskId : 0;

			html = await this.#getTasksContent(id);
		}

		return this.#render(html);
	}

	async #getTasksContent(id): Promise<string>
	{
		const data = await apiClient.post(Endpoint.LegacyUserFieldGetTask, { task: { id } });

		return data?.html ?? '';
	}

	async #getTemplateContent(id): Promise<string>
	{
		const data = await apiClient.post(Endpoint.LegacyUserFieldGetTemplate, { template: { id } });

		return data?.html ?? '';
	}

	async #getTaskFromTemplateContent(id): Promise<string>
	{
		const data = await apiClient.post('LegacyUserField.getTaskFromTemplate', { template: { id } });

		return data?.html ?? '';
	}

	#openSlider(): boolean
	{
		const params = this.#currentParams;
		const sidePanelId = `tasks-task-legacy-user-fields-${Text.getRandom()}`;
		const maxWidth = 800;

		return BX.SidePanel.Instance.open(sidePanelId, {
			customLeftBoundary: 0,
			width: maxWidth,
			cacheable: false,
			customRightBoundary: 0,
			contentCallback: (slider: Slider) => this.#loadContent(slider, params),
			events: {
				onClose: (event) => {
					if (event.getSlider().isLoaded())
					{
						this.#handleSliderClose();
					}
				},
				onCloseComplete: () => this.#handleSliderCloseComplete(),
				onDestroy: () => {
					if (this.#currentParams === params)
					{
						this.#isActive = false;
						this.#currentParams = {};
					}
				},
			},
		});
	}

	#handleSliderClose = (): void => {
		const container = document.getElementById('user-fields-slider-content');

		if (!container)
		{
			return;
		}

		const { scheme } = this.#collectUserFieldsData(container);

		if (this.#currentIsTemplate)
		{
			void this.$store.dispatch(`${Model.Interface}/updateTemplateUserFieldScheme`, scheme);

			const taskScheme = [...this.$store.getters[`${Model.Interface}/taskUserFieldScheme`]];

			taskScheme.push(...scheme.filter((it) => !taskScheme.some(({ id }) => id === it.id)));

			void this.$store.dispatch(`${Model.Interface}/updateTaskUserFieldScheme`, taskScheme);
		}
		else
		{
			void this.$store.dispatch(`${Model.Interface}/updateTaskUserFieldScheme`, scheme);

			const templateScheme = [...this.$store.getters[`${Model.Interface}/templateUserFieldScheme`]];

			templateScheme.push(...scheme.filter((it) => !templateScheme.some(({ id }) => id === it.id)));

			void this.$store.dispatch(`${Model.Interface}/updateTemplateUserFieldScheme`, templateScheme);
		}
	};

	#handleSliderCloseComplete(): void
	{
		this.#isActive = false;

		// Hacks for BX.calendar
		const calendar = BX.calendar?.get();

		if (!calendar)
		{
			return;
		}

		if (calendar.popup)
		{
			calendar.popup.destroy();
			calendar.popup = null;
			// eslint-disable-next-line no-underscore-dangle,@bitrix24/bitrix24-rules/no-pseudo-private
			calendar._layers = {};
			// eslint-disable-next-line no-underscore-dangle,@bitrix24/bitrix24-rules/no-pseudo-private
			calendar._current_layer = null;
		}

		if (calendar.popup_month)
		{
			calendar.popup_month.destroy();
			calendar.popup_month = null;
		}

		if (calendar.popup_year)
		{
			calendar.popup_year.destroy();
			calendar.popup_year = null;
		}
	}

	#render(html): string
	{
		return `
			<div class="tasks-task-full-card-user-fields">
				${this.#renderTitle()}
				${this.#renderContent(html)}
				${this.#renderFooter()}
			</div>
		`;
	}

	#renderContent(html): string
	{
		return `
			<div class="tasks-task-full-card-user-fields-content" id="user-fields-slider-content">
				${html}
			</div>
		`;
	}

	#renderTitle(): string
	{
		return `
			<div class="tasks-task-full-card-user-fields-title">
				${userFieldsMeta.title}
			</div>
		`;
	}

	#renderFooter(): string
	{
		return `
			<div class="tasks-task-full-card-user-fields-footer">
				${this.#renderConfirmButton()}
				${this.#renderCancelButton()}
			</div>
		`;
	}

	#renderConfirmButton(): string
	{
		return `
			<button class="ui-btn --air ui-btn-lg --style-filled ui-btn-no-caps" onclick="top.BX.Tasks.V2.Component.userFieldsSlider.handleConfirm();">
				<span class="ui-btn-text">
					<span class="ui-btn-text-inner">
						${Loc.getMessage('TASKS_V2_USER_FIELDS_SLIDER_CONFIRM')}
					</span>
				</span>
			</button>
		`;
	}

	#renderCancelButton(): string
	{
		return `
			<button class="ui-btn --air ui-btn-lg --style-plain ui-btn-no-caps" onclick="top.BX.SidePanel.Instance.close();">
				<span class="ui-btn-text">
					<span class="ui-btn-text-inner">
						${Loc.getMessage('TASKS_V2_USER_FIELDS_SLIDER_CANCEL')}
					</span>
				</span>
			</button>
		`;
	}

	async handleConfirm(): void
	{
		const container = document.getElementById('user-fields-slider-content');

		if (!container)
		{
			return;
		}

		const { userFields } = this.#collectUserFieldsData(container);

		if (this.#currentIsTemplate)
		{
			void this.updateTemplateUserFields(userFields);
		}
		else
		{
			void this.updateTaskUserFields(userFields);
		}

		BX.SidePanel.Instance.close();
	}

	async updateTaskUserFields(userFields: Array): void
	{
		const result = await taskService.update(this.#currentTaskId, { userFields });

		if (result[Endpoint.TaskUpdate]?.length)
		{
			const error = result[Endpoint.TaskUpdate][0];

			this.#showError(error);
		}
	}

	async updateTemplateUserFields(userFields: Array): void
	{
		const result = await templateService.update(this.#currentTaskId, { userFields });

		if (result[Endpoint.TemplateUpdate]?.length)
		{
			const error = result[Endpoint.TemplateUpdate][0];

			this.#showError(error);
		}
	}

	#convertToArray(userFields: Object): Array
	{
		return Object.keys(userFields).map((key) => {
			return {
				key,
				value: this.#prepareValue(userFields[key]),
			};
		});
	}

	#collectUserFieldsData(container: HTMLElement): Object
	{
		const result = {};
		const scheme = [];

		const inputs = container.querySelectorAll(
			'input[name^="USER_FIELDS["], select[name^="USER_FIELDS["], textarea[name^="USER_FIELDS["]',
		);

		inputs.forEach((input) => {
			const name = input.getAttribute('name');
			if (!name)
			{
				return;
			}

			const match = name.match(/USER_FIELDS\[([^\]]+)](\[])?/);
			if (!match)
			{
				return;
			}

			const fieldKey = match[1];
			const isMultiple = Boolean(match[2]);

			const fieldContainer = input.closest('.js-id-item-set-item');

			if (fieldContainer && !scheme.some((item) => item.fieldName === fieldKey))
			{
				scheme.push(this.#buildSchemeEntry(fieldContainer, fieldKey));
			}

			let value = null;
			if (input.type === 'checkbox' || input.type === 'radio')
			{
				if (input.type === 'checkbox' && isMultiple && !this.#currentIsTemplate)
				{
					result[fieldKey] = (result[fieldKey] ?? []).filter((item) => item !== '');
				}

				if (input.checked)
				{
					value = input.value;
				}
				else
				{
					return;
				}
			}
			else
			{
				value = input.value;
			}

			if (isMultiple)
			{
				result[fieldKey] ??= [];
				result[fieldKey].push(value);
			}
			else
			{
				result[fieldKey] = value;
			}
		});

		return {
			scheme: this.#mergeSchemeWithHiddenFields(container, scheme),
			userFields: this.#convertToArray(result),
		};
	}

	/**
	 * Fields hidden before the panel was opened are rendered without inputs, so they cannot be
	 * collected from the form. Their entries come from the store to keep field types available
	 * for the card. Mandatory fields stay visible: the card has to offer a way to fill them.
	 */
	#mergeSchemeWithHiddenFields(container: HTMLElement, collectedScheme: Object[]): Object[]
	{
		const getter = this.#currentIsTemplate ? 'templateUserFieldScheme' : 'taskUserFieldScheme';
		const storedScheme = this.$store.getters[`${Model.Interface}/${getter}`] ?? [];
		const rows = container.querySelectorAll('.js-id-item-set-item[data-item-value]');
		const result = [];

		rows.forEach((row) => {
			const id = Number(row.getAttribute('data-item-value'));
			const entry = collectedScheme.find((item) => item.id === id)
				?? storedScheme.find((item) => item.id === id);

			if (entry)
			{
				result.push({
					...entry,
					hidden: Dom.hasClass(row, 'invisible') && entry.mandatory !== true,
				});
			}
		});

		return result;
	}

	#buildSchemeEntry(fieldContainer: HTMLElement, fieldName: string): Object
	{
		const id = Number(fieldContainer.getAttribute('data-item-value'));
		const userTypeId = fieldContainer.getAttribute('data-type') || 'string';
		const multiple = fieldContainer.getAttribute('data-multiple') === '1';
		const mandatory = Dom.hasClass(fieldContainer, 'required');
		const labelElement = fieldContainer.querySelector('.js-id-item-set-item-label');
		const editFormLabel = labelElement ? labelElement.textContent.trim() : fieldName;

		return {
			id,
			mandatory,
			editFormLabel,
			userTypeId,
			multiple,
			fieldName,
			entityId: this.#getEntityId(),
		};
	}

	#getEntityId(): string
	{
		return this.#currentIsTemplate ? 'TASKS_TASK_TEMPLATE' : 'TASKS_TASK';
	}

	#prepareValue(value: any): ?any
	{
		if (value === '')
		{
			return null;
		}

		if (Type.isArray(value) && value.length > 0 && value.every((item) => item === ''))
		{
			return [''];
		}

		return value;
	}

	#showError(error): void
	{
		Notifier.notifyViaBrowserProvider({
			id: 'tasks-user-fields-update-error',
			text: error?.message,
		});
	}

	get #currentTaskId(): number | string
	{
		return this.#currentParams.taskId;
	}

	get #currentIsTemplate(): boolean
	{
		return this.#currentParams.isTemplate;
	}

	get $store(): Store
	{
		return Core.getStore();
	}
}

export const userFieldsSlider = new UserFieldsSlider();
