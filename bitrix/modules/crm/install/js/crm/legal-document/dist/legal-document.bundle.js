/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core_events, main_core, ui_vue3, main_sidepanel, ui_system_typography_vue, ui_vue3_components_button, ui_system_input_vue, ui_system_checkbox, main_date, ui_stepprocessing, ui_buttons, ui_dialogs_messagebox) {
	'use strict';

	const PUBLISHED_LOCKED_FIELDS = new Set(['type', 'provider', 'text', 'html', 'label', 'url', 'templateFields', 'languageId', 'expiryRule', 'validFrom', 'validTo', 'expiryPeriodUnit', 'expiryPeriodAmount', 'expiryDate']);
	const FIELD_ALIASES = {
		responsibleId: 'responsible',
		expiryRule: 'expiry-kind',
		expiryPeriodUnit: 'expiry-unit',
		expiryPeriodAmount: 'expiry-amount',
		documentId: 'id'
	};
	const DocumentFields = ui_vue3.defineComponent({
		name: 'CrmLegalDocumentFields',
		components: {
			BInput: ui_system_input_vue.BInput,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			schema: {
				type: Object,
				required: true
			},
			draft: {
				type: Object,
				required: true
			},
			errors: {
				type: Object,
				required: true
			},
			versionLocked: {
				type: Boolean,
				default: false
			},
			editable: {
				type: Boolean,
				default: true
			},
			idPrefix: {
				type: String,
				default: 'crm-legal-document'
			}
		},
		emits: ['change'],
		computed: {
			visibleKeys() {
				return Object.keys(this.schema).filter(key => {
					const dependency = this.schema[key].dependency;
					return !dependency || this.draft[dependency.field] === dependency.value;
				});
			}
		},
		mounted() {
			this.syncAria();
		},
		updated() {
			this.syncAria();
		},
		methods: {
			fieldName(key) {
				return FIELD_ALIASES[key] ?? key.replaceAll(/([A-Z])/g, '-$1').toLowerCase();
			},
			controlMarker(key) {
				return key === 'versionId' ? 'crm-legal-version-id' : `${this.idPrefix}-${this.fieldName(key)}`;
			},
			definition(key) {
				return this.schema[key];
			},
			label(key) {
				if (key === 'expiryPeriodAmount') {
					const unit = String(this.draft.expiryPeriodUnit ?? 'days').toUpperCase();
					return main_core.Loc.getMessage(`CRM_LEGAL_DOCUMENT_FIELD_PERIOD_${unit}`) || key;
				}
				const messageKey = `CRM_LEGAL_DOCUMENT_FIELD_${key.replaceAll(/([A-Z])/g, '_$1').toUpperCase()}`;
				return main_core.Loc.getMessage(messageKey) || key;
			},
			optionLabel(key, option) {
				const field = (key ?? '').replaceAll(/([A-Z])/g, '_$1').toUpperCase();
				const suffix = `${field}_${option.toUpperCase()}`;
				return main_core.Loc.getMessage(`CRM_LEGAL_DOCUMENT_OPTION_${suffix}`) || '—';
			},
			formatValue(key) {
				const value = this.draft[key] ?? this.schema[key].default;
				if (Array.isArray(value)) {
					return value.join(', ');
				}
				if (main_core.Type.isPlainObject(value)) {
					return JSON.stringify(value);
				}
				return value === null || value === undefined ? '' : String(value);
			},
			isReadonly(key) {
				return !this.editable || this.schema[key].readonly || this.versionLocked && PUBLISHED_LOCKED_FIELDS.has(key);
			},
			isRequired(key) {
				return this.schema[key].required;
			},
			handleInput(key, value) {
				let result = value;
				if (key === 'tags') {
					result = value.split(',').map(tag => tag.trim()).filter(Boolean);
				} else if (key === 'templateFields') {
					try {
						result = JSON.parse(value);
					} catch {
						result = value;
					}
				} else if (this.schema[key].type === 'integer' && value !== '') {
					result = Number(value);
				}
				this.$emit('change', {
					field: key,
					value: result
				});
			},
			handleBoolean(key, event) {
				this.$emit('change', {
					field: key,
					value: event.target.checked
				});
			},
			focusFirstError() {
				const key = this.visibleKeys.find(field => Boolean(this.errors[field]));
				if (key) {
					this.$el.querySelector(`[data-field-key="${key}"] input, [data-field-key="${key}"] textarea, ` + `[data-field-key="${key}"] select`)?.focus();
				}
			},
			syncAria() {
				for (const wrapper of this.$el.querySelectorAll('[data-field-key]')) {
					const key = wrapper.getAttribute('data-field-key');
					const input = wrapper.querySelector('input, textarea, select');
					if (!key || !input) {
						continue;
					}
					input.setAttribute('data-testid', this.controlMarker(key));
					if (this.errors[key]) {
						input.setAttribute('aria-describedby', `${this.idPrefix}-error-${key}`);
						input.setAttribute('aria-invalid', 'true');
					} else {
						input.removeAttribute('aria-describedby');
						input.removeAttribute('aria-invalid');
					}
					input.setAttribute('aria-required', this.isRequired(key) ? 'true' : 'false');
				}
			}
		},
		template: `
		<div class="crm-legal-document-fields">
			<div
				v-for="key in visibleKeys"
				:key="key"
				class="crm-legal-document-fields__field"
				:data-field-key="key"
				:data-testid="idPrefix + '-field-' + fieldName(key)"
				:data-required="isRequired(key)"
			>
				<template v-if="definition(key).options?.length">
					<TextSm :for="idPrefix + '-control-' + key" tag="label">{{ label(key) }}</TextSm>
					<TextSm tag="select" class="crm-legal-document-fields__select"
						:id="idPrefix + '-control-' + key"
						:value="formatValue(key)"
						:disabled="isReadonly(key)"
						:required="isRequired(key)"
						@change="handleInput(key, $event.target.value)">
						<option v-for="option in definition(key).options" :key="option" :value="option">
							{{ optionLabel(key, option) }}
						</option>
					</TextSm>
				</template>
				<template v-else-if="definition(key).readonly">
					<TextSm tag="label">{{ label(key) }}</TextSm>
					<TextSm tag="div" :data-testid="controlMarker(key)">{{ formatValue(key) }}</TextSm>
				</template>
				<label v-else-if="definition(key).type === 'boolean'">
					<input
						type="checkbox"
						:checked="Boolean(draft[key] ?? definition(key).default)"
						:disabled="isReadonly(key)"
						@change="handleBoolean(key, $event)"
					/>
					{{ label(key) }}
				</label>
				<BInput
					v-else
					:model-value="formatValue(key)"
					:label="label(key)"
					:aria-label="label(key)"
					:required="isRequired(key)"
					:readonly="isReadonly(key)"
					:rows-quantity="['text', 'html', 'templateFields'].includes(key) ? 4 : 1"
					:type="definition(key).type === 'date' ? 'date' : 'text'"
					@update:model-value="handleInput(key, $event)"
				/>
				<TextSm
					v-if="errors[key]"
					:id="idPrefix + '-error-' + key"
					:data-testid="idPrefix + '-' + fieldName(key) + '-error'"
					tag="div"
					role="status"
					class="crm-legal-document-fields__error"
				>{{ errors[key] }}</TextSm>
			</div>
		</div>
	`
	});

	const VersionActions = ui_vue3.defineComponent({
		name: 'CrmLegalDocumentVersionActions',
		components: {
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			status: {
				type: String,
				required: true
			},
			canPublish: {
				type: Boolean,
				default: false
			},
			canArchive: {
				type: Boolean,
				default: false
			},
			canEdit: {
				type: Boolean,
				default: false
			},
			loading: {
				type: Boolean,
				default: false
			}
		},
		emits: ['publish', 'archive-version', 'new-draft'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle
			};
		},
		methods: {
			loc(key) {
				return main_core.Loc.getMessage(key) || key;
			}
		},
		template: `
		<div class="crm-legal-document-version-actions" role="group"
			:aria-label="loc('CRM_LEGAL_DOCUMENT_VERSION_ACTIONS_ARIA')">
			<div v-if="status === 'draft' && canPublish" data-testid="crm-legal-document-publish">
				<UiButton
					:text="loc('CRM_LEGAL_DOCUMENT_PUBLISH')"
					:style="AirButtonStyle.FILLED"
					:disabled="loading"
					@click="$emit('publish')"
				/>
			</div>
			<div v-if="status === 'published' && canEdit" data-testid="crm-legal-document-new-draft">
				<UiButton
					:text="loc('CRM_LEGAL_DOCUMENT_NEW_VERSION')"
					:dataset="{ testid: 'crm-legal-document-new-version' }"
					:style="AirButtonStyle.PLAIN"
					:disabled="loading"
					@click="$emit('new-draft')"
				/>
			</div>
			<div v-if="status === 'published' && canArchive" data-testid="crm-legal-document-archive-version">
				<UiButton
					:text="loc('CRM_LEGAL_DOCUMENT_ARCHIVE_VERSION')"
					:style="AirButtonStyle.TINTED_ALERT"
					:disabled="loading"
					@click="$emit('archive-version')"
				/>
			</div>
		</div>
	`
	});

	const DocumentCard = ui_vue3.defineComponent({
		name: 'CrmLegalDocumentCard',
		components: {
			DocumentFields,
			VersionActions,
			UiButton: ui_vue3_components_button.Button,
			TextSm: ui_system_typography_vue.TextSm,
			HeadlineMd: ui_system_typography_vue.HeadlineMd
		},
		props: {
			view: {
				type: Object,
				required: true
			}
		},
		emits: ['change', 'save', 'publish', 'archive-version', 'new-draft', 'reload', 'close', 'open-version'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle
			};
		},
		watch: {
			'view.snapshot.errors': {
				async handler(errors) {
					if (Object.keys(errors).length > 0) {
						await ui_vue3.nextTick();
						this.$refs.fields?.focusFirstError();
					}
				},
				deep: true
			}
		},
		methods: {
			loc(key) {
				return main_core.Loc.getMessage(key) || key;
			}
		},
		template: `
		<div class="crm-legal-document-card" data-testid="crm-legal-document-card">
			<HeadlineMd>{{ loc('CRM_LEGAL_DOCUMENT_CARD_TITLE') }}</HeadlineMd>
			<TextSm v-if="view.message" role="status">{{ view.message }}</TextSm>
			<TextSm v-if="view.snapshot.error" role="alert"
				:aria-label="loc('CRM_LEGAL_DOCUMENT_SAVE_ERROR_ARIA')">
				{{ view.snapshot.error }}
			</TextSm>
			<div v-if="view.snapshot.error" data-testid="crm-legal-document-reload">
				<UiButton
					:text="loc('CRM_LEGAL_DOCUMENT_RELOAD')"
					:style="AirButtonStyle.PLAIN"
					@click="$emit('reload')"
				/>
			</div>
			<div v-if="view.versions?.length" class="crm-legal-document-version-actions" role="group"
				:aria-label="loc('CRM_LEGAL_DOCUMENT_VERSION_ACTIONS_ARIA')">
				<UiButton v-for="version in view.versions" :key="version.id"
					:dataset="{ testid: 'crm-legal-document-version-' + version.id }"
					:text="loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_NUMBER') + ': ' + version.number
						+ ' · ' + loc('CRM_LEGAL_DOCUMENT_STATUS_' + version.state.toUpperCase())"
					:style="AirButtonStyle.PLAIN" :disabled="view.snapshot.loading"
					@click="$emit('open-version', version.id)" />
			</div>
			<DocumentFields
				ref="fields"
				:schema="view.schema"
				:draft="view.snapshot.draft"
				:errors="view.snapshot.errors"
				:version-locked="view.status !== 'draft'"
				:editable="view.capabilities.canEdit"
				@change="$emit('change', $event)"
			/>
			<VersionActions
				:status="view.status"
				:can-publish="view.capabilities.canPublish"
				:can-archive="view.capabilities.canArchive"
				:can-edit="view.capabilities.canEdit"
				:loading="view.snapshot.loading"
				@publish="$emit('publish')"
				@archive-version="$emit('archive-version')"
				@new-draft="$emit('new-draft')"
			/>
			<div class="crm-legal-document-card__footer">
				<div v-if="view.capabilities.canEdit" data-testid="crm-legal-document-save">
					<UiButton
						:text="loc(view.snapshot.documentId === null
							? 'CRM_LEGAL_DOCUMENT_CREATE'
							: 'CRM_LEGAL_DOCUMENT_SAVE')"
						:style="AirButtonStyle.FILLED"
						:disabled="view.snapshot.loading"
						@click="$emit('save')"
					/>
				</div>
				<div data-testid="crm-legal-document-close">
					<UiButton
						:text="loc('CRM_LEGAL_DOCUMENT_CLOSE')"
						:style="AirButtonStyle.PLAIN"
						@click="$emit('close')"
					/>
				</div>
			</div>
		</div>
	`
	});

	const Catalog = ui_vue3.defineComponent({
		name: 'CrmLegalDocumentCatalog',
		components: {
			UiButton: ui_vue3_components_button.Button,
			BInput: ui_system_input_vue.BInput,
			Checkbox: ui_system_checkbox.Vue.Checkbox
		},
		props: {
			view: {
				type: Object,
				required: true
			},
			checkedDocumentIds: {
				type: Array,
				default: () => []
			},
			exportEnabled: {
				type: Boolean,
				default: false
			}
		},
		emits: ['search', 'create', 'edit', 'retry', 'next-page', 'checked-document-ids'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle
			};
		},
		data() {
			return {
				localFilters: {
					...this.view.filters
				}
			};
		},
		mounted() {
			this.$el.querySelector('input')?.setAttribute('data-testid', 'crm-legal-catalog-search');
		},
		methods: {
			loc(key) {
				return main_core.Loc.getMessage(key) || key;
			},
			handleQuery(value) {
				this.localFilters = {
					...this.localFilters,
					query: [...value].slice(0, 255).join('')
				};
			},
			search() {
				this.$emit('search', {
					...this.localFilters
				});
			},
			openRow(row, event) {
				if (event.target instanceof Element && !event.target.closest('a, button')) {
					this.$emit('edit', row.documentId);
				}
			},
			checkDocument(documentId, checked) {
				const ids = this.checkedDocumentIds.filter(id => id !== documentId);
				if (checked && Number.isSafeInteger(documentId) && documentId > 0 && documentId <= 2_147_483_647) {
					ids.push(documentId);
				}
				this.$emit('checked-document-ids', ids);
			},
			statusLabel(status) {
				return this.loc(`CRM_LEGAL_DOCUMENT_STATUS_${status.toUpperCase()}`);
			},
			safeFormsUrl(row) {
				if (!row.formsUrl || row.permittedFormsCount <= 0) {
					return null;
				}
				try {
					const url = new URL(row.formsUrl, window.location.origin);
					return url.origin === window.location.origin && /^https?:$/.test(url.protocol) ? url.href : null;
				} catch {
					return null;
				}
			}
		},
		template: `
		<section class="crm-legal-document-catalog" data-testid="crm-legal-catalog"
			:aria-label="loc('CRM_LEGAL_DOCUMENT_CATALOG_TITLE')">
			<header class="crm-legal-document-catalog__header">
				<h2>{{ loc('CRM_LEGAL_DOCUMENT_CATALOG_TITLE') }}</h2>
				<div data-testid="catalog-create">
					<UiButton :text="loc('CRM_LEGAL_DOCUMENT_CREATE')"
						:dataset="{ testid: 'crm-legal-catalog-create-document' }"
						:style="AirButtonStyle.FILLED" @click="$emit('create')" />
				</div>
			</header>
			<div class="crm-legal-document-catalog__filters" @keydown.enter.prevent="search">
				<BInput :model-value="localFilters.query ?? ''" :label="loc('CRM_LEGAL_DOCUMENT_SEARCH')"
					:aria-label="loc('CRM_LEGAL_DOCUMENT_SEARCH')" with-search @update:model-value="handleQuery" />
				<UiButton :text="loc('CRM_LEGAL_DOCUMENT_SEARCH')" :style="AirButtonStyle.PLAIN" @click="search" />
			</div>
			<p v-if="view.loading" role="status">{{ loc('CRM_LEGAL_DOCUMENT_LOADING') }}</p>
			<div v-else-if="view.error" role="alert">
				{{ view.error }}
				<UiButton :text="loc('CRM_LEGAL_DOCUMENT_RELOAD')" :style="AirButtonStyle.PLAIN"
					@click="$emit('retry')" />
			</div>
			<p v-else-if="view.rows.length === 0" role="status">{{ loc('CRM_LEGAL_DOCUMENT_EMPTY') }}</p>
			<div v-else class="crm-legal-document-catalog__table-wrap" tabindex="0">
				<table>
					<thead><tr>
						<th v-if="exportEnabled" scope="col">{{ loc('CRM_LEGAL_DOCUMENT_EXPORT_SELECTED') }}</th>
						<th scope="col" data-export-field="name">{{ loc('CRM_LEGAL_DOCUMENT_FIELD_NAME') }}</th>
						<th scope="col" data-export-field="documentId" data-testid="crm-legal-catalog-column-document-id">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_DOCUMENT_ID') }}</th>
						<th scope="col" data-export-field="versionId" data-testid="crm-legal-catalog-column-version-id">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_ID') }}</th>
						<th scope="col" data-export-field="versionNumber" data-testid="crm-legal-catalog-column-version-number">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_NUMBER') }}</th>
						<th scope="col" data-export-field="status" data-testid="crm-legal-catalog-column-status">
							{{ loc('CRM_LEGAL_DOCUMENT_STATUS') }}</th>
						<th scope="col" data-export-field="currentVersionId" data-testid="crm-legal-catalog-column-current-version">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_CURRENT_VERSION_ID') }}</th>
						<th scope="col" data-export-field="responsibleId">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_RESPONSIBLE_ID') }}</th>
						<th scope="col" data-export-field="tags">{{ loc('CRM_LEGAL_DOCUMENT_FIELD_TAGS') }}</th>
						<th scope="col" data-export-field="permittedFormsCount" data-testid="crm-legal-catalog-column-forms">
							{{ loc('CRM_LEGAL_DOCUMENT_IN_FORMS') }}</th>
					</tr></thead>
					<tbody><tr v-for="row in view.rows" :key="row.documentId"
						:data-testid="'crm-legal-catalog-row-' + row.documentId" @click="openRow(row, $event)">
						<td v-if="exportEnabled" @click.stop>
							<Checkbox :model-value="checkedDocumentIds.includes(row.documentId)"
								:aria-label="loc('CRM_LEGAL_DOCUMENT_CATALOG_ARIA_CHECK_DOCUMENT')
									.replace('#ID#', String(row.documentId))"
								@update:model-value="checkDocument(row.documentId, $event)" />
						</td>
						<td><UiButton :text="row.name" :style="AirButtonStyle.PLAIN"
							:dataset="{ testid: 'crm-legal-catalog-document-' + row.documentId }"
							@click="$emit('edit', row.documentId)" /></td>
						<td>{{ row.documentId }}</td>
						<td>{{ row.versionId ?? '—' }}</td>
						<td>{{ row.versionNumber ?? '—' }}</td>
						<td>{{ statusLabel(row.status) }}</td>
						<td>{{ row.currentVersionId ?? '—' }}</td>
						<td>{{ row.responsible }}</td>
						<td>{{ row.tags.join(', ') }}</td>
						<td>
							<a v-if="safeFormsUrl(row)"
								:data-testid="'crm-legal-catalog-forms-' + row.documentId" :href="safeFormsUrl(row)">
								{{ row.permittedFormsCount }}
							</a>
							<span v-else :data-testid="'crm-legal-catalog-forms-' + row.documentId">
								{{ row.permittedFormsCount }}
							</span>
						</td>
					</tr></tbody>
				</table>
				<UiButton v-if="view.nextCursor !== null" :text="loc('CRM_LEGAL_DOCUMENT_NEXT_PAGE')"
					:dataset="{ testid: 'crm-legal-catalog-next-page' }"
					:style="AirButtonStyle.PLAIN" :disabled="view.loading" @click="$emit('next-page')" />
			</div>
		</section>
	`
	});

	const UsageHistory = ui_vue3.defineComponent({
		name: 'CrmLegalDocumentUsageHistory',
		components: {
			TextSm: ui_system_typography_vue.TextSm,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			items: {
				type: Array,
				required: true
			},
			cardUrl: {
				type: String,
				default: '/crm/webform/?legal_document=card'
			},
			openCard: {
				type: Function,
				default: null
			},
			nextCursor: {
				type: Number,
				default: null
			}
		},
		emits: ['next-page'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle
			};
		},
		computed: {
			forms() {
				const grouped = new Map();
				for (const item of this.items) {
					const formId = item.formId ?? item.sourceId;
					const intervals = grouped.get(formId) ?? [];
					intervals.push(item);
					grouped.set(formId, intervals);
				}
				return [...grouped].map(([formId, items]) => {
					const intervals = [...items].sort((first, second) => {
						return Date.parse(first.startedAt) - Date.parse(second.startedAt) || (first.revision ?? 0) - (second.revision ?? 0);
					});
					const current = [...intervals].reverse().find(item => item.endedAt === null) ?? intervals[intervals.length - 1];
					return {
						formId,
						current,
						intervals
					};
				});
			}
		},
		methods: {
			loc(key, replacements) {
				return main_core.Loc.getMessage(key, replacements) || key;
			},
			formatDate(value) {
				const timestamp = Date.parse(value);
				if (Number.isNaN(timestamp)) {
					return value;
				}
				return main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('FORMAT_DATETIME'), Math.floor(timestamp / 1000));
			},
			versionUrl(item) {
				if (!this.cardUrl || ![item.documentId, item.versionId].every(id => Number.isInteger(id) && id > 0 && id <= 2_147_483_647)) {
					return null;
				}
				try {
					const url = new URL(this.cardUrl, window.location.origin);
					if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) {
						return null;
					}
					url.searchParams.set('legal_document', 'card');
					url.searchParams.set('documentId', String(item.documentId));
					url.searchParams.set('versionId', String(item.versionId));
					return `${url.pathname}${url.search}${url.hash}`;
				} catch {
					return null;
				}
			},
			handleVersionClick(event, item) {
				if (!this.openCard || !this.versionUrl(item) || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
					return;
				}
				event.preventDefault();
				this.openCard({
					documentId: item.documentId,
					versionId: item.versionId
				});
			},
			safeSourceUrl(item) {
				if (item.sourceStatus === 'deleted' || !item.sourceUrl) {
					return null;
				}
				try {
					const url = new URL(item.sourceUrl, window.location.origin);
					return url.origin === window.location.origin && /^https?:$/.test(url.protocol) ? url.href : null;
				} catch {
					return null;
				}
			}
		},
		template: `
		<section class="crm-legal-document-history" data-testid="crm-legal-document-usage"
			:aria-label="loc('CRM_LEGAL_DOCUMENT_HISTORY_ARIA')">
			<HeadlineXs>{{ loc('CRM_LEGAL_DOCUMENT_HISTORY_TITLE') }}</HeadlineXs>
			<TextSm v-if="items.length === 0" tag="p">{{ loc('CRM_LEGAL_DOCUMENT_HISTORY_EMPTY') }}</TextSm>
			<ul v-else>
				<li v-for="form in forms" :key="form.formId" :data-testid="'crm-legal-usage-form-' + form.formId">
					<TextSm v-if="safeSourceUrl(form.current)" tag="a" :href="safeSourceUrl(form.current)">
						{{ form.current.sourceName }}
					</TextSm>
					<TextSm v-else>{{ form.current.sourceName }}</TextSm>
					<TextSm> #{{ form.formId }} </TextSm>
					<TextSm v-if="form.current.sourceStatus !== 'active'">
						{{ loc('CRM_LEGAL_DOCUMENT_FACT_FORM_' + form.current.sourceStatus.toUpperCase(),
							{ '#ID#': String(form.formId) }) }}
					</TextSm>
					<TextSm :data-testid="'crm-legal-usage-current-version-' + form.formId"
						:tag="versionUrl(form.current) ? 'a' : 'span'" :href="versionUrl(form.current)"
						@click="handleVersionClick($event, form.current)">
						{{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_NUMBER') }}:
						{{ form.current.versionNumber ?? form.current.versionId }}
					</TextSm>
					<ul>
						<li v-for="(item, index) in form.intervals" :key="item.versionId + '-' + index">
							<TextSm>{{ loc(item.endedAt === null
								? 'CRM_LEGAL_DOCUMENT_HISTORY_CURRENT'
								: 'CRM_LEGAL_DOCUMENT_HISTORY_HISTORICAL') }}</TextSm>
							<TextSm :tag="versionUrl(item) ? 'a' : 'span'" :href="versionUrl(item)"
								@click="handleVersionClick($event, item)">
								{{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_ID') }}: {{ item.versionId }}
							</TextSm>
							<TextSm tag="time" :datetime="item.startedAt">{{ formatDate(item.startedAt) }}</TextSm>
							<TextSm v-if="item.endedAt" tag="time" :datetime="item.endedAt">
								{{ formatDate(item.endedAt) }}
							</TextSm>
							<TextSm>{{ item.snapshot }}</TextSm>
						</li>
					</ul>
				</li>
			</ul>
			<UiButton v-if="nextCursor !== null" :text="loc('CRM_LEGAL_DOCUMENT_NEXT_PAGE')"
				:dataset="{ testid: 'crm-legal-usage-next-page' }" :style="AirButtonStyle.PLAIN"
				@click="$emit('next-page')" />
		</section>
	`
	});

	const FactCard = ui_vue3.defineComponent({
		name: 'CrmLegalDocumentFactCard',
		components: {
			HeadlineMd: ui_system_typography_vue.HeadlineMd,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			record: {
				type: Object,
				required: true
			},
			busy: {
				type: Boolean,
				default: false
			}
		},
		emits: ['revoke'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle
			};
		},
		computed: {
			subjectLabel() {
				return this.loc(`SUBJECT_${this.record.subject.typeId}`, {
					'#ID#': String(this.record.subject.id)
				});
			},
			sourceLabel() {
				const source = this.record.source;
				if (source.state === 'deleted' || source.state === 'inactive') {
					return this.loc(source.state === 'deleted' ? 'FORM_DELETED' : 'FORM_ARCHIVED', {
						'#ID#': String(source.formId)
					});
				}
				return `${source.name} · ${source.formId}`;
			},
			summary() {
				const record = this.record;
				return [{
					key: 'ID',
					value: record.id
				}, {
					key: 'SUBJECT',
					value: this.subjectLabel,
					url: record.subject.url
				}, {
					key: 'DOCUMENT',
					value: record.document.name,
					url: record.document.url
				}, {
					key: 'VERSION',
					value: this.loc('VERSION_NUMBER', {
						'#NUMBER#': String(record.version.number)
					}),
					url: record.version.url
				}, {
					key: 'CONTEXT',
					value: this.loc('CRM_FORM')
				}, {
					key: 'RECEIVED',
					value: this.date(record.acceptedAt)
				}, {
					key: 'EXPIRES',
					value: this.date(record.expiresAt)
				}, {
					key: 'STATUS',
					value: this.loc(record.status.toUpperCase())
				}, {
					key: 'SOURCE',
					value: this.sourceLabel,
					url: record.source.state === 'deleted' ? undefined : record.source.url
				}];
			},
			technical() {
				const record = this.record;
				return [{
					key: 'CONTENT_HASH',
					value: record.contentHash
				}, {
					key: 'TEXT_HASH',
					value: record.textHash
				}, {
					key: 'TIMEZONE',
					value: record.timezone
				}, {
					key: 'EXPIRY_RULE',
					value: JSON.stringify(record.expiryRule)
				}, {
					key: 'PRESENTED',
					value: this.date(record.presentedAt)
				}, {
					key: 'DOCUMENT_ID',
					value: record.documentId
				}, {
					key: 'VERSION_ID',
					value: record.versionId
				}, {
					key: 'FORM_ID',
					value: record.formId
				}, {
					key: 'SUBMISSION_ID',
					value: record.submissionId
				}, {
					key: 'SOURCE_ID',
					value: record.source.id
				}, {
					key: 'LANGUAGE',
					value: record.languageId
				}, {
					key: 'ORIGINAL_SUBJECT',
					value: this.reference(record.originalSubject)
				}, {
					key: 'ORIGINAL_BINDINGS',
					value: record.originalBindings.map(value => this.reference(value)).join(', ') || '—'
				}, {
					key: 'RESULT_ID',
					value: record.resultId ?? '—'
				}, {
					key: 'ACTIVITY_ID',
					value: record.activityId ?? '—'
				}];
			},
			substitutions() {
				return JSON.stringify(this.record.substitutions, null, 2);
			}
		},
		methods: {
			loc(key, replacements) {
				return main_core.Loc.getMessage(`CRM_LEGAL_DOCUMENT_FACT_${key}`, replacements) ?? '';
			},
			date(value, calendar = false) {
				return value === null ? '—' : main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat(calendar ? 'FORMAT_DATE' : 'FORMAT_DATETIME'), Math.floor(Date.parse(value) / 1000));
			},
			reference(value) {
				return this.loc(`SUBJECT_${value.typeId}`, {
					'#ID#': String(value.id)
				});
			},
			safeUrl(url) {
				return url && url.startsWith('/') && !url.startsWith('//') && !url.includes('\\') && ![...url].some(character => (character.codePointAt(0) ?? 0) <= 32) ? url : null;
			}
		},
		template: `
		<section :aria-label="loc('ARIA_FACT_DETAILS')">
			<HeadlineMd tag="h2">{{ loc('TITLE') }}</HeadlineMd>
			<UiButton v-if="record.canRevoke" :text="loc('REVOKE')" :disabled="busy"
				:style="AirButtonStyle.TINTED_ALERT" @click="$emit('revoke')" />
			<dl>
				<template v-for="field in summary" :key="field.key">
					<TextSm tag="dt">{{ loc(field.key) }}</TextSm>
					<TextSm tag="dd" wrap="break-words">
						<a v-if="safeUrl(field.url)" :href="safeUrl(field.url)">{{ field.value }}</a>
						<template v-else>{{ field.value }}</template>
					</TextSm>
				</template>
			</dl>
			<HeadlineXs tag="h3">{{ loc('EVIDENCE') }}</HeadlineXs>
			<dl>
				<TextSm tag="dt">{{ loc('TEXT') }}</TextSm>
				<TextSm tag="dd">
					<TextSm
						class="crm-legal-document-fact__evidence"
						tag="pre"
						wrap="break-words"
					>{{ record.effectiveText }}</TextSm>
				</TextSm>
				<TextSm tag="dt">{{ loc('LABEL') }}</TextSm>
				<TextSm tag="dd">
					<TextSm
						class="crm-legal-document-fact__evidence"
						tag="pre"
						wrap="break-words"
					>{{ record.effectiveLabel }}</TextSm>
				</TextSm>
				<TextSm tag="dt">{{ loc('SUBSTITUTIONS') }}</TextSm>
				<TextSm tag="dd">
					<TextSm
						class="crm-legal-document-fact__evidence"
						tag="pre"
						wrap="break-words"
					>{{ substitutions }}</TextSm>
				</TextSm>
			</dl>
			<HeadlineXs tag="h3">{{ loc('TECHNICAL') }}</HeadlineXs>
			<dl>
				<template v-for="field in technical" :key="field.key">
					<TextSm tag="dt">{{ loc(field.key) }}</TextSm>
					<TextSm tag="dd" wrap="break-all">{{ field.value }}</TextSm>
				</template>
			</dl>
			<template v-if="record.revokedAt !== null">
				<HeadlineXs tag="h3">{{ loc('REVOKE_DETAILS') }}</HeadlineXs>
				<dl>
					<TextSm tag="dt">{{ loc('REVOKED_BY') }}</TextSm>
					<TextSm tag="dd">{{ record.revokedBy ?? '—' }}</TextSm>
					<TextSm tag="dt">{{ loc('REVOKED_AT') }}</TextSm>
					<TextSm tag="dd">{{ date(record.revokedAt, true) }}</TextSm>
				</dl>
			</template>
			<HeadlineXs tag="h3">{{ loc('EVENTS') }}</HeadlineXs>
			<ol v-if="record.events.length > 0">
				<li v-for="event in record.events" :key="event.id">
					<dl>
						<TextSm tag="dt">{{ loc('EVENT_ID') }}</TextSm>
						<TextSm tag="dd">{{ event.id }}</TextSm>
						<TextSm tag="dt">{{ loc('EVENT_KIND') }}</TextSm>
						<TextSm tag="dd">{{ event.kind }}</TextSm>
						<TextSm tag="dt">{{ loc('EVENT_ACTOR') }}</TextSm>
						<TextSm tag="dd">{{ event.actorId }}</TextSm>
						<TextSm tag="dt">{{ loc('EVENT_DATE') }}</TextSm>
						<TextSm tag="dd">{{ date(event.date) }}</TextSm>
						<TextSm tag="dt">{{ loc('EVENT_SERVER_TIME') }}</TextSm>
						<TextSm tag="dd">{{ date(event.serverTime) }}</TextSm>
					</dl>
				</li>
			</ol>
			<TextSm v-else tag="p">{{ loc('NO_EVENTS') }}</TextSm>
		</section>
	`
	});

	function loc$1(key) {
		return main_core.Loc.getMessage(`CRM_LEGAL_DOCUMENT_EXPORT_${key}`) ?? '';
	}
	function exportFields(columns) {
		const fields = {
			...columns
		};
		const detailFields = {
			presentedAt: 'PRESENTED',
			effectiveText: 'TEXT',
			effectiveLabel: 'LABEL',
			substitutions: 'SUBSTITUTIONS',
			contentHash: 'CONTENT_HASH',
			textHash: 'TEXT_HASH',
			timezone: 'TIMEZONE',
			expiryRule: 'EXPIRY_RULE',
			documentId: 'DOCUMENT_ID',
			versionId: 'VERSION_ID',
			formId: 'FORM_ID',
			submissionId: 'SUBMISSION_ID',
			events: 'EVENTS',
			revokedBy: 'REVOKED_BY',
			revokedAt: 'REVOKED_AT',
			originalSubject: 'ORIGINAL_SUBJECT',
			originalBindings: 'ORIGINAL_BINDINGS',
			resultId: 'RESULT_ID',
			activityId: 'ACTIVITY_ID',
			languageId: 'LANGUAGE'
		};
		for (const [key, label] of Object.entries(detailFields)) {
			fields[key] = main_core.Loc.getMessage(`CRM_LEGAL_DOCUMENT_FACT_${label}`) ?? '';
		}
		return fields;
	}
	class ExportDialog {
		#dialog = null;
		#trigger;
		#fields;
		#selected;
		#scenario;
		#change;
		#count = null;
		#message = null;
		#container = null;
		constructor(options) {
			this.#trigger = options.trigger;
			this.#fields = options.scenario.settings.list === 'catalog' ? {
				...options.fields
			} : exportFields(options.fields);
			this.#selected = options.selected;
			this.#scenario = options.scenario;
			this.#change = options.change;
		}
		setTrigger(trigger) {
			this.#trigger = trigger;
		}
		show() {
			if (this.#dialog) {
				return;
			}
			const settings = this.#scenario.settings;
			const dialogTitle = loc$1(settings.list === 'catalog' ? 'CATALOG_TITLE' : 'TITLE');
			const fields = Object.entries(this.#fields).map(([name, title]) => ({
				name: `exportField_${name}`,
				type: 'checkbox',
				title: main_core.Text.encode(title)
			}));
			this.#dialog = new ui_stepprocessing.Dialog({
				id: `crm-legal-export-settings-${main_core.Text.getRandom()}`,
				messages: {
					title: dialogTitle,
					startButton: loc$1('START'),
					closeButton: main_core.Loc.getMessage('CRM_LEGAL_DOCUMENT_CANCEL') ?? ''
				},
				optionsFields: [{
					name: 'format',
					type: 'radio',
					title: loc$1('FORMAT'),
					list: {
						csv: 'CSV',
						excel: 'Excel'
					}
				}, {
					name: 'scope',
					type: 'radio',
					title: loc$1('SCOPE'),
					list: {
						filter: loc$1('FILTER'),
						all: loc$1('ALL'),
						selected: loc$1('SELECTED')
					}
				}, {
					name: 'fieldMode',
					type: 'radio',
					title: loc$1('FIELDS'),
					list: {
						visible: loc$1('VISIBLE'),
						all: loc$1('ALL_FIELDS'),
						manual: loc$1('MANUAL')
					}
				}, ...fields],
				optionsFieldsValue: {
					format: settings.format,
					scope: settings.scope,
					fieldMode: settings.fieldMode,
					...Object.fromEntries(Object.keys(this.#fields).map(name => [`exportField_${name}`, this.#scenario.manualFields.includes(name) ? 'Y' : 'N']))
				},
				showButtons: {
					start: true,
					stop: false,
					close: true
				},
				popupOptions: {
					closeByEsc: true,
					focusTrap: true
				},
				handlers: {
					start: () => {
						void this.#scenario.confirm();
					},
					dialogClosed: () => {
						this.#scenario.close();
						this.#detach();
						if (this.#trigger.isConnected) {
							this.#trigger.focus();
						}
					}
				}
			});
			this.#dialog.show();
			this.#container = this.#dialog.popupWindow.getPopupContainer();
			main_core.Dom.addClass(this.#container, 'crm-legal-document-export-dialog');
			this.#dialog.popupWindow.setMinWidth(null);
			this.#dialog.popupWindow.setMaxWidth(null);
			this.#dialog.popupWindow.adjustPosition();
			this.#container.setAttribute('role', 'dialog');
			this.#container.setAttribute('aria-modal', 'true');
			this.#container.setAttribute('aria-label', dialogTitle);
			this.#count = main_core.Tag.render`<div role="status" aria-live="polite"></div>`;
			this.#message = main_core.Tag.render`<div role="alert"></div>`;
			main_core.Dom.append(this.#count, this.#dialog.optionsFieldsBlock);
			main_core.Dom.append(this.#message, this.#dialog.optionsFieldsBlock);
			main_core.Dom.style(this.#dialog.optionsFieldsBlock, {
				maxHeight: '60vh',
				overflowY: 'auto'
			});
			main_core.Event.bind(this.#container, 'change', this.#onChange);
			this.update(this.#scenario.view);
		}
		#onChange = () => {
			if (!this.#dialog) {
				return;
			}
			const values = this.#dialog.getOptionFieldValues();
			this.#change({
				format: values.format,
				scope: values.scope,
				fieldMode: values.fieldMode,
				fields: Object.keys(this.#fields).filter(name => values[`exportField_${name}`] === 'Y')
			});
		};
		update(view) {
			if (view.progress) {
				this.destroy();
				return;
			}
			if (!this.#dialog || !this.#container || !this.#count || !this.#message) {
				return;
			}
			const submitting = view.busy && view.count !== null;
			this.#lockFields(submitting);
			this.#dialog.getButton('start')?.setText(view.error ? loc$1('RETRY') : loc$1('START'));
			this.#dialog.getButton('start')?.setDisabled(view.busy || !view.error && !view.count);
			this.#dialog.getButton('close')?.setDisabled(submitting);
			this.#count.textContent = view.count === null ? view.busy ? loc$1('ARIA_PREVIEW') : '' : this.#formatCount(view.count);
			this.#count.setAttribute('aria-label', loc$1('ARIA_COUNT'));
			this.#message.textContent = view.error ? loc$1('ARIA_ERROR') : view.confirmationRequired ? loc$1('CHANGED_COUNT') : '';
			if (!view.busy && view.count === null && !view.error) {
				this.#message.textContent = loc$1('SELECT_FIELDS');
			}
		}
		#formatCount(count) {
			const settings = main_core.Extension.getSettings('crm.legal-document');
			const decimalSeparator = settings.get('numberDecimalSeparator');
			const thousandsSeparator = settings.get('numberThousandsSeparator');
			return main_core.Type.isString(decimalSeparator) && main_core.Type.isString(thousandsSeparator) ? main_core.util.number_format(count, 0, decimalSeparator, thousandsSeparator) : String(count);
		}
		#lockFields(submitting) {
			if (!this.#dialog || !this.#container) {
				return;
			}
			this.#dialog.lockOptionFields(submitting);
			const selected = this.#container.querySelector('input[name="scope"][value="selected"]');
			if (selected) {
				selected.disabled = submitting || !this.#selected;
			}
			for (const name of Object.keys(this.#fields)) {
				const input = this.#container.querySelector(`input[name="exportField_${name}"]`);
				const block = input?.closest('.bx-stepprocessing-dialog-process-option-container');
				if (block) {
					block.hidden = this.#scenario.settings.fieldMode !== 'manual';
				}
				this.#dialog.getOptionField(`exportField_${name}`)?.lock(submitting || this.#scenario.settings.fieldMode !== 'manual');
			}
		}
		#detach() {
			if (this.#container) {
				main_core.Event.unbind(this.#container, 'change', this.#onChange);
			}
			this.#container = null;
			this.#dialog = null;
		}
		destroy() {
			const dialog = this.#dialog;
			this.#detach();
			dialog?.destroy();
		}
	}

	const controller = 'crm.api.legalRegistryExport';
	class ExportService {
		async #request(action, data) {
			const response = await main_core.ajax.runAction(`${controller}.${action}`, {
				data
			});
			const envelope = response.data;
			if (!envelope || !Array.isArray(envelope.errors) || envelope.errors.length > 0 || !envelope.data) {
				throw new Error('Legal registry export unavailable');
			}
			return envelope.data;
		}
		async preview(settings) {
			const result = await this.#request('preview', {
				settings
			});
			if (!Number.isSafeInteger(result.count) || result.count < 0) {
				throw new TypeError('Invalid export preview');
			}
			return result.count;
		}
		async cancel(result) {
			await main_core.ajax.runAction(`${controller}.cancel`, {
				data: {
					PROCESS_TOKEN: result.processToken,
					EXPORT_TYPE: result.exportType,
					COMPONENT_NAME: result.componentName,
					signedParameters: result.signedParameters
				}
			});
		}
		async start(settings, expectedCount) {
			const result = await this.#request('start', {
				settings,
				expectedCount
			});
			if (!Number.isSafeInteger(result.count) || result.count <= 0 || !main_core.Type.isBoolean(result.confirmationRequired)) {
				throw new TypeError('Invalid export start');
			}
			if (!result.confirmationRequired && (result.componentName !== 'bitrix:crm.legal.document.export' || result.exportType !== settings.format || !result.processToken || !result.signedParameters)) {
				throw new TypeError('Invalid export process');
			}
			return result;
		}
	}

	class ExportDocuments {
		settings;
		manualFields;
		view = {
			count: null,
			busy: false,
			error: false,
			confirmationRequired: false,
			progress: false
		};
		#service = new ExportService();
		#generation = 0;
		#processId = null;
		#changed;
		constructor(settings, changed) {
			this.settings = settings;
			this.manualFields = [...settings.fields];
			this.#changed = changed;
		}
		async preview(settings = this.settings) {
			this.settings = settings;
			const generation = ++this.#generation;
			this.view = {
				count: null,
				busy: true,
				error: false,
				confirmationRequired: false,
				progress: false
			};
			this.#changed();
			try {
				if (settings.scope === 'selected' && settings.selectedIds.length === 0 || settings.fieldMode !== 'all' && settings.fields.length === 0) {
					return;
				}
				const count = await this.#service.preview(settings);
				if (generation === this.#generation) {
					this.view.count = count;
				}
			} catch {
				if (generation === this.#generation) {
					this.view.error = true;
				}
			} finally {
				if (generation === this.#generation) {
					this.view.busy = false;
					this.#changed();
				}
			}
		}
		async confirm() {
			if (this.view.busy) {
				return;
			}
			if (this.view.error) {
				await this.preview();
				return;
			}
			if (this.view.count === null || this.view.count <= 0) {
				return;
			}
			const generation = ++this.#generation;
			this.view.busy = true;
			this.#changed();
			try {
				const result = await this.#service.start(this.settings, this.view.count);
				if (generation !== this.#generation) {
					if (!result.confirmationRequired) {
						await this.#service.cancel(result);
					}
					return;
				}
				this.view.count = result.count;
				this.view.confirmationRequired = result.confirmationRequired;
				if (!result.confirmationRequired) {
					this.view.progress = true;
					this.#changed();
					this.#startProgress(result);
				}
			} catch {
				if (generation === this.#generation) {
					this.view.error = true;
					this.view.progress = false;
				}
			} finally {
				if (generation === this.#generation) {
					this.view.busy = false;
					this.#changed();
				}
			}
		}
		#startProgress(result) {
			if (this.#processId) {
				this.#deleteProcess(this.#processId);
			}
			const id = `crm-legal-export-${result.processToken}`;
			this.#processId = id;
			const options = {
				id,
				controller: 'crm.api.legalRegistryExport',
				params: {
					PROCESS_TOKEN: result.processToken,
					EXPORT_TYPE: result.exportType,
					COMPONENT_NAME: result.componentName,
					signedParameters: result.signedParameters
				},
				queue: [{
					action: 'dispatcher',
					title: '',
					progressBarTitle: ''
				}],
				showButtons: {
					start: false,
					stop: true,
					close: true
				},
				messages: {
					DialogTitle: main_core.Loc.getMessage(this.settings.list === 'catalog' ? 'CRM_LEGAL_DOCUMENT_EXPORT_CATALOG_TITLE' : 'CRM_LEGAL_DOCUMENT_EXPORT_TITLE') ?? '',
					RequestError: main_core.Loc.getMessage('CRM_LEGAL_DOCUMENT_EXPORT_ARIA_ERROR') ?? ''
				},
				handlers: {
					RequestStart: data => {
						data.set('PROCESS_TOKEN', result.processToken);
						process.setParam('PROCESS_TOKEN', result.processToken);
					},
					StateChanged: state => {
						if (state === 'COMPLETED' || state === 'STOPPED') {
							this.view.progress = false;
							this.#changed();
						}
						if (state === 'ERROR') {
							queueMicrotask(() => {
								this.#deleteProcess(id);
								this.view = {
									...this.view,
									progress: false,
									error: true,
									busy: false
								};
								this.#changed();
							});
						}
					}
				}
			};
			const process = ui_stepprocessing.ProcessManager.create(options);
			process.getDialog().setSetting('popupOptions', {
				overlay: false,
				focusTrap: false
			});
			process.getDialog().show();
			process.getDialog().progressBarBlock.setAttribute('role', 'status');
			process.getDialog().progressBarBlock.setAttribute('aria-live', 'polite');
			process.getDialog().progressBarBlock.setAttribute('aria-label', main_core.Loc.getMessage('CRM_LEGAL_DOCUMENT_EXPORT_ARIA_PROGRESS') ?? '');
			process.start();
		}
		#deleteProcess(id) {
			const process = ui_stepprocessing.ProcessManager.get(id);
			if (process) {
				const dialog = process.getDialog();
				if (!dialog.isShown) {
					dialog.destroy();
					process.dialog = null;
				}
				ui_stepprocessing.ProcessManager.delete(id);
			}
			if (this.#processId === id) {
				this.#processId = null;
			}
		}
		showProgress() {
			if (this.#processId) {
				const process = ui_stepprocessing.ProcessManager.get(this.#processId);
				process?.getDialog().show();
			}
		}
		close() {
			this.#generation++;
			this.view.busy = false;
		}
		destroy() {
			this.close();
			if (this.#processId) {
				this.#deleteProcess(this.#processId);
			}
		}
	}

	function loc(key) {
		return main_core.Loc.getMessage(`CRM_LEGAL_DOCUMENT_FACT_${key}`) ?? '';
	}
	function confirmRevoke(factId, service, onChanged) {
		const initiator = document.activeElement;
		let submitting = false;
		return new Promise(resolve => {
			const messageBox = new ui_dialogs_messagebox.MessageBox({
				title: loc('REVOKE_CONFIRM'),
				message: loc('REVOKE_DESCRIPTION'),
				buttons: ui_dialogs_messagebox.MessageBoxButtons.YES_CANCEL,
				yesCaption: loc('REVOKE_CONFIRM_BUTTON'),
				cancelCaption: main_core.Loc.getMessage('CRM_LEGAL_DOCUMENT_CANCEL') ?? '',
				popupOptions: {
					closeByEsc: true,
					focusTrap: true,
					events: {
						onPopupClose: () => {
							if (initiator?.isConnected) {
								initiator.focus();
							}
							if (!submitting) {
								resolve();
							}
						}
					}
				},
				onYes: async () => {
					if (submitting) {
						return;
					}
					submitting = true;
					messageBox.getCancelButton().setDisabled(true);
					let record = null;
					let message = loc('REVOKE_ERROR');
					try {
						const response = await service.revoke(factId);
						if (response.errors.length === 0 && response.data?.id === factId) {
							record = response.data;
							message = loc('REVOKE_SUCCESS');
						} else if (response.errors.some(error => error.code === 'ALREADY_REVOKED')) {
							message = loc('ALREADY_REVOKED');
						} else if (response.errors.some(error => error.code === 'INVALID_STATE')) {
							message = loc('REVOKE_INVALID_STATE');
						}
					} catch {
						message = loc('REVOKE_ERROR');
					}
					if (record === null) {
						try {
							const response = await service.get(factId);
							if (response.errors.length === 0 && response.data?.id === factId) {
								record = response.data;
							}
						} catch {
							record = null;
						}
					}
					try {
						onChanged(record, message);
					} finally {
						resolve();
					}
				}
			});
			messageBox.getYesButton().setColor(ui_buttons.Button.Color.DANGER_DARK);
			const popup = messageBox.getPopupWindow();
			popup.setMinWidth(null);
			popup.setMaxWidth(null);
			main_core.Dom.addClass(popup.getPopupContainer(), 'crm-legal-document-revoke-dialog');
			messageBox.show();
		});
	}

	function unwrap$1(response) {
		const outer = response;
		const inner = outer?.data;
		const envelope = Array.isArray(inner?.errors) ? inner : outer;
		if (!envelope || !Array.isArray(envelope.errors)) {
			throw new TypeError('Invalid legal registry response');
		}
		return envelope;
	}
	class RegistryService {
		#client;
		#actions;
		constructor(actions, client = main_core.ajax) {
			this.#client = client;
			this.#actions = actions;
		}
		async list(filters = {}, cursor = null) {
			return unwrap$1(await this.#client.runAction(this.#actions.list, {
				data: {
					filters,
					cursor
				}
			}));
		}
		async get(factId) {
			return unwrap$1(await this.#client.runAction(this.#actions.get, {
				data: {
					factId
				}
			}));
		}
		async revoke(factId) {
			return unwrap$1(await this.#client.runAction(this.#actions.revoke, {
				data: {
					factId
				}
			}));
		}
	}

	const VersionSelector = ui_vue3.defineComponent({
		name: 'CrmLegalDocumentVersionSelector',
		components: {
			UiButton: ui_vue3_components_button.Button,
			BInput: ui_system_input_vue.BInput
		},
		props: {
			choices: {
				type: Array,
				required: true
			},
			searchEnabled: {
				type: Boolean,
				default: false
			},
			searchQuery: {
				type: String,
				default: ''
			},
			nextCursor: {
				type: [Number, null],
				default: null
			},
			expectedSourceRevision: {
				type: [Number, null],
				required: true,
				validator: value => value === null || Number.isSafeInteger(value) && Number(value) >= 0
			},
			verify: {
				type: Function,
				required: true
			}
		},
		emits: ['selected', 'reload', 'openDocument', 'search', 'nextPage'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle
			};
		},
		data() {
			return {
				pending: null,
				stale: false,
				loading: false,
				localQuery: this.searchQuery
			};
		},
		computed: {
			latestVersions() {
				const versions = {};
				for (const choice of this.choices) {
					if (!versions[choice.documentId] || versions[choice.documentId].number < choice.number) {
						versions[choice.documentId] = choice;
					}
				}
				return versions;
			}
		},
		methods: {
			handleQuery(value) {
				this.localQuery = [...value].slice(0, 255).join('');
			},
			handleSearch() {
				if (!this.loading) {
					this.$emit('search', [...this.localQuery.trim()].slice(0, 255).join(''));
				}
			},
			handleNextPage() {
				if (!this.loading && this.nextCursor !== null) {
					this.$emit('nextPage');
				}
			},
			loc(key) {
				return main_core.Loc.getMessage(key) || key;
			},
			canSelect(choice) {
				return choice.status === 'published' && choice.eligible;
			},
			openDocument(choice) {
				this.$emit('openDocument', {
					documentId: choice.documentId,
					versionId: choice.versionId
				});
			},
			choose(choice) {
				if (!this.canSelect(choice)) {
					return;
				}
				this.pending = choice;
				this.stale = false;
			},
			async confirm() {
				if (!this.pending || this.loading) {
					return;
				}
				const choice = this.pending;
				this.loading = true;
				try {
					const result = await this.verify(choice, this.expectedSourceRevision);
					if (result?.documentId === choice.documentId && result.versionId === choice.versionId && result.expectedSourceRevision === this.expectedSourceRevision) {
						this.$emit('selected', result);
						this.pending = null;
					} else {
						this.stale = true;
						this.pending = null;
					}
				} catch {
					this.stale = true;
					this.pending = null;
				} finally {
					this.loading = false;
				}
			}
		},
		template: `
		<section class="crm-legal-document-selector"
			:aria-label="loc('CRM_LEGAL_DOCUMENT_SELECT_VERSION_ARIA')">
			<h2>{{ loc('CRM_LEGAL_DOCUMENT_SELECT_VERSION') }}</h2>
			<div v-if="searchEnabled" class="crm-legal-document-selector__search"
				data-testid="crm-legal-version-selector-search" @keydown.enter.prevent="handleSearch">
				<BInput :model-value="localQuery"
					:label="loc('CRM_LEGAL_DOCUMENT_SEARCH_QUERY_ARIA')"
					:aria-label="loc('CRM_LEGAL_DOCUMENT_SEARCH_QUERY_ARIA')"
					:disabled="loading" with-search @update:model-value="handleQuery" />
				<UiButton :text="loc('CRM_LEGAL_DOCUMENT_SEARCH')" :style="AirButtonStyle.PLAIN"
					:dataset="{ testid: 'crm-legal-version-selector-search-submit' }"
					:disabled="loading" @click="handleSearch" />
			</div>
			<p v-if="stale" data-testid="version-stale" role="alert">
				{{ loc('CRM_LEGAL_DOCUMENT_SELECTION_STALE') }}
				<span data-testid="version-reload">
					<UiButton :text="loc('CRM_LEGAL_DOCUMENT_RELOAD')"
						:dataset="{ testid: 'crm-legal-version-selector-reload' }"
						:style="AirButtonStyle.PLAIN" @click="$emit('reload')" />
				</span>
			</p>
			<ul>
				<li v-for="choice in choices" :key="choice.versionId" :data-version-id="choice.versionId">
					<span>{{ choice.name }} · {{ choice.number }}</span>
					<UiButton :text="loc('CRM_LEGAL_DOCUMENT_SELECT_VERSION') + ': '
						+ choice.name + ' · ' + choice.number"
						:dataset="canSelect(choice)
							? { testid: 'crm-legal-version-selector-version-' + choice.versionId } : {}"
						:style="AirButtonStyle.PLAIN" :disabled="!canSelect(choice) || loading || stale"
						@click="choose(choice)" />
					<UiButton v-if="latestVersions[choice.documentId].versionId === choice.versionId"
						:text="choice.name" :style="AirButtonStyle.PLAIN"
						:dataset="{ testid: 'crm-legal-version-selector-open-document-' + choice.documentId }"
						@click="openDocument(choice)" />
				</li>
			</ul>
			<UiButton v-if="nextCursor !== null" :text="loc('CRM_LEGAL_DOCUMENT_NEXT_PAGE')"
				:style="AirButtonStyle.PLAIN" :disabled="loading"
				:dataset="{ testid: 'crm-legal-version-selector-next-page' }" @click="handleNextPage" />
			<div v-if="pending" class="crm-legal-document-selector__confirm" role="group"
				:aria-label="loc('CRM_LEGAL_DOCUMENT_CONFIRM_VERSION')">
				<p>{{ loc('CRM_LEGAL_DOCUMENT_CONFIRM_VERSION') }}</p>
				<p>{{ pending.name }} · {{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_NUMBER') }}
					{{ pending.number }} · {{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_ID') }} {{ pending.versionId }}</p>
				<span data-testid="version-confirm">
					<UiButton :text="loc('CRM_LEGAL_DOCUMENT_CONFIRM')"
						:dataset="{ testid: 'crm-legal-version-selector-confirm' }"
						:style="AirButtonStyle.FILLED" :disabled="loading" @click="confirm" />
				</span>
				<span data-testid="version-cancel">
					<UiButton :text="loc('CRM_LEGAL_DOCUMENT_CANCEL')"
						:style="AirButtonStyle.PLAIN" :disabled="loading" @click="pending = null" />
				</span>
			</div>
		</section>
	`
	});

	class CatalogState {
		#requestGeneration = 0;
		#pendingSaveGeneration = null;
		#state = {
			documentId: null,
			versionId: null,
			revision: null,
			draft: {},
			errors: {},
			error: null,
			loading: false
		};
		get snapshot() {
			return {
				...this.#state,
				draft: {
					...this.#state.draft
				},
				errors: {
					...this.#state.errors
				}
			};
		}
		setDraftField(field, value) {
			if (this.#pendingSaveGeneration === null) {
				this.#requestGeneration++;
			}
			this.#state.draft = {
				...this.#state.draft,
				[field]: value
			};
			delete this.#state.errors[field];
			this.#state.loading = this.#pendingSaveGeneration !== null;
		}
		beginLoad() {
			this.#pendingSaveGeneration = null;
			return this.#beginRequest();
		}
		applyLoad(generation, response) {
			if (generation !== this.#requestGeneration) {
				return;
			}
			if (response.data !== null && response.errors.length === 0) {
				const {
					documentId,
					versionId,
					revision,
					draft
				} = response.data;
				this.#state = {
					documentId,
					versionId,
					revision,
					draft: {
						...draft
					},
					errors: {},
					error: null,
					loading: false
				};
			} else {
				this.#applyErrors(response.errors);
				this.#state.loading = false;
			}
		}
		beginSave() {
			const generation = this.#beginRequest();
			this.#pendingSaveGeneration = generation;
			this.#state.errors = {};
			return {
				generation,
				request: {
					documentId: this.#state.documentId,
					versionId: this.#state.versionId,
					expectedRevision: this.#state.revision,
					draft: {
						...this.#state.draft
					}
				}
			};
		}
		applySave(generation, response) {
			if (generation === this.#pendingSaveGeneration) {
				this.#pendingSaveGeneration = null;
			}
			if (generation !== this.#requestGeneration) {
				return;
			}
			if (response.data !== null && response.errors.length === 0) {
				this.#state.documentId = response.data.documentId;
				this.#state.versionId = response.data.versionId;
				this.#state.revision = response.data.revision;
			} else {
				this.#applyErrors(response.errors);
			}
			this.#state.loading = false;
		}
		fail(generation, error) {
			if (generation === this.#pendingSaveGeneration) {
				this.#pendingSaveGeneration = null;
			}
			if (generation !== this.#requestGeneration) {
				return;
			}
			this.#state.error = error instanceof Error ? error.message : String(error);
			this.#state.loading = false;
		}
		#beginRequest() {
			this.#state.loading = true;
			this.#state.error = null;
			return ++this.#requestGeneration;
		}
		#applyErrors(errors) {
			for (const error of errors) {
				if (error.field) {
					this.#state.errors[error.field] = error.message;
				} else {
					this.#state.error = error.message;
				}
			}
		}
	}

	function unwrap(response) {
		const outer = response;
		const inner = outer?.data;
		const envelope = Array.isArray(inner?.errors) ? inner : outer;
		if (!envelope || !Array.isArray(envelope.errors)) {
			throw new TypeError('Invalid legal document response');
		}
		return envelope;
	}
	class CatalogService {
		#client;
		#actions;
		constructor(actions, client = main_core.ajax) {
			this.#client = client;
			this.#actions = actions;
		}
		async get(documentId, versionId) {
			const data = {
				documentId
			};
			if (versionId !== undefined) {
				data.versionId = versionId;
			}
			return unwrap(await this.#client.runAction(this.#actions.get, {
				data
			}));
		}
		async schema() {
			return unwrap(await this.#client.runAction(this.#actions.schema, {
				data: {}
			}));
		}
		async list(filters, cursor = null) {
			return unwrap(await this.#client.runAction(this.#actions.list, {
				data: {
					filters,
					cursor
				}
			}));
		}
		async save(request) {
			return unwrap(await this.#client.runAction(this.#actions.save, {
				data: request
			}));
		}
		async publish(documentId, versionId, expectedRevision) {
			return unwrap(await this.#client.runAction(this.#transitionAction('publish'), {
				data: {
					documentId,
					versionId,
					expectedRevision
				}
			}));
		}
		async archiveVersion(documentId, versionId, expectedRevision) {
			return unwrap(await this.#client.runAction(this.#transitionAction('archiveVersion'), {
				data: {
					documentId,
					versionId,
					expectedRevision
				}
			}));
		}
		async createDraft(documentId, sourceVersionId) {
			return unwrap(await this.#client.runAction(this.#transitionAction('createDraft'), {
				data: {
					documentId,
					sourceVersionId
				}
			}));
		}
		#transitionAction(name) {
			const action = this.#actions[name];
			if (!action) {
				throw new TypeError(`Missing catalog action: ${name}`);
			}
			return action;
		}
	}

	class VersionSelectionService {
		#action;
		#client;
		constructor(action, client = main_core.ajax) {
			this.#action = action;
			this.#client = client;
		}
		async verify(choice, expectedSourceRevision) {
			if (expectedSourceRevision !== null && (!Number.isSafeInteger(expectedSourceRevision) || expectedSourceRevision < 0)) {
				throw new TypeError('Invalid expectedSourceRevision');
			}
			const response = await this.#client.runAction(this.#action, {
				data: {
					documentId: choice.documentId,
					versionId: choice.versionId,
					expectedSourceRevision
				}
			});
			const outer = response;
			const inner = outer?.data;
			const envelope = Array.isArray(inner?.errors) ? inner : outer;
			if (!envelope || !Array.isArray(envelope.errors)) {
				throw new TypeError('Invalid version selection response');
			}
			return envelope.errors.length === 0 ? envelope.data : null;
		}
	}

	const DOCUMENT_SAVED_EVENT = 'crm:legalDocument:documentSaved';
	function getEventEmitter() {
		try {
			const topWindow = window.top;
			return topWindow?.BX?.Event?.EventEmitter ?? main_core_events.EventEmitter;
		} catch {
			return main_core_events.EventEmitter;
		}
	}
	function refreshRegistryGrid() {
		for (const host of new Set([window, window.top])) {
			try {
				const runtime = host;
				runtime?.BX?.Main?.gridManager?.getInstanceById('CRM_LEGAL_DOCUMENT_REGISTRY')?.reloadTable();
			} catch {
				continue;
			}
		}
	}
	function createCatalogLoader(options) {
		if (options.load) {
			return options.load;
		}
		const service = options.actions ? new CatalogService(options.actions, options.client) : null;
		return service ? async (filters, cursor) => service.list(filters, cursor) : async () => {
			throw new Error(main_core.Loc.getMessage('CRM_LEGAL_DOCUMENT_CATALOG_UNAVAILABLE') || 'Catalog unavailable');
		};
	}
	function createCatalogView() {
		return ui_vue3.reactive({
			rows: [],
			nextCursor: null,
			filters: {
				name: '',
				id: '',
				responsible: '',
				tags: ''
			},
			loading: false,
			error: null
		});
	}
	function catalogPage(currentRows, response, cursor) {
		if (response.errors.length > 0 || !Array.isArray(response.data)) {
			throw new Error(response.errors[0]?.message || 'Invalid catalog response');
		}
		return {
			rows: cursor === null ? response.data : [...currentRows, ...response.data],
			nextCursor: response.nextCursor ?? null
		};
	}
	function mountCatalogExport(container, view, checked, options) {
		let dialog = null;
		let destroyed = false;
		let initialized = false;
		const selectedIds = () => [...new Set(checked.ids)].filter(id => Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647 && view.rows.some(row => row.documentId === id));
		const visibleFields = () => [...container.querySelectorAll('thead [data-export-field]')].filter(node => !node.hidden && node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden').map(node => node.dataset.exportField ?? '').filter(field => Object.hasOwn(options.fields, field));
		const scenario = new ExportDocuments({
			list: 'catalog',
			scope: 'filter',
			filters: {
				...view.filters
			},
			selectedIds: [],
			fieldMode: 'visible',
			fields: visibleFields(),
			format: 'csv',
			order: {
				id: 'ASC'
			}
		}, () => {
			if (destroyed) {
				return;
			}
			if (scenario.view.error && !dialog) {
				show();
			}
			dialog?.update(scenario.view);
			if (scenario.view.progress) {
				dialog = null;
			}
		});
		const currentSettings = () => ({
			...scenario.settings,
			filters: {
				...view.filters
			},
			selectedIds: selectedIds(),
			fields: scenario.settings.fieldMode === 'all' ? [] : scenario.settings.fieldMode === 'visible' ? visibleFields() : scenario.manualFields
		});
		const refresh = () => {
			if (!destroyed && dialog && !scenario.view.progress && !(scenario.view.busy && scenario.view.count !== null)) {
				void scenario.preview(currentSettings());
			}
		};
		const show = () => {
			dialog?.destroy();
			dialog = new ExportDialog({
				trigger: options.trigger,
				fields: options.fields,
				selected: selectedIds().length > 0,
				scenario,
				change: choices => {
					if (choices.fieldMode === 'manual') {
						scenario.manualFields = choices.fields;
					}
					scenario.settings = {
						...scenario.settings,
						...choices
					};
					void scenario.preview(currentSettings());
				}
			});
			dialog.show();
		};
		const open = () => {
			if (scenario.view.progress) {
				scenario.showProgress();
				return;
			}
			scenario.settings = currentSettings();
			if (!initialized) {
				scenario.manualFields = [...scenario.settings.fields];
				initialized = true;
			}
			show();
			void scenario.preview();
		};
		main_core.Event.bind(options.trigger, 'click', open);
		return {
			refresh,
			destroy: () => {
				destroyed = true;
				main_core.Event.unbind(options.trigger, 'click', open);
				dialog?.destroy();
				scenario.destroy();
			}
		};
	}
	function subscribeCatalogLifecycle(refresh, unmount) {
		const emitter = getEventEmitter();
		const slider = main_sidepanel.SidePanel.Instance.getSliderByWindow(window);
		const savedListener = () => {
			void refresh();
		};
		const handlePageHide = event => {
			if (!event.persisted) {
				unmount();
			}
		};
		emitter.subscribe(DOCUMENT_SAVED_EVENT, savedListener);
		main_core.Event.bind(window, 'pagehide', handlePageHide);
		if (slider) {
			main_core_events.EventEmitter.subscribe(slider, 'SidePanel.Slider:onDestroy', unmount);
		}
		return () => {
			emitter.unsubscribe(DOCUMENT_SAVED_EVENT, savedListener);
			main_core.Event.unbind(window, 'pagehide', handlePageHide);
			if (slider) {
				main_core_events.EventEmitter.unsubscribe(slider, 'SidePanel.Slider:onDestroy', unmount);
			}
		};
	}
	function createCardState(view) {
		const state = new CatalogState();
		if (view.snapshot.documentId && view.snapshot.revision !== null) {
			state.applyLoad(state.beginLoad(), {
				data: {
					documentId: view.snapshot.documentId,
					versionId: view.snapshot.versionId,
					revision: view.snapshot.revision,
					draft: view.snapshot.draft
				},
				errors: []
			});
		} else {
			for (const [field, value] of Object.entries(view.snapshot.draft)) {
				state.setDraftField(field, value);
			}
		}
		return state;
	}
	async function refreshSystemFields(service, state, documentId, versionId) {
		const response = await service.get(documentId, versionId);
		if (!response.data || response.data.versionId !== versionId || state.snapshot.versionId !== versionId) {
			return null;
		}
		for (const key of ['versionNumber', 'currentVersionId']) {
			if (key in response.data.draft) {
				state.setDraftField(key, response.data.draft[key]);
			}
		}
		return state.snapshot;
	}
	async function finishCardSave(input) {
		const {
			service,
			state,
			cardView,
			options,
			saved,
			isNew,
			isFirstDraft,
			isMounted
		} = input;
		LegalDocument.emitDocumentSaved(saved);
		if (!isMounted() || state.snapshot.documentId !== saved.documentId || state.snapshot.versionId !== saved.versionId || state.snapshot.revision !== saved.revision) {
			return;
		}
		state.setDraftField('documentId', saved.documentId);
		state.setDraftField('versionId', saved.versionId);
		if (isFirstDraft) {
			cardView.status = 'draft';
			cardView.capabilities.canPublish = cardView.capabilities.canEdit;
		}
		cardView.message = main_core.Loc.getMessage(isNew ? 'CRM_LEGAL_DOCUMENT_CREATED' : 'CRM_LEGAL_DOCUMENT_SAVED') ?? null;
		options.onSaved?.(saved);
		cardView.snapshot = state.snapshot;
		if (!isMounted()) {
			return;
		}
		const refreshed = await refreshSystemFields(service, state, saved.documentId, saved.versionId).catch(() => null);
		if (refreshed && isMounted() && state.snapshot.documentId === saved.documentId && state.snapshot.versionId === saved.versionId) {
			cardView.snapshot = refreshed;
		}
	}
	function registryExportGrid(gridId) {
		const runtime = window;
		return runtime.BX?.Main?.gridManager?.getInstanceById(gridId) ?? null;
	}
	function registryExportSelected(gridId) {
		return (registryExportGrid(gridId)?.getRows().getSelectedIds() ?? []).map(Number).filter(id => Number.isSafeInteger(id) && id > 0 && id <= 2_147_483_647);
	}
	function registryExportVisible(options) {
		const headers = registryExportGrid(options.gridId)?.getContainer().querySelectorAll('.main-grid-cell-head[data-name]');
		const names = [...(headers ?? [])].filter(node => !node.hidden && node.getClientRects().length > 0).map(node => options.columns[node.dataset.name ?? '']).filter(Boolean);
		return names.length > 0 ? names : Object.values(options.columns);
	}
	function registryExportFilters(value) {
		if (!main_core.Type.isPlainObject(value)) {
			return null;
		}
		const keys = new Set(['subjectId', 'documentId', 'versionId', 'formId', 'status', 'context', 'dateFrom', 'dateTo']);
		if (Object.entries(value).some(([key, entry]) => !keys.has(key) || !main_core.Type.isString(entry) && !Number.isSafeInteger(entry))) {
			return null;
		}
		return {
			...value
		};
	}
	function registryExportAppliedFilters(gridId) {
		const marker = registryExportGrid(gridId)?.getContainer().querySelector('[data-crm-legal-registry-export-filters]');
		try {
			return registryExportFilters(JSON.parse(marker?.dataset.crmLegalRegistryExportFilters ?? 'null'));
		} catch {
			return null;
		}
	}
	function observeRegistryExportScope(options, onApply) {
		let filters = registryExportAppliedFilters(options.gridId) ?? registryExportFilters(options.filters);
		let pending = null;
		let disposed = false;
		const refresh = () => {
			filters = registryExportAppliedFilters(options.gridId);
		};
		const updated = grid => {
			if (grid === registryExportGrid(options.gridId)) {
				refresh();
				onApply();
			}
		};
		const beforeApply = (id, params, filter, promise) => {
			if (id === options.gridId) {
				pending = Promise.resolve(promise).then(() => {
					if (!disposed) {
						refresh();
					}
					return true;
				}, () => false);
				onApply();
			}
		};
		const ready = () => {
			const current = pending;
			return (current ?? Promise.resolve(true)).then(success => {
				return current === pending ? success && !disposed ? filters : null : ready();
			});
		};
		main_core_events.EventEmitter.subscribe('BX.Main.Filter:beforeApply', beforeApply, {
			compatMode: true
		});
		main_core_events.EventEmitter.subscribe('Grid::updated', updated, {
			compatMode: true
		});
		return {
			ready,
			refresh,
			destroy: () => {
				disposed = true;
				main_core_events.EventEmitter.unsubscribe('BX.Main.Filter:beforeApply', beforeApply, {
					compatMode: true
				});
				main_core_events.EventEmitter.unsubscribe('Grid::updated', updated, {
					compatMode: true
				});
			}
		};
	}
	async function previewRegistryExport(context, settings = context.scenario.settings, opening = false) {
		const generation = ++context.generation;
		const filters = await context.scope.ready();
		if (context.disposed || generation !== context.generation) {
			return;
		}
		if (filters === null) {
			context.scenario.close();
			context.dialog?.destroy();
			context.dialog = null;
			return;
		}
		context.scenario.settings = {
			...settings,
			filters: {
				...filters
			}
		};
		if (opening) {
			showRegistryExport(context);
		}
		await context.scenario.preview();
	}
	function showRegistryExport(context) {
		const {
			scenario,
			options,
			trigger,
			dialog
		} = context;
		dialog?.destroy();
		const nextDialog = new ExportDialog({
			trigger,
			fields: options.fields,
			selected: registryExportSelected(options.gridId).length > 0,
			scenario,
			change: choices => {
				const {
					options: currentOptions
				} = context;
				if (choices.fieldMode === 'manual') {
					scenario.manualFields = choices.fields;
				}
				void previewRegistryExport(context, {
					...scenario.settings,
					...choices,
					selectedIds: registryExportSelected(currentOptions.gridId),
					fields: choices.fieldMode === 'all' ? [] : choices.fieldMode === 'visible' ? registryExportVisible(currentOptions) : choices.fields
				});
			}
		});
		context.dialog = nextDialog;
		nextDialog.show();
	}
	const registryExports = new Map();
	const accessibleRegistryGrids = new Set();
	class LegalDocument {
		#options;
		constructor(options) {
			this.#options = options;
		}
		static initRegistryAccessibility(gridId) {
			const focusScrollContainer = () => {
				const filter = document.getElementById(`${gridId}_search_container`);
				if (filter) {
					main_core.Dom.addClass(filter, 'crm-legal-document-registry-filter');
				}
				const container = registryExportGrid(gridId)?.getScrollContainer();
				if (container && !container.hasAttribute('tabindex')) {
					container.setAttribute('tabindex', '0');
				}
			};
			focusScrollContainer();
			if (accessibleRegistryGrids.has(gridId)) {
				return;
			}
			const updated = grid => {
				if (grid === registryExportGrid(gridId)) {
					focusScrollContainer();
				}
			};
			const cleanup = () => {
				main_core_events.EventEmitter.unsubscribe('Grid::updated', updated, {
					compatMode: true
				});
				main_core.Event.unbind(window, 'pagehide', cleanup);
				accessibleRegistryGrids.delete(gridId);
			};
			main_core_events.EventEmitter.subscribe('Grid::updated', updated, {
				compatMode: true
			});
			main_core.Event.bind(window, 'pagehide', cleanup);
			accessibleRegistryGrids.add(gridId);
		}
		static mountRegistryExport(trigger, options) {
			const mounted = registryExports.get(options.gridId);
			if (mounted) {
				mounted.update(trigger, options);
				return;
			}
			const scenario = new ExportDocuments({
				list: 'registry',
				scope: 'filter',
				filters: options.filters,
				selectedIds: [],
				fieldMode: 'visible',
				fields: registryExportVisible(options),
				format: 'csv',
				order: {
					id: 'ASC'
				}
			}, () => {
				if (scenario.view.error && !context.dialog) {
					showRegistryExport(context);
				}
				context.dialog?.update(scenario.view);
				if (scenario.view.progress) {
					context.dialog = null;
				}
			});
			const scope = observeRegistryExportScope(options, () => {
				if (context.dialog && !scenario.view.progress) {
					scenario.close();
					scenario.view = {
						...scenario.view,
						count: null,
						busy: true,
						error: false
					};
					context.dialog.update(scenario.view);
					void previewRegistryExport(context);
				}
			});
			const context = {
				trigger,
				options,
				dialog: null,
				scenario,
				scope,
				generation: 0,
				disposed: false
			};
			const open = () => {
				if (scenario.view.progress) {
					scenario.showProgress();
					return;
				}
				const ids = registryExportSelected(context.options.gridId);
				scenario.settings = {
					...scenario.settings,
					selectedIds: ids,
					scope: scenario.settings.scope === 'selected' && ids.length === 0 ? 'filter' : scenario.settings.scope,
					fields: scenario.settings.fieldMode === 'visible' ? registryExportVisible(context.options) : scenario.settings.fields
				};
				void previewRegistryExport(context, scenario.settings, true);
			};
			main_core.Event.bind(context.trigger, 'click', open);
			const cleanup = () => {
				context.disposed = true;
				context.generation++;
				scope.destroy();
				main_core.Event.unbind(context.trigger, 'click', open);
				main_core.Event.unbind(window, 'pagehide', cleanup);
				context.dialog?.destroy();
				scenario.destroy();
				registryExports.delete(options.gridId);
			};
			main_core.Event.bind(window, 'pagehide', cleanup);
			registryExports.set(options.gridId, {
				update: (nextTrigger, nextOptions) => {
					main_core.Event.unbind(context.trigger, 'click', open);
					context.trigger = nextTrigger;
					context.options = nextOptions;
					scope.refresh();
					context.dialog?.setTrigger(context.trigger);
					main_core.Event.bind(context.trigger, 'click', open);
				}
			});
		}
		static saveCard(actions, request, client) {
			return new CatalogService(actions, client).save(request);
		}
		static publishCard(actions, documentId, versionId, expectedRevision, client) {
			return new CatalogService(actions, client).publish(documentId, versionId, expectedRevision);
		}
		static archiveVersion(actions, documentId, versionId, expectedRevision, client) {
			return new CatalogService(actions, client).archiveVersion(documentId, versionId, expectedRevision);
		}
		static createDraft(actions, documentId, sourceVersionId, client) {
			return new CatalogService(actions, client).createDraft(documentId, sourceVersionId);
		}
		static mountCatalog(container, options) {
			const load = createCatalogLoader(options);
			const view = createCatalogView();
			const checked = ui_vue3.reactive({
				ids: []
			});
			const catalogExport = options.export ? mountCatalogExport(container, view, checked, options.export) : null;
			let generation = 0;
			let unmounted = false;
			const loadPage = async cursor => {
				if (unmounted) {
					return;
				}
				const current = ++generation;
				view.loading = true;
				view.error = null;
				try {
					const response = await load({
						...view.filters
					}, cursor);
					if (unmounted || current !== generation) {
						return;
					}
					Object.assign(view, catalogPage(view.rows, response, cursor));
					const retained = checked.ids.filter(id => view.rows.some(row => row.documentId === id));
					checked.ids.splice(0, checked.ids.length, ...retained);
					await ui_vue3.nextTick();
					if (!unmounted && current === generation) {
						catalogExport?.refresh();
					}
				} catch (error) {
					if (!unmounted && current === generation) {
						view.error = error instanceof Error ? error.message : String(error);
					}
				} finally {
					if (!unmounted && current === generation) {
						view.loading = false;
					}
				}
			};
			const refresh = () => loadPage(null);
			const unmount = () => {
				if (!unmounted) {
					unmounted = true;
					generation++;
					catalogExport?.destroy();
					cleanupLifecycle();
					app.unmount();
				}
			};
			const app = ui_vue3.BitrixVue.createApp(Catalog, {
				view,
				exportEnabled: Boolean(options.export),
				checkedDocumentIds: checked.ids,
				onCheckedDocumentIds: ids => {
					checked.ids.splice(0, checked.ids.length, ...ids);
					catalogExport?.refresh();
				},
				onSearch: filters => {
					view.filters = filters;
					catalogExport?.refresh();
					void refresh();
				},
				onNextPage: () => {
					if (view.nextCursor !== null && !view.loading) {
						void loadPage(view.nextCursor);
					}
				},
				onCreate: () => options.openCard(),
				onEdit: documentId => options.openCard({
					documentId
				}),
				onRetry: () => {
					void refresh();
				}
			});
			app.mount(container);
			const cleanupLifecycle = subscribeCatalogLifecycle(refresh, unmount);
			return {
				ready: refresh(),
				refresh,
				unmount
			};
		}
		static mountVersionSelector(container, options) {
			const service = options.verifyAction ? new VersionSelectionService(options.verifyAction, options.client) : null;
			const verify = options.verify ?? (service ? (choice, revision) => service.verify(choice, revision) : async () => null);
			const app = ui_vue3.BitrixVue.createApp({
				components: {
					VersionSelector,
					UsageHistory
				},
				setup() {
					return {
						options,
						verify
					};
				},
				template: `
				<VersionSelector :choices="options.choices"
					:search-enabled="Boolean(options.onSearch)" :search-query="options.searchQuery ?? ''"
					:next-cursor="options.nextCursor ?? null" @search="options.onSearch?.($event)"
					@next-page="options.onNextPage?.()"
					:expected-source-revision="options.expectedSourceRevision" :verify="verify"
					@selected="options.onSelected" @reload="options.onReload?.()"
					@open-document="options.openCard?.($event)" />
				<UsageHistory v-if="options.history" :items="options.history"
					:card-url="options.cardUrl" :open-card="options.openCard" />
			`
			});
			app.mount(container);
			return {
				unmount: () => app.unmount()
			};
		}
		static mountUsage(container, options) {
			const app = ui_vue3.BitrixVue.createApp(UsageHistory, {
				items: options.items,
				cardUrl: options.cardUrl,
				nextCursor: options.nextCursor ?? null,
				onNextPage: options.onNextPage
			});
			app.mount(container);
			return {
				unmount: () => app.unmount()
			};
		}
		static mountFact(container, options) {
			const view = ui_vue3.reactive({
				record: options.record,
				busy: false,
				message: ''
			});
			let unmounted = false;
			const app = ui_vue3.BitrixVue.createApp({
				components: {
					FactCard
				},
				setup() {
					return {
						view,
						resultLabel: main_core.Loc.getMessage('CRM_LEGAL_DOCUMENT_FACT_ARIA_REVOKE_RESULT') ?? '',
						onRevoke: async () => {
							if (view.busy || !view.record?.canRevoke || !options.onRevoke) {
								return;
							}
							const initiator = document.activeElement;
							view.busy = true;
							view.message = '';
							try {
								await options.onRevoke();
							} finally {
								view.busy = false;
								await ui_vue3.nextTick();
								if (!unmounted && initiator?.isConnected) {
									initiator.focus();
								} else if (!unmounted) {
									container.setAttribute('tabindex', '-1');
									container.focus();
								}
							}
						}
					};
				},
				template: `
				<div role="status" aria-live="polite" :aria-label="resultLabel">{{ view.message }}</div>
				<FactCard v-if="view.record" :record="view.record" :busy="view.busy" @revoke="onRevoke" />
			`
			});
			app.mount(container);
			return {
				unmount: () => {
					unmounted = true;
					app.unmount();
				},
				update: (record, message) => {
					if (!unmounted) {
						view.record = record;
						view.message = message;
					}
				}
			};
		}
		static async loadFact(container, options) {
			if (!Number.isSafeInteger(options.factId) || options.factId <= 0 || options.factId > 2_147_483_647) {
				throw new TypeError('Invalid factId');
			}
			const service = new RegistryService(options.actions, options.client);
			const response = await service.get(options.factId);
			if (response.errors.length > 0 || !response.data || response.data.id !== options.factId) {
				throw new Error('Legal registry fact unavailable');
			}
			const mounted = LegalDocument.mountFact(container, {
				record: response.data,
				onRevoke: () => confirmRevoke(options.factId, service, (record, message) => {
					mounted.update(record, message);
					try {
						(options.onChanged ?? refreshRegistryGrid)();
					} catch {
					}
				})
			});
			return mounted;
		}
		static mountCard(container, view, options = {}) {
			const previousFocus = document.activeElement;
			const state = createCardState(view);
			const cardView = ui_vue3.reactive({
				...view,
				snapshot: state.snapshot
			});
			const service = options.actions ? new CatalogService(options.actions, options.client) : null;
			let unmounted = false;
			const unmount = () => {
				if (!unmounted) {
					app.unmount();
					unmounted = true;
				}
			};
			const app = ui_vue3.BitrixVue.createApp(DocumentCard, {
				view: cardView,
				onChange: ({
					field,
					value
				}) => {
					state.setDraftField(field, value);
					cardView.snapshot = state.snapshot;
				},
				onSave: async () => {
					if (!service) {
						return;
					}
					const isNew = state.snapshot.documentId === null;
					const isFirstDraft = state.snapshot.versionId === null;
					const {
						generation,
						request
					} = state.beginSave();
					cardView.snapshot = state.snapshot;
					try {
						const editableDraft = Object.fromEntries(Object.entries(request.draft).filter(([field]) => Boolean(cardView.schema[field]) && !cardView.schema[field].readonly));
						const response = await service.save({
							...request,
							draft: editableDraft
						});
						if (!unmounted) {
							state.applySave(generation, response);
						}
						if (response.data && response.errors.length === 0) {
							await finishCardSave({
								service,
								state,
								cardView,
								options,
								saved: response.data,
								isNew,
								isFirstDraft,
								isMounted: () => !unmounted
							});
						}
					} catch (error) {
						state.fail(generation, error);
					}
					if (!unmounted) {
						cardView.snapshot = state.snapshot;
					}
				},
				onReload: async () => {
					const documentId = state.snapshot.documentId;
					const versionId = state.snapshot.versionId;
					if (!service || documentId === null) {
						return;
					}
					const generation = state.beginLoad();
					cardView.snapshot = state.snapshot;
					try {
						const response = await service.get(documentId, versionId);
						const draft = state.snapshot.draft;
						state.applyLoad(generation, response);
						for (const [field, value] of Object.entries(draft)) {
							state.setDraftField(field, value);
						}
					} catch (error) {
						state.fail(generation, error);
					}
					cardView.snapshot = state.snapshot;
				},
				onPublish: options.onPublish,
				onArchiveVersion: options.onArchiveVersion,
				onNewDraft: options.onNewDraft,
				onOpenVersion: options.onOpenVersion,
				onClose: () => {
					unmount();
					options.closeSlider?.();
					previousFocus?.focus();
				}
			});
			app.mount(container);
			return {
				unmount
			};
		}
		static emitDocumentSaved(event) {
			const {
				documentId,
				versionId,
				revision
			} = event;
			if (![documentId, versionId, revision].every(id => Number.isSafeInteger(id))) {
				throw new TypeError('Invalid document saved event');
			}
			getEventEmitter().emit(DOCUMENT_SAVED_EVENT, {
				documentId,
				versionId,
				revision
			});
		}
		openCatalog() {
			this.#options.openSlider(this.#options.catalogUrl);
		}
		openCard(options = {}) {
			const url = new URL(this.#options.cardUrl, window.location.origin);
			for (const key of ['documentId', 'versionId', 'formId']) {
				const value = options[key];
				if (value !== undefined) {
					if (!Number.isSafeInteger(value) || value <= 0) {
						throw new TypeError(`Invalid ${key}`);
					}
					url.searchParams.set(key, String(value));
				}
			}
			this.#options.openSlider(url.toString());
		}
		async selectVersion(options) {
			if (!Number.isSafeInteger(options.formId) || options.formId <= 0) {
				throw new TypeError('Invalid formId');
			}
			if (options.expectedSourceRevision !== null && (!Number.isSafeInteger(options.expectedSourceRevision) || options.expectedSourceRevision < 0)) {
				throw new TypeError('Invalid expectedSourceRevision');
			}
			const candidate = (await this.#options.chooseVersion?.(options)) ?? null;
			if (candidate === null || candidate.agreementId !== undefined || !Number.isSafeInteger(candidate.documentId) || Number(candidate.documentId) <= 0 || !Number.isSafeInteger(candidate.versionId) || Number(candidate.versionId) <= 0 || candidate.status !== 'published') {
				return null;
			}
			return {
				documentId: Number(candidate.documentId),
				versionId: Number(candidate.versionId),
				expectedSourceRevision: options.expectedSourceRevision
			};
		}
		onDocumentSaved(handler) {
			const emitter = getEventEmitter();
			const listener = event => {
				const data = event.getData();
				if (data !== null) {
					handler(data);
				}
			};
			emitter.subscribe(DOCUMENT_SAVED_EVENT, listener);
			return () => emitter.unsubscribe(DOCUMENT_SAVED_EVENT, listener);
		}
		notifyDocumentSaved(event) {
			LegalDocument.emitDocumentSaved(event);
		}
	}

	exports.DOCUMENT_SAVED_EVENT = DOCUMENT_SAVED_EVENT;
	exports.LegalDocument = LegalDocument;
	exports.RegistryService = RegistryService;

})(this.BX.Crm = this.BX.Crm || {}, BX.Event, BX, BX.Vue3, BX.SidePanel, BX.UI.System.Typography.Vue, BX.Vue3.Components, BX.UI.System.Input.Vue, BX.UI.System.Checkbox, BX.Main, BX.UI.StepProcessing, BX.UI, BX.UI.Dialogs);
//# sourceMappingURL=legal-document.bundle.js.map
