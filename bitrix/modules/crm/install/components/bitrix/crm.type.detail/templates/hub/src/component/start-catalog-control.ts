import { defineComponent, type PropType } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';
import { Button as UiButton, AirButtonStyle, ButtonSize } from 'ui.vue3.components.button';
import { BMenu } from 'ui.system.menu.vue';
import { TextSm } from 'ui.system.typography.vue';
import { ajax, Loc, Text, Type } from 'main.core';

import { type ScalarRecord } from 'crm.settings-hub';

import { type HubBaseline } from '../lib/hub-baseline/hub-baseline';
import {
	addStartCatalogForm,
	buildStartCatalogMenuChoices,
	findStartCatalogBindingWarning,
	isStartCatalogFormDisabled,
	readStartCatalogChoices,
	readStartCatalogFormId,
	readStartCatalogMeta,
	type StartCatalogChoice,
	type StartCatalogForm,
} from '../lib/start-catalog-form/start-catalog-form';

declare const BX: any;

const CREATE_FORM_ACTION = 'crm.api.startCatalog.createForm';

type CreatedForm = {
	formId?: number;
	editUrl?: string;
};

type CreateFormAnswer = {
	data?: CreatedForm;
} | null | undefined;

type CreateFormFailure = {
	errors?: Array<{ message?: string }>;
} | null | undefined;

type ControlState = {
	isMenuShown: boolean;
	isCreating: boolean;
	createdForms: StartCatalogForm[];
	error: string;
};

// The CRM form the catalog of processes opens for this smart process: the choice among the forms of
// this very process and the creation of one that is already pointed at it. Sits right under the
// switch that puts the process into the catalog — a form alone shows nothing there.
export const CrmTypeHubStartCatalogControl = defineComponent({
	name: 'CrmTypeHubStartCatalogControl',
	components: { BMenu, TextSm, UiButton },
	mixins: [locMixin],
	props: {
		descriptor: {
			type: Object as PropType<ScalarRecord>,
			required: true,
		},
		snapshot: {
			type: Object as PropType<HubBaseline>,
			required: true,
		},
		readOnly: {
			type: Boolean,
			default: false,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	emits: ['update'],
	setup(): Object
	{
		return { AirButtonStyle, ButtonSize };
	},
	data(): ControlState
	{
		return {
			isMenuShown: false,
			isCreating: false,
			createdForms: [],
			error: '',
		};
	},
	computed: {
		forms(): StartCatalogForm[]
		{
			return this.createdForms.reduce(
				(forms: StartCatalogForm[], created: StartCatalogForm) => addStartCatalogForm(forms, created),
				readStartCatalogChoices(this.snapshot, this.loc('CRM_TYPE_DETAIL_HUB_START_CATALOG_FORM_UNAVAILABLE')),
			);
		},
		selectedForm(): StartCatalogForm | null
		{
			const formId = readStartCatalogFormId(this.snapshot, this.descriptor.valueKey);

			return this.forms.find((form: StartCatalogForm) => form.id === formId) ?? null;
		},
		warning(): string
		{
			const code = findStartCatalogBindingWarning(this.snapshot, this.descriptor.valueKey);

			return code === null ? '' : this.loc(code);
		},
		selectedTitle(): string
		{
			return this.selectedForm?.name ?? this.loc('CRM_TYPE_DETAIL_HUB_START_CATALOG_FORM_EMPTY');
		},
		isDisabled(): boolean
		{
			return this.disabled || this.readOnly || isStartCatalogFormDisabled(this.snapshot);
		},
		note(): string
		{
			return isStartCatalogFormDisabled(this.snapshot)
				? this.loc('CRM_TYPE_DETAIL_HUB_START_CATALOG_NEW_TYPE_HINT')
				: this.loc('CRM_TYPE_DETAIL_HUB_START_CATALOG_CREATE_HINT')
			;
		},
		menuOptions(): Object
		{
			return {
				bindElement: this.$refs.trigger,
				items: buildStartCatalogMenuChoices(
					this.forms,
					this.loc('CRM_TYPE_DETAIL_HUB_START_CATALOG_FORM_EMPTY'),
				).map((choice: StartCatalogChoice) => ({
					id: String(choice.id ?? ''),
					title: choice.name,
					isSelected: choice.id === (this.selectedForm?.id ?? null),
					onClick: () => this.selectForm(choice),
				})),
				closeOnItemClick: true,
			};
		},
	},
	methods: {
		toggleMenu(): void
		{
			if (this.isDisabled)
			{
				return;
			}

			this.isMenuShown = !this.isMenuShown;
		},
		closeMenu(): void
		{
			this.isMenuShown = false;
		},
		selectForm(choice: StartCatalogChoice): void
		{
			this.$emit('update', choice.id);
		},
		// The form is created already pointed at this smart process, so the editor opens on a ready form
		// and choosing the process among the schemes of the portal is not left to the employee.
		createForm(): void
		{
			if (this.isDisabled || this.isCreating)
			{
				return;
			}

			this.isCreating = true;
			this.error = '';

			ajax.runAction(CREATE_FORM_ACTION, {
				data: {
					entityTypeId: readStartCatalogMeta(this.snapshot).entityTypeId,
				},
			}).then((response: CreateFormAnswer) => {
				this.isCreating = false;
				this.applyCreatedForm(response?.data);
			}).catch((response: CreateFormFailure) => {
				this.isCreating = false;
				this.error = this.readError(response);
			});
		},
		applyCreatedForm(data: CreatedForm | null | undefined): void
		{
			const formId = Text.toInteger(data?.formId);
			if (formId > 0)
			{
				this.createdForms = addStartCatalogForm(this.createdForms, {
					id: formId,
					name: this.loc('CRM_TYPE_DETAIL_HUB_START_CATALOG_CREATED_NAME', {
						'#TITLE#': String(this.snapshot.title ?? ''),
					}),
				});
				this.$emit('update', formId);
			}

			const editUrl = data?.editUrl;
			if (Type.isStringFilled(editUrl))
			{
				BX.SidePanel?.Instance?.open(editUrl, { cacheable: false });
			}
		},
		readError(response: CreateFormFailure): string
		{
			const message = response?.errors?.[0]?.message;

			return Type.isStringFilled(message)
				? message
				: (Loc.getMessage('CRM_TYPE_DETAIL_HUB_START_CATALOG_CREATE_ERROR') ?? '')
			;
		},
	},
	template: `
		<div class="crm-type-hub-start-catalog" data-testid="crm-type-hub-start-catalog">
			<TextSm class="crm-type-hub-start-catalog__title">{{ loc(descriptor.title) }}</TextSm>
			<div
				v-if="warning"
				class="ui-alert ui-alert-warning crm-type-hub-start-catalog__warning"
				data-testid="crm-type-hub-start-catalog-warning"
			>
				<span class="ui-alert-message">{{ warning }}</span>
			</div>
			<div class="crm-type-hub-start-catalog__controls">
				<div ref="trigger" class="crm-type-hub-start-catalog__choice">
					<UiButton
						:text="selectedTitle"
						:style="AirButtonStyle.OUTLINE_NO_ACCENT"
						:size="ButtonSize.MEDIUM"
						:disabled="isDisabled"
						:dataset="{ testid: 'crm-type-hub-start-catalog-choice' }"
						@click="toggleMenu"
					/>
				</div>
				<UiButton
					:text="loc('CRM_TYPE_DETAIL_HUB_START_CATALOG_CREATE')"
					:style="AirButtonStyle.PLAIN_ACCENT"
					:size="ButtonSize.MEDIUM"
					:disabled="isDisabled || isCreating"
					:wait="isCreating"
					:dataset="{ testid: 'crm-type-hub-start-catalog-create' }"
					@click="createForm"
				/>
			</div>
			<TextSm v-if="error" class="crm-type-hub-start-catalog__error">{{ error }}</TextSm>
			<TextSm v-else class="crm-type-hub-start-catalog__note">{{ note }}</TextSm>
			<BMenu
				v-if="isMenuShown"
				:options="menuOptions"
				@close="closeMenu"
			/>
		</div>
	`,
});
