import { Event, Loc } from 'main.core';
import { SidePanel } from 'main.sidepanel';
import { Outline } from 'ui.icon-set.api.core';
import { BIcon } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { BInput, InputDesign } from 'ui.system.input.vue';
import { BMenu } from 'ui.system.menu.vue';
import { Vue as AlertVue, AlertDesign } from 'ui.system.alert';
import { HeadlineLg, HeadlineSm, TextSm } from 'ui.system.typography.vue';
import { defineComponent, markRaw, type PropType } from 'ui.vue3';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';

import { requiresApplyNavigation } from '../apply-transition';
import { NativeParentSelector, type NativeParentSelectorOptions } from '../native-parent-selector';
import { LocationSaveError, saveLocation } from '../save-service';
import { type ExternalRow, type LocationBootstrap, type LocationDraft, type LocationFields } from '../types';
import { createDraft, errorTab, validateDraft, type FieldErrors } from '../validation';

let nextExternalKey = 0;
let nextMenuId = 0;

export const EditorApp = defineComponent({
	name: 'CrmSettingsLocationDetailsEditor',
	components: { BIcon, BInput, BMenu, Alert: AlertVue.Alert, HeadlineLg, HeadlineSm, TextSm, UiButton },
	props: {
		bootstrap: { type: Object as PropType<LocationBootstrap>, required: true },
		selector: { type: Object as PropType<NativeParentSelectorOptions>, required: true },
	},
	setup(): Object
	{
		return { AirButtonStyle, AlertDesign, ButtonSize, InputDesign, Outline };
	},
	data(): {
		draft: LocationDraft,
		tab: 'parameters' | 'external',
		errors: FieldErrors,
		generalError: string,
		pending: '' | 'save' | 'apply',
		attempted: boolean,
		menu: { kind: 'type' | 'service', key?: string, id: string } | null,
		parentSelector: NativeParentSelector | null,
		}
	{
		const bootstrap = this.bootstrap;

		return {
			draft: createDraft({
				id: bootstrap.id,
				fields: {
					code: String(bootstrap.fields.code ?? ''),
					sort: String(bootstrap.fields.sort ?? '100'),
					parentId: String(bootstrap.fields.parentId ?? ''),
					typeId: String(bootstrap.fields.typeId ?? ''),
					latitude: String(bootstrap.fields.latitude ?? ''),
					longitude: String(bootstrap.fields.longitude ?? ''),
				},
				names: bootstrap.names,
				external: bootstrap.external.map((row) => ({
					id: row.id,
					key: `saved-${row.id}`,
					serviceId: String(row.serviceId),
					xmlId: row.xmlId,
				})),
			}),
			tab: 'parameters',
			errors: {},
			generalError: '',
			pending: '',
			attempted: false,
			menu: null,
			parentSelector: null,
		};
	},
	computed: {
		visibleExternal(): ExternalRow[]
		{
			return this.draft.external.filter((row) => !row.removed);
		},
		selectedTypeTitle(): string
		{
			return this.bootstrap.typeOptions.find((type) => String(type.id) === this.draft.fields.typeId)?.title
				?? this.loc('TYPE_NOT_SELECTED');
		},
		menuOptions(): Object
		{
			const isType = this.menu?.kind === 'type';
			const options = isType
				? [{ id: 0, title: this.loc('TYPE_NOT_SELECTED') }, ...this.bootstrap.typeOptions]
				: this.bootstrap.serviceOptions;
			const bindElement = this.resolveMenuTrigger(isType ? 'typeField' : `service-${this.menu?.key}`);
			const menuId = this.menu?.id ?? '';

			return {
				id: menuId,
				bindElement,
				role: 'listbox',
				items: options.map((option) => ({
					id: String(option.id),
					dataset: { optionId: String(option.id) },
					title: 'title' in option ? option.title : option.code,
					onClick: () => this.handleSelectOption(String(option.id)),
				})),
				closeOnItemClick: true,
				events: {
					onAfterShow: () => {
						this.prepareOptionsListbox(menuId, bindElement);
						this.focusFirstOption(menuId);
					},
					onClose: () => this.closeOptionsListbox(menuId),
					onDestroy: () => this.closeOptionsListbox(menuId),
				},
			};
		},
	},
	mounted(): void
	{
		const host = this.$refs.parentField as HTMLElement;
		if (host)
		{
			this.parentSelector = markRaw(new NativeParentSelector(host, this.selector, (id) => {
				this.draft.fields.parentId = id;
				this.revalidate();
			}));
		}
		this.syncControls();
	},
	updated(): void
	{
		this.syncControls();
	},
	beforeUnmount(): void
	{
		this.parentSelector?.destroy();
	},
	methods: {
		loc(key: string): string
		{
			return Loc.getMessage(`CRM_LOCATION_DETAILS_${key}`) ?? '';
		},
		locWith(key: string, replacements: Record<string, string>): string
		{
			return Loc.getMessage(`CRM_LOCATION_DETAILS_${key}`, replacements) ?? '';
		},
		fieldError(key: string): string
		{
			return this.errors[key] ?? '';
		},
		serviceTitle(serviceId: string): string
		{
			return this.bootstrap.serviceOptions.find((option) => String(option.id) === serviceId)?.code ?? '';
		},
		handleFieldChange(key: keyof LocationFields, value: string): void
		{
			this.draft.fields[key] = value;
			this.revalidate();
		},
		handleNameChange(language: string, field: 'name' | 'shortName', value: string): void
		{
			this.draft.names[language][field] = value;
			this.revalidate();
		},
		handleExternalChange(row: ExternalRow, value: string): void
		{
			const draftRow = this.draft.external.find((item) => item.key === row.key);
			if (draftRow)
			{
				draftRow.xmlId = value;
			}

			this.revalidate();
		},
		revalidate(): void
		{
			if (this.attempted)
			{
				this.errors = validateDraft(this.draft);
			}
		},
		selectTab(tab: 'parameters' | 'external'): void
		{
			this.tab = tab;
			this.menu = null;
		},
		async handleTabKeydown(event: KeyboardEvent): Promise<void>
		{
			const active = (event.target as HTMLElement).closest('[role="tab"]');
			if (!active)
			{
				return;
			}

			let next: 'parameters' | 'external' | null = null;
			switch (event.key)
			{
				case 'ArrowRight':
				case 'ArrowLeft': next = this.tab === 'parameters' ? 'external' : 'parameters'; break;
				case 'Home': next = 'parameters'; break;
				case 'End': next = 'external'; break;
				default: return;
			}
			event.preventDefault();
			this.selectTab(next);
			await this.$nextTick();
			(this.$refs[next === 'parameters' ? 'parametersTab' : 'externalTab'] as HTMLElement)
				?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
		},
		showMenu(kind: 'type' | 'service', key?: string): void
		{
			nextMenuId += 1;
			this.menu = this.menu?.kind === kind && this.menu.key === key
				? null
				: { kind, key, id: `crm-location-details-options-menu-${nextMenuId}` };
		},
		resolveMenuTrigger(ref: string): HTMLButtonElement | null
		{
			const value = this.$refs[ref] as HTMLButtonElement | HTMLButtonElement[] | undefined;

			return (Array.isArray(value) ? value[0] : value) ?? null;
		},
		menuTrigger(): HTMLButtonElement | null
		{
			if (!this.menu)
			{
				return null;
			}

			const ref = this.menu.kind === 'type' ? 'typeField' : `service-${this.menu.key}`;

			return this.resolveMenuTrigger(ref);
		},
		dismissOptionsListbox(): void
		{
			const trigger = this.menuTrigger();
			this.menu = null;
			this.$nextTick(() => trigger?.focus({ preventScroll: true }));
		},
		prepareOptionsListbox(menuId: string, trigger: HTMLElement | null): void
		{
			const container = document.getElementById(menuId);
			trigger?.setAttribute('aria-haspopup', 'listbox');
			const selected = this.menu?.kind === 'type'
				? this.draft.fields.typeId
				: this.draft.external.find((row) => row.key === this.menu?.key)?.serviceId
			;
			for (const option of container?.querySelectorAll<HTMLElement>('.ui-popup-menu-item-action') ?? [])
			{
				option.setAttribute('role', 'option');
				option.setAttribute('aria-selected', String(option.dataset.optionId === selected));
			}

			if (container)
			{
				Event.bind(container, 'keydown', this.handleOptionsKeydown, true);
			}
		},
		focusFirstOption(menuId: string): void
		{
			document.getElementById(menuId)?.querySelector<HTMLElement>('[role="option"]')
				?.focus({ preventScroll: true });
		},
		closeOptionsListbox(menuId: string): void
		{
			const container = document.getElementById(menuId);
			if (container)
			{
				Event.unbind(container, 'keydown', this.handleOptionsKeydown, true);
			}

			if (this.menu?.id === menuId)
			{
				this.menu = null;
			}
		},
		handleOptionsKeydown(event: KeyboardEvent): void
		{
			const container = event.currentTarget as HTMLElement;
			const options = [...(container?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
			if (options.length === 0)
			{
				return;
			}

			const current = options.indexOf(document.activeElement as HTMLElement);
			let next = current;
			switch (event.key)
			{
				case 'ArrowDown': next = (current + 1) % options.length; break;
				case 'ArrowUp': next = (current - 1 + options.length) % options.length; break;
				case 'Home': next = 0; break;
				case 'End': next = options.length - 1; break;
				case 'PageUp': next = 0; break;
				case 'PageDown': next = options.length - 1; break;
				case 'Enter':
				case ' ':
					event.preventDefault();
					event.stopImmediatePropagation();
					options[current]?.click();

					return;
				case 'Escape':
					event.preventDefault();
					event.stopImmediatePropagation();
					this.dismissOptionsListbox();

					return;
				default: return;
			}
			event.preventDefault();
			event.stopImmediatePropagation();
			options[next]?.focus({ preventScroll: true });
		},
		handleSelectOption(value: string): void
		{
			const trigger = this.menuTrigger();
			if (this.menu?.kind === 'type')
			{
				this.draft.fields.typeId = value;
			}
			else if (this.menu?.kind === 'service')
			{
				const row = this.draft.external.find((item) => item.key === this.menu?.key);
				if (row)
				{
					row.serviceId = value;
				}
			}
			this.menu = null;
			this.revalidate();
			this.$nextTick(() => trigger?.focus({ preventScroll: true }));
		},
		addExternal(): void
		{
			if (this.bootstrap.serviceOptions.length === 0)
			{
				return;
			}
			nextExternalKey += 1;
			this.draft.external.push({ key: `new-${nextExternalKey}`, serviceId: '', xmlId: '' });
			this.revalidate();
		},
		async deleteExternal(row: ExternalRow): Promise<void>
		{
			const visible = this.visibleExternal;
			const position = visible.findIndex((item) => item.key === row.key);
			const focusKey = visible[position + 1]?.key ?? visible[position - 1]?.key;
			if (row.id)
			{
				const draftRow = this.draft.external.find((item) => item.key === row.key);
				if (draftRow)
				{
					draftRow.removed = true;
				}
			}
			else
			{
				this.draft.external = this.draft.external.filter((item) => item !== row);
			}
			this.revalidate();
			await this.$nextTick();
			const nextTrigger = [...(this.$el as HTMLElement).querySelectorAll<HTMLButtonElement>(
				'.crm-location-details__select-trigger[data-external-key]',
			)].find((element) => element.dataset.externalKey === focusKey);
			const addButton = (this.$el as HTMLElement).querySelector<HTMLButtonElement>(
				'[data-testid="location-external-add"]',
			);
			(nextTrigger ?? addButton)?.focus({ preventScroll: true });
		},
		syncControls(): void
		{
			for (const wrapper of (this.$el as HTMLElement).querySelectorAll<HTMLElement>('[data-field-key]'))
			{
				const key = wrapper.dataset.fieldKey ?? '';
				const selectTrigger = wrapper.querySelector<HTMLButtonElement>('.crm-location-details__select-trigger');
				const input = wrapper.querySelector<HTMLInputElement>(
					key === 'parentId' ? '.bx-sls input.bx-ui-sls-fake' : 'input, textarea',
				);
				if (input)
				{
					if (selectTrigger)
					{
						input.tabIndex = -1;
						input.setAttribute('aria-hidden', 'true');
						input.removeAttribute('data-testid');
					}
					const label = wrapper.querySelector<HTMLElement>('.ui-system-input-label:not(.--error)')?.textContent?.trim();
					const language = wrapper.closest('.crm-location-details__language')
						?.querySelector<HTMLElement>('.crm-location-details__language-title')?.textContent?.trim();
					if (label)
					{
						input.setAttribute('aria-label', language
							? this.locWith('ARIA_NAME_LANGUAGE', { '#LANGUAGE#': language })
							: label);
					}

					if (key === 'parentId')
					{
						input.id = 'crm-location-parent-input';
					}
					let marker = `location-field-${key.toLowerCase()}`;
					if (key.startsWith('names.'))
					{
						marker = `location-field-name-${key.split('.')[1]}`;
					}
					else if (key.startsWith('external.'))
					{
						marker = key.endsWith('serviceId') ? 'location-external-service' : 'location-external-code';
					}
					else if (key === 'typeId')
					{
						marker = 'location-field-type';
					}

					if (!selectTrigger && key !== 'parentId')
					{
						input.dataset.testid = marker;
					}

					if (!selectTrigger)
					{
						input.setAttribute('aria-invalid', this.errors[key] ? 'true' : 'false');
					}
				}
				selectTrigger?.setAttribute('aria-invalid', this.errors[key] ? 'true' : 'false');
				const error = wrapper.querySelector<HTMLElement>('.ui-system-input-label.--error');
				if (error)
				{
					error.id = `crm-location-error-${key.replaceAll('.', '-')}`;
					(selectTrigger ?? input)?.setAttribute('aria-describedby', error.id);
					error.dataset.testid = key.startsWith('external.')
						? `location-external-${key.endsWith('serviceId') ? 'service' : 'code'}-error`
						: `location-field-${key === 'typeId' ? 'type' : key}-error`
					;
				}
				else
				{
					(selectTrigger ?? input)?.removeAttribute('aria-describedby');
				}
			}

			for (const [tab, ref] of [['parameters', 'parametersTab'], ['external', 'externalTab']])
			{
				const button = (this.$refs[ref] as HTMLElement)?.querySelector<HTMLButtonElement>('button');
				button?.setAttribute('role', 'tab');
				button?.setAttribute('id', `crm-location-tab-${tab}`);
				button?.setAttribute('aria-controls', `crm-location-panel-${tab}`);
				button?.setAttribute('aria-selected', String(this.tab === tab));
				if (button)
				{
					button.tabIndex = this.tab === tab ? 0 : -1;
				}
			}
		},
		async revealFirstError(): Promise<void>
		{
			const fields = Object.keys(this.errors);
			const first = fields.find((field) => errorTab(field) !== this.tab) ?? fields[0];
			if (!first)
			{
				return;
			}
			this.tab = errorTab(first);
			await this.$nextTick();
			const key = first === 'names' ? 'names' : first;
			const wrapper = [...(this.$el as HTMLElement).querySelectorAll<HTMLElement>('[data-field-key]')]
				.find((element) => element.dataset.fieldKey === key)
			;
			wrapper?.scrollIntoView({ block: 'nearest' });
			wrapper?.querySelector<HTMLElement>('.crm-location-details__select-trigger, .bx-ui-sls-fake, input, button')
				?.focus({ preventScroll: true });
		},
		async submit(action: 'save' | 'apply'): Promise<void>
		{
			if (this.pending)
			{
				return;
			}
			this.attempted = true;
			this.errors = validateDraft(this.draft);
			this.generalError = '';
			if (Object.keys(this.errors).length > 0)
			{
				await this.revealFirstError();

				return;
			}

			this.pending = action;
			try
			{
				const navigateAfterApply = requiresApplyNavigation(this.draft);
				const result = await saveLocation(this.draft);
				this.draft.id = result.id;
				this.draft.fields.sort = String(this.draft.fields.sort).trim() || '100';
				const slider = SidePanel.Instance.getSliderByWindow(window);
				slider?.getData().set('changed', true);
				if (action === 'save')
				{
					if (slider)
					{
						slider.close();
					}
					else
					{
						window.location.assign(this.returnUrl());
					}
				}
				else if (navigateAfterApply)
				{
					const url = new URL(result.editUrl, window.location.href);
					if (url.origin === window.location.origin)
					{
						for (const parameter of ['IFRAME', 'IFRAME_TYPE'])
						{
							const value = new URLSearchParams(window.location.search).get(parameter);
							if (value)
							{
								url.searchParams.set(parameter, value);
							}
						}
						window.location.assign(url.toString());
					}
				}
			}
			catch (error)
			{
				if (error instanceof LocationSaveError)
				{
					this.errors = error.fieldErrors;
					this.generalError = error.generalErrors.join(' ') || this.loc('ERROR_SAVE');
					if (Object.keys(this.errors).length > 0)
					{
						await this.revealFirstError();
					}
				}
				else
				{
					this.generalError = this.loc('ERROR_SAVE');
				}
			}
			finally
			{
				this.pending = '';
			}
		},
		returnUrl(): string
		{
			const value = this.bootstrap.urls.returnUrl || this.bootstrap.urls.listUrl;
			const url = new URL(value, window.location.href);

			return url.origin === window.location.origin ? url.toString() : this.bootstrap.urls.listUrl;
		},
		cancel(): void
		{
			if (this.pending)
			{
				return;
			}
			const slider = SidePanel.Instance.getSliderByWindow(window);
			if (slider)
			{
				slider.close();
			}
			else
			{
				window.location.assign(this.returnUrl());
			}
		},
	},
	template: `
		<main class="crm-location-details --ui-context-content-light" data-testid="location-details"
			:data-mode="draft.id ? 'edit' : 'add'">
			<div class="crm-location-details__shell">
				<header class="crm-location-details__header">
					<HeadlineLg tag="h1">{{ loc(draft.id ? 'TITLE_EDIT' : 'TITLE_ADD') }}</HeadlineLg>
				</header>
				<nav class="crm-location-details__tabs" role="tablist" :aria-label="loc('ARIA_TABS')"
					@keydown="handleTabKeydown">
					<span ref="parametersTab"><UiButton :text="loc('TAB_PARAMETERS')" :size="ButtonSize.SMALL"
						:style="tab === 'parameters' ? AirButtonStyle.SELECTION : AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'location-tab-parameters' }" @click="selectTab('parameters')"/></span>
					<span ref="externalTab"><UiButton :text="loc('TAB_EXTERNAL')" :size="ButtonSize.SMALL"
						:style="tab === 'external' ? AirButtonStyle.SELECTION : AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'location-tab-external' }" @click="selectTab('external')"/></span>
				</nav>
				<div class="crm-location-details__card">
					<div class="crm-location-details__content" data-testid="location-details-content">
						<div v-show="tab === 'parameters'" id="crm-location-panel-parameters" role="tabpanel"
							aria-labelledby="crm-location-tab-parameters" tabindex="0">
							<section class="crm-location-details__section">
								<HeadlineSm tag="h2" accent>{{ loc('SECTION_MAIN') }}</HeadlineSm>
								<div class="crm-location-details__grid">
					<BInput :model-value="draft.id ? String(draft.id) : ''"
						:label="loc('FIELD_ID')" :aria-label="loc('FIELD_ID')"
						:design="InputDesign.Disabled" readonly/>
									<div data-field-key="code"><BInput :model-value="draft.fields.code"
										:label="loc('FIELD_CODE')" :error="fieldError('code')" required stretched
										@update:model-value="handleFieldChange('code', $event)"/></div>
									<div data-field-key="sort"><BInput :model-value="draft.fields.sort"
										:label="loc('FIELD_SORT')" :error="fieldError('sort')" stretched
										@update:model-value="handleFieldChange('sort', $event)"/></div>
									<div class="crm-location-details__parent" data-field-key="parentId">
										<label class="ui-system-input-label" for="crm-location-parent-input">
											{{ loc('FIELD_PARENT') }}
										</label>
										<div ref="parentField" class="crm-location-details__parent-native"
											data-testid="location-field-parent"></div>
										<div v-if="fieldError('parentId')" class="ui-system-input-label --error">
											{{ fieldError('parentId') }}
										</div>
									</div>
									<div data-field-key="typeId" class="crm-location-details__select-field">
										<BInput :model-value="selectedTypeTitle" :label="loc('FIELD_TYPE')"
											:error="fieldError('typeId')" required dropdown clickable stretched/>
										<button ref="typeField" type="button" class="crm-location-details__select-trigger"
											data-testid="location-field-type"
											:aria-label="selectedTypeTitle
												? locWith('ARIA_TYPE_VALUE', { '#VALUE#': selectedTypeTitle }) : loc('FIELD_TYPE')"
											aria-haspopup="listbox" :aria-expanded="String(menu?.kind === 'type')"
											:aria-controls="menu?.kind === 'type' ? menu.id : null"
											@click="showMenu('type')"></button>
										<BMenu v-if="menu?.kind === 'type'" :options="menuOptions"/>
									</div>
								</div>
							</section>
							<section class="crm-location-details__section">
								<HeadlineSm tag="h2" accent>{{ loc('SECTION_GEO') }}</HeadlineSm>
								<div class="crm-location-details__grid">
									<div data-field-key="latitude"><BInput :model-value="draft.fields.latitude"
										:label="loc('FIELD_LATITUDE')" :error="fieldError('latitude')" stretched
										@update:model-value="handleFieldChange('latitude', $event)"/></div>
									<div data-field-key="longitude"><BInput :model-value="draft.fields.longitude"
										:label="loc('FIELD_LONGITUDE')" :error="fieldError('longitude')" stretched
										@update:model-value="handleFieldChange('longitude', $event)"/></div>
								</div>
							</section>
							<section class="crm-location-details__section" data-field-key="names"
								aria-labelledby="crm-location-names-title"
								:aria-describedby="fieldError('names') ? 'crm-location-names-description' : null">
								<HeadlineSm id="crm-location-names-title" tag="h2" accent>{{ loc('SECTION_NAMES') }}</HeadlineSm>
								<div v-if="fieldError('names')" id="crm-location-names-description" role="alert"
									class="crm-location-details__names-message crm-location-details__names-alert"
									data-testid="location-field-names-error">
									<BIcon class="crm-location-details__alert-icon" :name="Outline.ALERT" :size="20"
										color="var(--ui-color-accent-main-alert)" aria-hidden="true"/>
									<Alert :design="AlertDesign.tintedAlert" class="crm-location-details__alert">
										<TextSm class="crm-location-details__alert-text">{{ fieldError('names') }}</TextSm>
									</Alert>
								</div>
								<div v-for="language in bootstrap.languages" :key="language.id" class="crm-location-details__language">
									<TextSm tag="div" class="crm-location-details__language-title">{{ language.title }}</TextSm>
									<div class="crm-location-details__grid">
										<div :data-field-key="'names.' + language.id + '.name'"><BInput
											:model-value="draft.names[String(language.id)]?.name || ''" :label="loc('FIELD_NAME')"
											:error="fieldError('names.' + language.id + '.name')" stretched
											@update:model-value="handleNameChange(String(language.id), 'name', $event)"/></div>
						<BInput :model-value="draft.names[String(language.id)]?.shortName || ''"
							:label="loc('FIELD_SHORT_NAME')"
							:aria-label="locWith('ARIA_SHORT_NAME_LANGUAGE', { '#LANGUAGE#': language.title })" stretched
											@update:model-value="handleNameChange(String(language.id), 'shortName', $event)"/>
									</div>
								</div>
							</section>
						</div>
						<div v-show="tab === 'external'" id="crm-location-panel-external" role="tabpanel"
							aria-labelledby="crm-location-tab-external" tabindex="0">
							<section class="crm-location-details__section">
								<HeadlineSm tag="h2" accent>{{ loc('SECTION_EXTERNAL') }}</HeadlineSm>
								<TextSm v-if="visibleExternal.length === 0" tag="p" class="crm-location-details__empty">
									{{ loc(bootstrap.serviceOptions.length ? 'EXTERNAL_EMPTY' : 'EXTERNAL_UNAVAILABLE') }}
								</TextSm>
								<div v-for="row in visibleExternal" :key="row.key" class="crm-location-details__external-row"
									data-testid="location-external-row">
									<div :data-field-key="'external.' + row.key + '.serviceId'"
										class="crm-location-details__select-field">
										<BInput :model-value="serviceTitle(row.serviceId)" :label="loc('FIELD_SERVICE')"
											:error="fieldError('external.' + row.key + '.serviceId')" clickable dropdown stretched/>
										<button :ref="'service-' + row.key" type="button"
											class="crm-location-details__select-trigger" :data-external-key="row.key"
											data-testid="location-external-service"
											:aria-label="serviceTitle(row.serviceId)
												? locWith('ARIA_SERVICE_VALUE', { '#VALUE#': serviceTitle(row.serviceId) })
												: loc('FIELD_SERVICE')"
											aria-haspopup="listbox"
											:aria-expanded="String(menu?.kind === 'service' && menu.key === row.key)"
											:aria-controls="menu?.kind === 'service' && menu.key === row.key ? menu.id : null"
											@click="showMenu('service', row.key)"></button>
										<BMenu v-if="menu?.kind === 'service' && menu.key === row.key"
											:options="menuOptions"/></div>
									<div :data-field-key="'external.' + row.key + '.xmlId'"><BInput
										:model-value="row.xmlId" :label="loc('FIELD_EXTERNAL_CODE')"
										:error="fieldError('external.' + row.key + '.xmlId')" stretched
										@update:model-value="handleExternalChange(row, $event)"/></div>
									<UiButton :text="loc('DELETE')" :left-icon="Outline.TRASHCAN" :size="ButtonSize.SMALL"
										:style="AirButtonStyle.PLAIN_NO_ACCENT" :dataset="{ testid: 'location-external-delete' }"
										@click="deleteExternal(row)"/>
								</div>
								<UiButton :text="loc('ADD')" :left-icon="Outline.PLUS_M"
									:style="AirButtonStyle.OUTLINE_ACCENT_2" :disabled="bootstrap.serviceOptions.length === 0"
									:dataset="{ testid: 'location-external-add' }" @click="addExternal"/>
							</section>
						</div>
					</div>
				</div>
			</div>
			<footer class="crm-location-details__footer">
				<div class="crm-location-details__actions">
					<UiButton :text="loc('SAVE')" :style="AirButtonStyle.FILLED" :loading="pending === 'save'"
						:disabled="Boolean(pending)" :dataset="{ testid: 'location-action-save' }" @click="submit('save')"/>
					<UiButton :text="loc('CANCEL')" :style="AirButtonStyle.PLAIN_NO_ACCENT" :disabled="Boolean(pending)"
						:dataset="{ testid: 'location-action-cancel' }" @click="cancel"/>
				</div>
				<div class="crm-location-details__footer-right">
					<TextSm v-if="generalError" tag="div" class="crm-location-details__error"
						role="alert" data-testid="location-details-error">{{ generalError }}</TextSm>
					<UiButton :text="loc('APPLY')" :style="AirButtonStyle.OUTLINE_ACCENT_2"
						:loading="pending === 'apply'" :disabled="Boolean(pending)"
						:dataset="{ testid: 'location-action-apply' }" @click="submit('apply')"/>
				</div>
			</footer>
		</main>
	`,
});
