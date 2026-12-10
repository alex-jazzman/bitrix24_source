/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core_events, main_core, ui_vue3, main_sidepanel, ui_system_typography_vue, ui_vue3_components_button, ui_system_input_vue, main_date) {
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
			BInput: ui_system_input_vue.BInput
		},
		props: {
			view: {
				type: Object,
				required: true
			}
		},
		emits: ['search', 'create', 'edit', 'retry', 'next-page'],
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
			<div v-else class="crm-legal-document-catalog__table-wrap">
				<table>
					<thead><tr>
						<th scope="col">{{ loc('CRM_LEGAL_DOCUMENT_FIELD_NAME') }}</th>
						<th scope="col" data-testid="crm-legal-catalog-column-document-id">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_DOCUMENT_ID') }}</th>
						<th scope="col" data-testid="crm-legal-catalog-column-version-id">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_ID') }}</th>
						<th scope="col" data-testid="crm-legal-catalog-column-version-number">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_NUMBER') }}</th>
						<th scope="col" data-testid="crm-legal-catalog-column-status">
							{{ loc('CRM_LEGAL_DOCUMENT_STATUS') }}</th>
						<th scope="col" data-testid="crm-legal-catalog-column-current-version">
							{{ loc('CRM_LEGAL_DOCUMENT_FIELD_CURRENT_VERSION_ID') }}</th>
						<th scope="col">{{ loc('CRM_LEGAL_DOCUMENT_FIELD_RESPONSIBLE_ID') }}</th>
						<th scope="col">{{ loc('CRM_LEGAL_DOCUMENT_FIELD_TAGS') }}</th>
						<th scope="col" data-testid="crm-legal-catalog-column-forms">
							{{ loc('CRM_LEGAL_DOCUMENT_IN_FORMS') }}</th>
					</tr></thead>
					<tbody><tr v-for="row in view.rows" :key="row.documentId"
						:data-testid="'crm-legal-catalog-row-' + row.documentId" @click="openRow(row, $event)">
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
			loc(key) {
				return main_core.Loc.getMessage(key) || key;
			},
			formatDate(value) {
				const timestamp = Date.parse(value);
				if (Number.isNaN(timestamp)) {
					return value;
				}
				return main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('FORMAT_DATETIME'), Math.floor(timestamp / 1000));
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
						{{ loc('CRM_LEGAL_DOCUMENT_SOURCE_' + form.current.sourceStatus.toUpperCase()) }}
					</TextSm>
					<TextSm :data-testid="'crm-legal-usage-current-version-' + form.formId">
						{{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_NUMBER') }}:
						{{ form.current.versionNumber ?? form.current.versionId }}
					</TextSm>
					<ul>
						<li v-for="(item, index) in form.intervals" :key="item.versionId + '-' + index">
							<TextSm>{{ loc('CRM_LEGAL_DOCUMENT_FIELD_VERSION_ID') }}: {{ item.versionId }}</TextSm>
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
	class LegalDocument {
		#options;
		constructor(options) {
			this.#options = options;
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
			const emitter = getEventEmitter();
			const slider = main_sidepanel.SidePanel.Instance.getSliderByWindow(window);
			const savedListener = () => {
				void refresh();
			};
			emitter.subscribe(DOCUMENT_SAVED_EVENT, savedListener);
			const handlePageHide = event => {
				if (!event.persisted) {
					unmount();
				}
			};
			const unmount = () => {
				if (!unmounted) {
					unmounted = true;
					generation++;
					emitter.unsubscribe(DOCUMENT_SAVED_EVENT, savedListener);
					main_core.Event.unbind(window, 'pagehide', handlePageHide);
					if (slider) {
						main_core_events.EventEmitter.unsubscribe(slider, 'SidePanel.Slider:onDestroy', unmount);
					}
					app.unmount();
				}
			};
			main_core.Event.bind(window, 'pagehide', handlePageHide);
			if (slider) {
				main_core_events.EventEmitter.subscribe(slider, 'SidePanel.Slider:onDestroy', unmount);
			}
			const app = ui_vue3.BitrixVue.createApp(Catalog, {
				view,
				onSearch: filters => {
					view.filters = filters;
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
				<UsageHistory v-if="options.history" :items="options.history" />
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
				nextCursor: options.nextCursor ?? null,
				onNextPage: options.onNextPage
			});
			app.mount(container);
			return {
				unmount: () => app.unmount()
			};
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

})(this.BX.Crm = this.BX.Crm || {}, BX.Event, BX, BX.Vue3, BX.SidePanel, BX.UI.System.Typography.Vue, BX.Vue3.Components, BX.UI.System.Input.Vue, BX.Main);
//# sourceMappingURL=legal-document.bundle.js.map
