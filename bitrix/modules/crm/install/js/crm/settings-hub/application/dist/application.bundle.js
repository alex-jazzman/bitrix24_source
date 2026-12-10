/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
this.BX.Crm.SettingsHub = this.BX.Crm.SettingsHub || {};
(function (exports, main_core, ui_notification, ui_vue3, ui_vue3_mixins_locMixin, ui_system_input_vue, ui_iconSet_api_vue, ui_iconSet_outline, ui_buttons, ui_vue3_components_popup, ui_vue3_components_button, ui_system_label, ui_system_label_vue, ui_vue3_directives_hint, ui_vue3_components_switcher, ui_switcher) {
	'use strict';

	const CrmSettingsHubHubSearch = ui_vue3.defineComponent({
		name: 'CrmSettingsHubHubSearch',
		components: {
			BInput: ui_system_input_vue.BInput
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			modelValue: {
				type: String,
				required: true
			}
		},
		emits: ['update:modelValue', 'clear', 'focus'],
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize
			};
		},
		computed: {
			placeholderText() {
				return this.loc('CRM_SETTINGS_HUB_SEARCH_PLACEHOLDER');
			}
		},
		template: `
		<div
			class="crm-settings-hub-application__search"
			data-testid="crm-settings-hub-application-search-input"
			role="search"
		>
			<BInput
				:model-value="modelValue"
				:placeholder="placeholderText"
				:aria-label="placeholderText"
				type="search"
				:size="InputSize.Lg"
				:design="InputDesign.Grey"
				:with-search="true"
				:with-clear="modelValue !== ''"
				:stretched="true"
				@update:model-value="$emit('update:modelValue', $event)"
				@clear="$emit('clear')"
				@focus="$emit('focus')"
			/>
		</div>
	`
	});

	const CrmSettingsHubHubSidebar = ui_vue3.defineComponent({
		name: 'CrmSettingsHubHubSidebar',
		components: {
			CrmSettingsHubHubSearch
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			sections: {
				type: Array,
				required: true
			},
			selectedId: {
				type: String,
				default: null
			},
			query: {
				type: String,
				required: true
			}
		},
		emits: ['select-section', 'update-query', 'clear-query'],
		computed: {
			menuTitle() {
				return this.loc('CRM_SETTINGS_HUB_TITLE');
			},
			emptyMenuText() {
				return this.loc('CRM_SETTINGS_HUB_MENU_EMPTY');
			}
		},
		template: `
		<aside
			class="crm-settings-hub-application__menu"
			data-testid="crm-settings-hub-application-sidebar"
			:aria-label="menuTitle"
		>
			<div class="crm-settings-hub-application__menu-title">{{ menuTitle }}</div>
			<CrmSettingsHubHubSearch
				:model-value="query"
				@update:model-value="$emit('update-query', $event)"
				@clear="$emit('clear-query')"
			/>
			<nav
				class="crm-settings-hub-application__menu-list"
				data-testid="crm-settings-hub-application-sidebar-menu-list"
			>
				<button
					v-for="section in sections"
					:key="section.id"
					type="button"
					class="crm-settings-hub-application__menu-item"
					:class="{ '--active': section.id === selectedId }"
					:data-testid="'crm-settings-hub-application-menu-' + section.id"
					:aria-current="section.id === selectedId ? 'page' : null"
					@click="section.id !== selectedId && $emit('select-section', section.id)"
				>
					<span class="crm-settings-hub-application__menu-text">{{ section.title }}</span>
				</button>
				<div v-if="sections.length === 0" class="crm-settings-hub-application__menu-empty">
					{{ emptyMenuText }}
				</div>
			</nav>
		</aside>
	`
	});

	const CrmSettingsHubCapabilityGroup = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCapabilityGroup',
		props: {
			group: {
				type: Object,
				required: true
			},
			activeCapabilityId: {
				type: String,
				default: null
			},
			selectedSectionId: {
				type: String,
				default: null
			},
			query: {
				type: String,
				required: true
			}
		},
		emits: ['select-capability', 'content-sections-change', 'activate'],
		computed: {
			captionId() {
				return `crm-settings-hub-cap-group-${this.group.id}`;
			}
		},
		template: `
		<section
			v-if="group.capabilities.length > 0"
			class="crm-settings-hub-application__cap-group"
			:data-testid="'crm-settings-hub-application-capability-group-' + group.id"
			:aria-labelledby="captionId"
		>
			<h2 :id="captionId" class="crm-settings-hub-application__cap-caption">{{ group.title }}</h2>
			<div
				class="crm-settings-hub-application__cap-grid"
				:data-testid="'crm-settings-hub-application-capability-grid-' + group.id"
			>
				<component
					v-for="capability in group.capabilities"
					:key="capability.id"
					:is="capability.component"
					:capability="capability"
					:active-capability-id="activeCapabilityId"
					:selected-section-id="selectedSectionId"
					:query="query"
					@select-capability="$emit('select-capability', $event)"
					@content-sections-change="$emit('content-sections-change', $event)"
					@activate="$emit('activate', $event)"
				/>
			</div>
		</section>
	`
	});

	const CrmSettingsHubEmptyState = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEmptyState',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			narrowed: {
				type: Boolean,
				required: true
			}
		},
		emits: ['reset'],
		setup() {
			return {
				searchIcon: ui_iconSet_api_vue.Outline.SEARCH
			};
		},
		computed: {
			title() {
				return this.loc(this.narrowed ? 'CRM_SETTINGS_HUB_EMPTY_SEARCH_TITLE' : 'CRM_SETTINGS_HUB_EMPTY_SECTION_TITLE');
			},
			text() {
				return this.loc(this.narrowed ? 'CRM_SETTINGS_HUB_EMPTY_SEARCH_TEXT' : 'CRM_SETTINGS_HUB_EMPTY_SECTION_TEXT');
			},
			resetText() {
				return this.loc('CRM_SETTINGS_HUB_SEARCH_RESET');
			}
		},
		template: `
		<div
			class="crm-settings-hub-application__empty"
			data-testid="crm-settings-hub-application-empty-state"
			role="status"
		>
			<BIcon :name="searchIcon" class="crm-settings-hub-application__empty-icon"/>
			<span class="crm-settings-hub-application__empty-title">{{ title }}</span>
			<span class="crm-settings-hub-application__empty-text">{{ text }}</span>
			<button
				v-if="narrowed"
				type="button"
				class="ui-btn ui-btn-light-border ui-btn-sm crm-settings-hub-application__empty-reset"
				data-testid="crm-settings-hub-application-empty-state-reset"
				@click="$emit('reset')"
			>
				{{ resetText }}
			</button>
		</div>
	`
	});

	const CrmSettingsHubGptPrompt = ui_vue3.defineComponent({
		name: 'CrmSettingsHubGptPrompt',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			label() {
				return this.loc('CRM_SETTINGS_HUB_GPT_LABEL');
			},
			placeholder() {
				return this.loc('CRM_SETTINGS_HUB_GPT_PLACEHOLDER');
			},
			actionText() {
				return this.loc('CRM_SETTINGS_HUB_GPT_ASK');
			},
			hint() {
				return this.loc('CRM_SETTINGS_HUB_GPT_HINT');
			}
		},
		template: `
		<div class="crm-settings-hub-application__gpt">
			<span class="crm-settings-hub-application__gpt-label">{{ label }}</span>
			<div class="crm-settings-hub-application__gpt-field">
				<BIcon :name="Outline.AI_STARS_QUESTION" class="crm-settings-hub-application__gpt-icon"/>
				<span class="crm-settings-hub-application__gpt-placeholder">{{ placeholder }}</span>
				<span class="crm-settings-hub-application__gpt-ask" aria-disabled="true">
					<BIcon :name="Outline.MAGIC_WAND" class="crm-settings-hub-application__gpt-ask-icon"/>
					<span>{{ actionText }}</span>
				</span>
			</div>
			<span class="crm-settings-hub-application__gpt-hint">{{ hint }}</span>
		</div>
	`
	});

	const emptyChangeHandler = () => {};
	function composeNavigationSearchText(title, optionKey, note, why) {
		return [title, optionKey, note, why].filter(value => value !== null && value !== '').join(' ');
	}
	class HubFilter {
		#query = '';
		#capability = null;
		#onChange;
		constructor(onChange = emptyChangeHandler) {
			this.#onChange = onChange;
		}
		get query() {
			return this.#query;
		}
		get capability() {
			return this.#capability;
		}
		setQuery(value) {
			const query = value.trim();
			if (query === this.#query) {
				return;
			}
			this.#query = query;
			this.#notify();
		}
		setCapability(capability) {
			if (capability.id.trim() === '') {
				return;
			}
			if (this.#capability === capability && this.#query === '') {
				return;
			}
			this.#capability = capability;
			this.#query = '';
			this.#notify();
		}
		reset() {
			if (this.#query === '') {
				return;
			}
			this.#query = '';
			this.#notify();
		}
		clearCapability() {
			if (this.#capability === null) {
				return;
			}
			this.#capability = null;
			this.#notify();
		}
		matchesCapability(capability) {
			return this.#matchesText(`${capability.title} ${capability.task}`);
		}
		matchesSetting(setting) {
			return this.#query === '' || this.#matchesText(setting.searchText);
		}
		filterBlock(title, settings) {
			const blockMatchesQuery = this.#query !== '' && this.#matchesText(title);
			const matchingIds = new Set();
			settings.forEach(setting => {
				const matches = blockMatchesQuery || this.matchesSetting(setting);
				if (!matches) {
					return;
				}
				matchingIds.add(setting.id);
				if (setting.parentId !== undefined) {
					matchingIds.add(setting.parentId);
				}
			});
			return settings.filter(setting => matchingIds.has(setting.id));
		}
		#matchesText(value) {
			const query = this.#query.toLowerCase();
			return value.toLowerCase().includes(query);
		}
		#notify() {
			this.#onChange({
				query: this.#query,
				capability: this.#capability
			});
		}
	}

	const CrmSettingsHubCapabilitiesPanel = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCapabilitiesPanel',
		components: {
			CrmSettingsHubCapabilityGroup,
			CrmSettingsHubEmptyState,
			CrmSettingsHubGptPrompt
		},
		props: {
			section: {
				type: Object,
				required: true
			},
			query: {
				type: String,
				required: true
			},
			activeCapabilityId: {
				type: String,
				default: null
			},
			selectedSectionId: {
				type: String,
				default: null
			}
		},
		emits: ['select-capability', 'content-sections-change', 'activate', 'reset-search'],
		computed: {
			activeCapability() {
				if (this.activeCapabilityId === null) {
					return null;
				}
				for (const group of this.section.catalog.groups) {
					const capability = group.capabilities.find(({
						id
					}) => id === this.activeCapabilityId);
					if (capability !== undefined) {
						return capability;
					}
				}
				return null;
			},
			titleId() {
				return 'crm-settings-hub-application-capabilities-title';
			},
			visibleGroups() {
				const filter = new HubFilter();
				filter.setQuery(this.query);
				return this.section.catalog.groups.map(group => ({
					...group,
					capabilities: group.capabilities.filter(capability => filter.matchesCapability(capability))
				})).filter(group => group.capabilities.length > 0);
			}
		},
		template: `
		<component
			v-if="activeCapability"
			:is="activeCapability.component"
			:capability="activeCapability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		/>
		<div
			v-else-if="activeCapabilityId === null"
			class="crm-settings-hub-application__catalog"
			data-testid="crm-settings-hub-application-capabilities-catalog"
		>
			<h1
				:id="titleId"
				class="crm-settings-hub-application__title crm-settings-hub-application__sr-only"
			>
				{{ section.title }}
			</h1>
			<CrmSettingsHubGptPrompt/>
			<CrmSettingsHubCapabilityGroup
				v-for="group in visibleGroups"
				:key="group.id"
				:group="group"
				:active-capability-id="activeCapabilityId"
				:selected-section-id="selectedSectionId"
				:query="query"
				@select-capability="$emit('select-capability', $event)"
				@content-sections-change="$emit('content-sections-change', $event)"
				@activate="$emit('activate', $event)"
			/>
			<CrmSettingsHubEmptyState
				v-if="visibleGroups.length === 0"
				:narrowed="query !== ''"
				@reset="$emit('reset-search')"
			/>
		</div>
	`
	});

	const CrmSettingsHubActiveCapabilityChip = ui_vue3.defineComponent({
		name: 'CrmSettingsHubActiveCapabilityChip',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			title: {
				type: String,
				required: true
			}
		},
		emits: ['clear'],
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			prefixText() {
				return this.loc('CRM_SETTINGS_HUB_ACTIVE_PREFIX');
			},
			clearText() {
				return this.loc('CRM_SETTINGS_HUB_ACTIVE_CLEAR');
			}
		},
		template: `
		<div
			class="crm-settings-hub-application__active"
			data-testid="crm-settings-hub-application-active-capability"
		>
			<span class="crm-settings-hub-application__active-label">{{ prefixText }}</span>
			<span class="crm-settings-hub-application__active-title">{{ title }}</span>
			<button
				type="button"
				class="crm-settings-hub-application__active-clear"
				data-testid="crm-settings-hub-application-active-capability-clear"
				:aria-label="clearText"
				:title="clearText"
				@click="$emit('clear')"
			>
				<BIcon :name="Outline.CROSS_M" class="crm-settings-hub-application__active-clear-icon"/>
			</button>
		</div>
	`
	});

	const navigation = {
		kind: 'navigation'
	};
	const aiTuningMutationGroup = 'ai:tuning';
	function v2(id, valuePath) {
		return {
			kind: 'v2',
			id,
			valuePath
		};
	}
	function aiTuning(id) {
		return {
			kind: 'v2',
			id,
			mutationGroup: aiTuningMutationGroup
		};
	}
	const settingBindingRegistry = new Map([['enable_slider', v2('crm.layout.slider.enabled')], ['enable_user_name_sorting', v2('crm.layout.user_name_sorting.enabled')], ['lead_opened_flag', v2('crm.lead.opened')], ['lead_default_list_view', v2('crm.lead.default_list_view')], ['file_previewer', v2('crm.layout.file_previewer.enabled')], ['livefeed_merge', v2('crm.livefeed.merge.enabled')], ['activity_default_list_view', v2('crm.activity.default_list_view')], ['enable_auto_gen_rc', v2('crm.lead.return_customer_auto_generation.enabled')], ['enable_auto_using_finished_lead', v2('crm.lead.finished_for_return_customer.enabled')], ['contact_opened_flag', v2('crm.contact.opened')], ['contact_default_list_view', v2('crm.contact.default_list_view')], ['company_opened_flag', v2('crm.company.opened')], ['company_default_list_view', v2('crm.company.default_list_view')], ['deal_opened_flag', v2('crm.deal.opened')], ['deal_default_list_view', v2('crm.deal.default_list_view')], ['enable_close_date_sync', v2('crm.deal.close_date_sync.enabled')], ['deal_days_before_close', v2('crm.deal.days_before_close')], ['invoice_default_list_view', v2('crm.invoice.default_list_view')], ['quote_days_before_close', v2('crm.quote.days_before_close')], ['smart_invoice_days_before_close', v2('crm.smart_invoice.days_before_close')], ['legacy_invoice', v2('crm.invoice.legacy.enabled')], ['public_invoice_signature', v2('crm.invoice.public_bitrix24_signature.enabled')], ['quote_opened_flag', v2('crm.quote.opened')], ['conversion_enable_autocreate', v2('crm.conversion.autocreation.enabled')], ['crm_sender', v2('crm.notifications.sender')], ['rest_enable_req_uf_check', v2('crm.rest.required_user_field_check.enabled')], ['is_create_calendar_event_for_call', v2('crm.activity.call_creates_calendar_event.enabled')], ['act_cal_show_compl_call', v2('crm.activity.calendar.completed_calls.displayed')], ['act_cal_show_compl_meeting', v2('crm.activity.calendar.completed_meetings.displayed')], ['act_cal_keep_reassign_call', v2('crm.activity.calendar.reassigned_calls.kept')], ['act_cal_keep_reassign_meeting', v2('crm.activity.calendar.reassigned_meetings.kept')], ['act_task_keep_unbound', v2('crm.activity.unbound_tasks.kept')], ['is_counters_use_activity_responsible', v2('crm.counter.activity_responsible.used')], ['activityless_items_counter', v2('crm.counter.activityless_items.included')], ['lead_act_completion_cfg', v2('crm.lead.conversion.completed_activity_provider_codes')], ['activity_remove_entity_badges_interval_days', v2('crm.activity.entity_badge_removal_days')], ['act_mark_fwd_emai_outgoing', v2('crm.activity.forwarded_email_as_outgoing.enabled')], ['activity_enable_unconnected_recipients', v2('crm.activity.unconnected_recipients.enabled')], ['activity_outgoing_email_owner_type', v2('crm.activity.outgoing_email_owner_type')], ['email_service_code_allocation', v2('crm.email.service_code_allocation')], ['enable_b24_email_sign', v2('crm.email.bitrix24_signature.enabled')], ['history_enable_export_event', v2('crm.history.export_event.enabled')], ['history_enable_view_event', v2('crm.history.view_event.enabled')], ['history_view_event_group_interval', v2('crm.history.view_event_grouping_interval')], ['history_enable_lead_rm_event', v2('crm.history.lead_deletion_event.enabled')], ['history_enable_contact_rm_event', v2('crm.history.contact_deletion_event.enabled')], ['history_enable_company_rm_event', v2('crm.history.company_deletion_event.enabled')], ['history_enable_deal_rm_event', v2('crm.history.deal_deletion_event.enabled')], ['history_enable_quote_rm_event', v2('crm.history.quote_deletion_event.enabled')], ['prsn_nm_frmt_id', v2('crm.format.person_name')], ['callto_frmt', v2('crm.format.callto', 'format')], ['callto_url_template', v2('crm.format.callto', 'urlTemplate')], ['callto_click_handler', v2('crm.format.callto', 'clickHandler')], ['callto_normalize_number', v2('crm.format.callto', 'normalizeNumber')], ['enable_simple_time_format', v2('crm.format.simple_time.enabled')], ['ent_addr_frmt_id', v2('crm.format.entity_address')], ['dup_ctrl_lead', v2('crm.duplicate_control.lead.enabled')], ['dup_ctrl_contact', v2('crm.duplicate_control.contact.enabled')], ['dup_ctrl_company', v2('crm.duplicate_control.company.enabled')], ['enable_depricated_statuses', v2('crm.status.deprecated.enabled')], ['enable_lead_recycle_bin', v2('crm.recycle_bin.lead.enabled')], ['enable_contact_recycle_bin', v2('crm.recycle_bin.contact.enabled')], ['enable_company_recycle_bin', v2('crm.recycle_bin.company.enabled')], ['enable_deal_recycle_bin', v2('crm.recycle_bin.deal.enabled')], ['recyclebin_ttl', v2('crm.recycle_bin.ttl_days')], ['full_catalog', v2('crm.layout.full_catalog.enabled')], ['commodity_item_creation', v2('crm.product.entity_commodity_item_creation.enabled')], ['lead_product_rows_export', v2('crm.lead.product_rows_export.enabled')], ['deal_product_rows_export', v2('crm.deal.product_rows_export.enabled')], ['permissions', navigation], ['bizproc', navigation], ['deal_automation', navigation], ['lead_automation', navigation], ['order_automation', navigation], ['currencies', navigation], ['measures', navigation], ['product_props', navigation], ['taxes', navigation], ['integrations', navigation], ['mail_sendsave', navigation], ['mail_templates', navigation], ['mail_tracker', navigation], ['sms_limits', navigation], ['sms_marketplace', navigation], ['doc_numerators', navigation], ['my_companies_requisites', navigation], ['numerator_invoices_old', navigation], ['numerator_invoices', navigation], ['numerator_quotes', navigation], ['payment_marketplace', navigation], ['payment_systems', navigation], ['requisites_templates', navigation], ['volume', navigation], ['crm_migration', navigation], ['external_sale', navigation], ['integrations_1c', navigation], ['integrations_sms', navigation], ['app_configuration', navigation], ['marketplace', navigation], ['analytics_reports', navigation], ['directories', navigation], ['locations', navigation], ['pipelines', navigation], ['stop_list', navigation], ['user_fields', navigation], ['ai_call_processing_auto', v2('crm.copilot.call_processing.automatic.enabled')], ['copilot_analyze_communication', aiTuning('crm.copilot.analyze_communication.enabled')], ['copilot_call_assessment', aiTuning('crm.copilot.call_assessment.enabled')], ['copilot_fill_crm_text', aiTuning('crm.copilot.fill_crm_text.enabled')], ['copilot_fill_item_from_call', aiTuning('crm.copilot.fill_item_from_call.enabled')], ['copilot_fill_fields_lead', v2('crm.copilot.fill_fields.lead.enabled')], ['copilot_fill_fields_contact', v2('crm.copilot.fill_fields.contact.enabled')], ['copilot_fill_fields_company', v2('crm.copilot.fill_fields.company.enabled')], ['copilot_fill_fields_deal', v2('crm.copilot.fill_fields.deal.enabled')], ['copilot_message_sender_editor', aiTuning('crm.copilot.message_sender_editor.enabled')], ['copilot_repeat_sale', aiTuning('crm.copilot.repeat_sale.enabled')], ['copilot_summarize', aiTuning('crm.copilot.summarize.enabled')]]);

	function fail$1(path, message) {
		throw new TypeError(`Invalid settings presentation at ${path}: ${message}`);
	}
	function isPlainRecord(value) {
		return main_core.Type.isPlainObject(value);
	}
	function readRecord$1(value, path) {
		return isPlainRecord(value) ? value : fail$1(path, 'plain object expected');
	}
	function assertExactKeys$1(record, keys, path) {
		const actualKeys = Object.keys(record);
		if (actualKeys.length !== keys.length || actualKeys.some(key => !keys.includes(key))) {
			fail$1(path, `expected fields ${keys.join(', ')}`);
		}
	}
	function readString(value, path) {
		return main_core.Type.isString(value) ? value : fail$1(path, 'string expected');
	}
	function readNonEmptyString(value, path) {
		const result = readString(value, path);
		return result === '' ? fail$1(path, 'non-empty string expected') : result;
	}
	function readNullableString(value, path) {
		return value === null ? null : readString(value, path);
	}
	function readBoolean(value, path) {
		return main_core.Type.isBoolean(value) ? value : fail$1(path, 'boolean expected');
	}
	function readInteger(value, path) {
		return Number.isInteger(value) ? value : fail$1(path, 'integer expected');
	}
	function readNullableInteger(value, path) {
		return value === null ? null : readInteger(value, path);
	}
	function parseScalarValue(value, path) {
		if (main_core.Type.isBoolean(value) || main_core.Type.isString(value)) {
			return value;
		}
		return readInteger(value, path);
	}
	function parseOption(value, path) {
		const option = readRecord$1(value, path);
		assertExactKeys$1(option, ['value', 'title', 'description'], path);
		return {
			value: parseScalarValue(option.value, `${path}.value`),
			title: readString(option.title, `${path}.title`),
			description: readNullableString(option.description, `${path}.description`)
		};
	}
	function parseOptions(value, path) {
		if (!Array.isArray(value) || value.length === 0) {
			fail$1(path, 'non-empty options list expected');
		}
		const options = value.map((option, index) => parseOption(option, `${path}[${index}]`));
		for (const [index, option] of options.entries()) {
			if (options.slice(0, index).some(existing => existing.value === option.value)) {
				fail$1(`${path}[${index}].value`, 'duplicate option value');
			}
		}
		return options;
	}
	function parseObjectField(value, path) {
		const field = readRecord$1(value, path);
		assertExactKeys$1(field, ['id', 'title', 'description', 'note', 'optionKey', 'searchText', 'required', 'schema'], path);
		return {
			id: readNonEmptyString(field.id, `${path}.id`),
			title: readString(field.title, `${path}.title`),
			description: readNullableString(field.description, `${path}.description`),
			note: readNullableString(field.note, `${path}.note`),
			optionKey: readNullableString(field.optionKey, `${path}.optionKey`),
			searchText: readString(field.searchText, `${path}.searchText`),
			required: readBoolean(field.required, `${path}.required`),
			schema: parseSettingSchema(field.schema, `${path}.schema`)
		};
	}
	function parseIntegerSchema(schema, path) {
		assertExactKeys$1(schema, ['type', 'min', 'max', 'step'], path);
		const min = readNullableInteger(schema.min, `${path}.min`);
		const max = readNullableInteger(schema.max, `${path}.max`);
		const step = readInteger(schema.step, `${path}.step`);
		if (step < 1 || min !== null && max !== null && min > max) {
			fail$1(path, 'invalid integer constraints');
		}
		return {
			type: 'integer',
			min,
			max,
			step
		};
	}
	function parseStringSchema(schema, path) {
		assertExactKeys$1(schema, ['type', 'minLength', 'maxLength'], path);
		const minLength = readNullableInteger(schema.minLength, `${path}.minLength`);
		const maxLength = readNullableInteger(schema.maxLength, `${path}.maxLength`);
		if (minLength !== null && minLength < 0 || maxLength !== null && maxLength < 0 || minLength !== null && maxLength !== null && minLength > maxLength) {
			fail$1(path, 'invalid string constraints');
		}
		return {
			type: 'string',
			minLength,
			maxLength
		};
	}
	function parseObjectSchema(schema, path) {
		assertExactKeys$1(schema, ['type', 'fields'], path);
		if (!Array.isArray(schema.fields) || schema.fields.length === 0) {
			fail$1(`${path}.fields`, 'non-empty fields list expected');
		}
		const fields = schema.fields.map((field, index) => parseObjectField(field, `${path}.fields[${index}]`));
		for (const [index, field] of fields.entries()) {
			if (fields.slice(0, index).some(existing => existing.id === field.id)) {
				fail$1(`${path}.fields[${index}].id`, 'duplicate object field');
			}
		}
		return {
			type: 'object',
			fields
		};
	}
	function parseSettingSchema(value, path) {
		const schema = readRecord$1(value, path);
		const type = readString(schema.type, `${path}.type`);
		switch (type) {
			case 'boolean':
				assertExactKeys$1(schema, ['type'], path);
				return {
					type
				};
			case 'integer':
				return parseIntegerSchema(schema, path);
			case 'string':
				return parseStringSchema(schema, path);
			case 'select':
			case 'multiSelect':
				assertExactKeys$1(schema, ['type', 'options'], path);
				return {
					type,
					options: parseOptions(schema.options, `${path}.options`)
				};
			case 'object':
				return parseObjectSchema(schema, path);
			default:
				return fail$1(`${path}.type`, `unknown schema type "${type}"`);
		}
	}
	function parseIntegerValue(value, schema, path) {
		const integer = readInteger(value, path);
		const stepBase = schema.min ?? 0;
		if (schema.min !== null && integer < schema.min || schema.max !== null && integer > schema.max || (integer - stepBase) % schema.step !== 0) {
			fail$1(path, 'integer violates schema constraints');
		}
		return integer;
	}
	function parseStringValue(value, schema, path) {
		const string = readString(value, path);
		const length = [...string].length;
		if (schema.minLength !== null && length < schema.minLength || schema.maxLength !== null && length > schema.maxLength) {
			fail$1(path, 'string violates schema constraints');
		}
		return string;
	}
	function parseSelectValue(value, schema, path) {
		const scalar = parseScalarValue(value, path);
		if (!schema.options.some(option => option.value === scalar)) {
			fail$1(path, 'value is not an allowed option');
		}
		return scalar;
	}
	function parseMultiSelectValue(value, schema, path) {
		if (!Array.isArray(value)) {
			fail$1(path, 'list expected');
		}
		const result = value.map((item, index) => parseScalarValue(item, `${path}[${index}]`));
		for (const [index, item] of result.entries()) {
			if (!schema.options.some(option => option.value === item)) {
				fail$1(`${path}[${index}]`, 'value is not an allowed option');
			}
			if (result.slice(0, index).includes(item)) {
				fail$1(`${path}[${index}]`, 'duplicate value');
			}
		}
		return result;
	}
	function parseObjectValue(value, schema, path) {
		const object = readRecord$1(value, path);
		const fieldsById = new Map(schema.fields.map(field => [field.id, field]));
		for (const id of Object.keys(object)) {
			if (!fieldsById.has(id)) {
				fail$1(`${path}.${id}`, 'unknown object field');
			}
		}
		const result = {};
		for (const field of schema.fields) {
			if (!Object.hasOwn(object, field.id)) {
				if (field.required) {
					fail$1(`${path}.${field.id}`, 'required object field is missing');
				}
				continue;
			}
			result[field.id] = parseValue(object[field.id], field.schema, `${path}.${field.id}`);
		}
		return result;
	}
	function parseValue(value, schema, path) {
		switch (schema.type) {
			case 'boolean':
				return readBoolean(value, path);
			case 'integer':
				return parseIntegerValue(value, schema, path);
			case 'string':
				return parseStringValue(value, schema, path);
			case 'select':
				return parseSelectValue(value, schema, path);
			case 'multiSelect':
				return parseMultiSelectValue(value, schema, path);
			case 'object':
				return parseObjectValue(value, schema, path);
			default:
				return fail$1(path, 'unknown schema type');
		}
	}
	function parseSettingPresentation(value, path) {
		const setting = readRecord$1(value, path);
		assertExactKeys$1(setting, ['id', 'value', 'visible', 'editable', 'disabledReason', 'meta'], path);
		if (setting.visible !== true) {
			fail$1(`${path}.visible`, 'literal true expected');
		}
		const editable = readBoolean(setting.editable, `${path}.editable`);
		const disabledReason = setting.disabledReason === null ? null : readString(setting.disabledReason, `${path}.disabledReason`);
		if (editable ? disabledReason !== null : disabledReason === null || disabledReason.trim() === '') {
			fail$1(`${path}.disabledReason`, 'incompatible with editable');
		}
		const meta = readRecord$1(setting.meta, `${path}.meta`);
		assertExactKeys$1(meta, ['title', 'description', 'note', 'optionKey', 'searchText', 'schema'], `${path}.meta`);
		const schema = parseSettingSchema(meta.schema, `${path}.meta.schema`);
		return {
			id: readNonEmptyString(setting.id, `${path}.id`),
			value: parseValue(setting.value, schema, `${path}.value`),
			visible: true,
			editable,
			disabledReason,
			meta: {
				title: readString(meta.title, `${path}.meta.title`),
				description: readNullableString(meta.description, `${path}.meta.description`),
				note: readNullableString(meta.note, `${path}.meta.note`),
				optionKey: readNullableString(meta.optionKey, `${path}.meta.optionKey`),
				searchText: readString(meta.searchText, `${path}.meta.searchText`),
				schema
			}
		};
	}
	function parseSettingsPresentation(value) {
		const presentation = readRecord$1(value, 'root');
		assertExactKeys$1(presentation, ['settings'], 'root');
		if (!Array.isArray(presentation.settings)) {
			fail$1('root.settings', 'list expected');
		}
		const settings = presentation.settings.map((setting, index) => parseSettingPresentation(setting, `root.settings[${index}]`));
		const ids = new Set();
		for (const setting of settings) {
			if (ids.has(setting.id)) {
				fail$1('root.settings', `duplicate setting id "${setting.id}"`);
			}
			ids.add(setting.id);
		}
		return {
			settings
		};
	}
	function getProjectedSetting(setting, valuePath) {
		if (valuePath === undefined) {
			return {
				value: setting.value,
				title: setting.meta.title,
				description: setting.meta.description,
				note: setting.meta.note,
				optionKey: setting.meta.optionKey,
				searchText: setting.meta.searchText,
				schema: setting.meta.schema
			};
		}
		if (setting.meta.schema.type !== 'object' || !isPlainRecord(setting.value)) {
			return fail$1(setting.id, `object schema expected for value path "${valuePath}"`);
		}
		const field = setting.meta.schema.fields.find(item => item.id === valuePath);
		if (field === undefined || !Object.hasOwn(setting.value, valuePath)) {
			return fail$1(setting.id, `value path "${valuePath}" is missing`);
		}
		return {
			value: setting.value[valuePath],
			title: field.title,
			description: field.description,
			note: field.note,
			optionKey: field.optionKey,
			searchText: field.searchText,
			schema: field.schema
		};
	}
	function createHydratedState(setting, binding) {
		const projected = getProjectedSetting(setting, binding.valuePath);
		const commonState = {
			state: 'explicit',
			raw: projected.value,
			id: setting.id,
			valuePath: binding.valuePath,
			editable: setting.editable,
			disabledReason: setting.disabledReason,
			title: projected.title,
			description: projected.description,
			note: projected.note,
			optionKey: projected.optionKey,
			searchText: projected.searchText,
			schema: projected.schema,
			setting
		};
		if (projected.schema.type === 'select') {
			return {
				...commonState,
				label: projected.schema.options.find(option => option.value === projected.value)?.title
			};
		}
		if (projected.schema.type === 'string' || projected.schema.type === 'integer') {
			return {
				...commonState,
				label: String(projected.value)
			};
		}
		if (projected.schema.type === 'multiSelect' && Array.isArray(projected.value)) {
			const selectedValues = projected.value;
			return {
				...commonState,
				matrix: {
					types: projected.schema.options.map(option => ({
						id: String(option.value),
						name: option.title,
						checked: selectedValues.includes(option.value)
					}))
				}
			};
		}
		return commonState;
	}
	function hydrateSettingsPresentation(value) {
		const presentation = parseSettingsPresentation(value);
		const settingsById = new Map(presentation.settings.map(setting => [setting.id, setting]));
		const settingsState = {};
		const visibleSettingIds = new Set();
		for (const [id, binding] of settingBindingRegistry) {
			if (binding.kind === 'navigation') {
				visibleSettingIds.add(id);
				continue;
			}
			if (binding.kind === 'unsupported') {
				continue;
			}
			const setting = settingsById.get(binding.id);
			if (setting === undefined) {
				continue;
			}
			settingsState[id] = createHydratedState(setting, binding);
			visibleSettingIds.add(id);
		}
		return {
			presentation,
			settingsById,
			settingsState,
			visibleSettingIds
		};
	}

	const settingsStateKey = Symbol('crm-settings-hub-settings-state');
	const unknownSettingState = {
		state: 'undefined'
	};
	const ignoreUpdate = async () => {};
	function isHydratedPresentation(value) {
		return 'settingsById' in value && value.settingsById instanceof Map;
	}
	function isPresentation(value) {
		return 'settings' in value && Array.isArray(value.settings);
	}
	function isRuntimeContext(value) {
		if (!('get' in value) || !('update' in value) || !('isPending' in value)) {
			return false;
		}
		return main_core.Type.isFunction(value.get) && main_core.Type.isFunction(value.update) && main_core.Type.isFunction(value.isPending);
	}
	function resolveHydratedPresentation(input) {
		if (isHydratedPresentation(input)) {
			return input;
		}
		return isPresentation(input) ? hydrateSettingsPresentation(input) : null;
	}
	function replacePresentationSetting(presentation, snapshot) {
		const hasSetting = presentation.settings.some(setting => setting.id === snapshot.id);
		const settings = presentation.settings.map(setting => setting.id === snapshot.id ? snapshot : setting);
		return {
			settings: hasSetting ? settings : [...settings, snapshot]
		};
	}
	function updatePendingIds(pendingIds, id, pending) {
		const nextPendingIds = new Set(pendingIds);
		if (pending) {
			nextPendingIds.add(id);
		} else {
			nextPendingIds.delete(id);
		}
		return nextPendingIds;
	}
	function createSettingsStateContext(input, drafts = {}) {
		const initialHydrated = resolveHydratedPresentation(input);
		const hydrated = ui_vue3.shallowRef(initialHydrated);
		const legacyState = ui_vue3.shallowRef(initialHydrated === null ? input : {});
		const pendingIds = ui_vue3.shallowRef(new Set());
		let updateHandler = ignoreUpdate;
		function replacePresentation(presentation) {
			replaceHydratedPresentation(hydrateSettingsPresentation(presentation));
		}
		function replaceHydratedPresentation(presentation) {
			hydrated.value = presentation;
			legacyState.value = {};
		}
		function replaceSetting(snapshot) {
			const current = hydrated.value;
			if (current === null) {
				return;
			}
			replacePresentation(replacePresentationSetting(current.presentation, snapshot));
		}
		const controller = {
			beginDraft: drafts.beginDraft,
			endDraft: drafts.endDraft,
			get(id) {
				return hydrated.value?.settingsState[id] ?? legacyState.value[id] ?? unknownSettingState;
			},
			async update(id, value) {
				await updateHandler(id, value);
			},
			isPending(id) {
				const backendId = hydrated.value?.settingsState[id]?.id;
				return backendId !== undefined && pendingIds.value.has(backendId);
			},
			applyOptimisticValue(id, value) {
				const setting = hydrated.value?.settingsById.get(id);
				if (setting === undefined) {
					throw new TypeError(`Unknown setting id: "${id}"`);
				}
				replaceSetting({
					...setting,
					value
				});
			},
			getHydrated(id) {
				return hydrated.value?.settingsState[id] ?? null;
			},
			getPresentation() {
				return hydrated.value?.presentation ?? null;
			},
			getSearchText(id) {
				const state = hydrated.value?.settingsState[id] ?? legacyState.value[id];
				if (!main_core.Type.isString(state?.searchText)) {
					return '';
				}
				return state.searchText;
			},
			isIdPending(id) {
				return pendingIds.value.has(id);
			},
			isVisible(id) {
				return hydrated.value?.visibleSettingIds.has(id) ?? Object.hasOwn(legacyState.value, id);
			},
			replacePresentation,
			replaceHydratedPresentation,
			restoreSnapshot(snapshot) {
				replaceSetting(snapshot);
			},
			setPending(id, pending) {
				pendingIds.value = updatePendingIds(pendingIds.value, id, pending);
			},
			setUpdateHandler(handler) {
				updateHandler = handler;
			}
		};
		return controller;
	}
	function provideSettingsState(input, drafts = {}) {
		const context = isRuntimeContext(input) ? input : createSettingsStateContext(input, drafts);
		ui_vue3.provide(settingsStateKey, context);
		return context;
	}
	function useSettingsStateContext() {
		const context = ui_vue3.inject(settingsStateKey, null);
		if (context === null) {
			throw new Error('CRM Settings Hub settings state provider is missing');
		}
		return context;
	}
	function useSettingState(id) {
		return useSettingsStateContext().get(id);
	}

	const CrmSettingsHubMatrixDialog = ui_vue3.defineComponent({
		name: 'CrmSettingsHubMatrixDialog',
		components: {
			Popup: ui_vue3_components_popup.Popup,
			UiButton: ui_vue3_components_button.Button
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			settingId: {
				type: String,
				default: null
			},
			matrix: {
				type: Object,
				default: null
			},
			open: {
				type: Boolean,
				required: true
			}
		},
		emits: ['close'],
		setup() {
			return {
				settingsStateContext: useSettingsStateContext(),
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize
			};
		},
		data() {
			return {
				initialSelectedIds: [],
				selectedIds: [],
				draftId: null
			};
		},
		computed: {
			pending() {
				return this.settingId !== null && this.settingsStateContext.isPending(this.settingId);
			},
			controlsDisabled() {
				return this.settingId === null || this.settingsStateContext.get(this.settingId).editable !== true || this.pending;
			},
			popupId() {
				return 'crm-settings-hub-application-matrix-dialog';
			},
			titleId() {
				return `${this.popupId}-title`;
			},
			popupOptions() {
				return {
					id: this.popupId,
					className: 'crm-settings-hub-application-matrix-dialog',
					ariaLabelledBy: this.titleId,
					bindElement: window,
					width: 480,
					overlay: true,
					closeByEsc: true,
					autoHide: true,
					closeIcon: true,
					cacheable: false,
					padding: 0,
					animation: 'fading-slide'
				};
			},
			title() {
				return this.loc('CRM_SETTINGS_HUB_MATRIX_TITLE');
			},
			subtitle() {
				return this.loc('CRM_SETTINGS_HUB_MATRIX_SUBTITLE');
			},
			emptyText() {
				return this.loc('CRM_SETTINGS_HUB_MATRIX_EMPTY');
			},
			isDirty() {
				const initialSelectedIds = this.normalizeSelectedIds(this.initialSelectedIds);
				const selectedIds = this.normalizeSelectedIds(this.selectedIds);
				return initialSelectedIds.length !== selectedIds.length || initialSelectedIds.some((id, index) => id !== selectedIds[index]);
			}
		},
		watch: {
			open: {
				immediate: true,
				handler(isOpen) {
					if (isOpen) {
						this.syncSelection();
					} else {
						this.releaseDraft();
					}
				}
			},
			settingId(id) {
				if (this.draftId !== null && this.draftId !== id) {
					this.releaseDraft();
				}
			},
			matrix() {
				if (this.open && this.draftId === null) {
					this.syncSelection();
				}
			}
		},
		mounted() {
			this.markPopupTestIds();
		},
		updated() {
			this.markPopupTestIds();
		},
		beforeUnmount() {
			this.releaseDraft();
		},
		methods: {
			releaseDraft() {
				if (this.draftId !== null) {
					this.settingsStateContext.endDraft?.(this.draftId);
					this.draftId = null;
				}
			},
			normalizeSelectedIds(selectedIds) {
				const selectedIdsSet = new Set(selectedIds);
				return this.matrix?.types.filter(type => selectedIdsSet.has(type.id)).map(type => type.id) ?? [];
			},
			syncSelection() {
				const selectedIds = this.matrix?.types.filter(type => type.checked === true).map(type => type.id) ?? [];
				this.initialSelectedIds = [...selectedIds];
				this.selectedIds = [...selectedIds];
			},
			isSelected(id) {
				return this.selectedIds.includes(id);
			},
			handleSelectionChange(id, event) {
				if (this.controlsDisabled) {
					return;
				}
				const checked = event.target.checked;
				this.selectedIds = this.normalizeSelectedIds(checked ? [...new Set([...this.selectedIds, id])] : this.selectedIds.filter(selectedId => selectedId !== id));
				if (this.settingId !== null) {
					if (this.isDirty) {
						if (this.draftId === null) {
							this.settingsStateContext.beginDraft?.(this.settingId);
							this.draftId = this.settingId;
						}
					} else {
						this.releaseDraft();
					}
				}
			},
			async handleSave() {
				const settingId = this.settingId;
				if (settingId === null || this.controlsDisabled) {
					return;
				}
				if (!this.isDirty) {
					this.handleCancel();
					return;
				}
				const save = this.settingsStateContext.update(settingId, this.normalizeSelectedIds(this.selectedIds));
				this.releaseDraft();
				try {
					await save;
				} finally {
					this.handleCancel();
				}
			},
			handleCancel() {
				this.releaseDraft();
				this.$emit('close');
			},
			markPopupTestIds() {
				const popup = this.$refs.popup;
				const container = popup?.container;
				if (container instanceof HTMLElement) {
					container.dataset.testid = this.popupId;
					const closeButton = container.querySelector('.popup-window-close-icon');
					if (closeButton !== null) {
						closeButton.dataset.testid = `${this.popupId}-close`;
					}
				}
				const overlay = document.getElementById(`popup-window-overlay-${this.popupId}`);
				if (overlay !== null) {
					overlay.dataset.testid = `${this.popupId}-overlay`;
				}
			}
		},
		template: `
		<Popup
			v-if="open && matrix"
			ref="popup"
			:id="popupId"
			:options="popupOptions"
			@close="handleCancel"
		>
			<div
				class="crm-settings-hub-application__matrix"
				data-testid="crm-settings-hub-application-matrix-dialog-content"
			>
				<div class="crm-settings-hub-application__matrix-header">
					<span :id="titleId" class="crm-settings-hub-application__matrix-title">{{ title }}</span>
					<span class="crm-settings-hub-application__matrix-subtitle">{{ subtitle }}</span>
				</div>
				<div
					v-if="matrix.types.length"
					class="crm-settings-hub-application__matrix-list"
					data-testid="crm-settings-hub-application-matrix-list"
				>
					<label
						v-for="type in matrix.types"
						:key="type.id"
						class="crm-settings-hub-application__matrix-row"
						:data-testid="'crm-settings-hub-application-matrix-row-' + type.id"
					>
						<input
							type="checkbox"
							class="crm-settings-hub-application__matrix-check"
							:data-testid="'crm-settings-hub-application-matrix-checkbox-' + type.id"
							:aria-label="type.name"
							:checked="isSelected(type.id)"
							:disabled="controlsDisabled"
							@change="handleSelectionChange(type.id, $event)"
						>
						<span class="crm-settings-hub-application__matrix-name">{{ type.name }}</span>
					</label>
				</div>
				<div
					v-else
					class="crm-settings-hub-application__matrix-empty"
					data-testid="crm-settings-hub-application-matrix-empty"
				>
					{{ emptyText }}
				</div>
				<div class="crm-settings-hub-application__matrix-actions">
					<UiButton
						:text="loc('UI_BUTTONS_SAVE_BTN_TEXT')"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.FILLED_SUCCESS"
						:disabled="!isDirty || controlsDisabled"
						:loading="pending"
						:dataset="{ testid: 'crm-settings-hub-application-matrix-save' }"
						@click="handleSave"
					/>
					<UiButton
						:text="loc('UI_BUTTONS_CANCEL_BTN_TEXT')"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.PLAIN"
						:disabled="pending"
						:dataset="{ testid: 'crm-settings-hub-application-matrix-cancel' }"
						@click="handleCancel"
					/>
				</div>
			</div>
		</Popup>
	`
	});

	const DEFAULT_SECTION_ICON = 'o-settings';
	const UNSAFE_SECTION_ICON_PATTERN = /[^\da-z-]/g;
	function resolveSectionIcon(icon) {
		const normalizedIcon = icon?.replaceAll(UNSAFE_SECTION_ICON_PATTERN, '') ?? '';
		return normalizedIcon === '' ? DEFAULT_SECTION_ICON : normalizedIcon;
	}

	const CrmSettingsHubSettingsBlock = ui_vue3.defineComponent({
		name: 'CrmSettingsHubSettingsBlock',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			id: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			icon: {
				type: String,
				default: ''
			},
			visible: {
				type: Boolean,
				required: true
			}
		},
		computed: {
			blockTitleId() {
				return `crm-settings-hub-settings-block-${this.id}-title`;
			},
			safeIcon() {
				return resolveSectionIcon(this.icon);
			}
		},
		template: `
		<section
			v-if="visible"
			class="crm-settings-hub-application__settings-block"
			:class="{ '--has-visible-settings': visible }"
			:data-testid="'crm-settings-hub-application-settings-block-' + id"
			role="region"
			:aria-labelledby="blockTitleId"
		>
			<header class="crm-settings-hub-application__settings-block-header">
				<BIcon
					v-if="icon"
					:name="safeIcon"
					class="crm-settings-hub-application__settings-block-icon"
				/>
				<h2
					:id="blockTitleId"
					class="crm-settings-hub-application__settings-block-title"
				>
					{{ title }}
				</h2>
			</header>
			<div
				class="crm-settings-hub-application__settings-block-content"
				:data-testid="'crm-settings-hub-application-settings-block-' + id + '-content'"
			>
				<slot />
			</div>
		</section>
	`
	});

	const independentCopilotChildIds$1 = new Set(['copilot_fill_fields_lead', 'copilot_fill_fields_contact', 'copilot_fill_fields_company', 'copilot_fill_fields_deal']);
	const CrmSettingsHubSettingsGroupPanel = ui_vue3.defineComponent({
		name: 'CrmSettingsHubSettingsGroupPanel',
		components: {
			CrmSettingsHubEmptyState,
			CrmSettingsHubSettingsBlock
		},
		props: {
			section: {
				type: Object,
				required: true
			},
			visibleSettingIds: {
				type: Set,
				required: true
			},
			isNarrowed: {
				type: Boolean,
				required: true
			}
		},
		emits: ['reset-search', 'activate'],
		computed: {
			titleId() {
				return `crm-settings-hub-settings-section-${this.section.id}-title`;
			},
			visibleBlocks() {
				return this.section.blocks.filter(block => this.hasVisibleSettings(block));
			}
		},
		methods: {
			settingProps(setting) {
				if (setting.id === 'activity_enable_unconnected_recipients') {
					return {
						showDependent: this.visibleSettingIds.has('activity_outgoing_email_owner_type')
					};
				}
				return setting.id === 'copilot_fill_item_from_call' ? {
					visibleDependentIds: this.visibleSettingIds
				} : {};
			},
			visibleRootSettings(block) {
				return block.settings.filter(setting => (setting.parentId === undefined || independentCopilotChildIds$1.has(setting.id) && !this.visibleSettingIds.has(setting.parentId)) && this.visibleSettingIds.has(setting.id));
			},
			hasVisibleSettings(block) {
				return this.visibleRootSettings(block).length > 0;
			},
			activate(action) {
				this.$emit('activate', action);
			},
			resetSearch() {
				this.$emit('reset-search');
			}
		},
		template: `
		<div
			class="crm-settings-hub-application__settings-panel"
			data-testid="crm-settings-hub-application-settings-panel"
		>
			<h1 :id="titleId" class="crm-settings-hub-application__title">{{ section.title }}</h1>
			<CrmSettingsHubSettingsBlock
				v-for="block in visibleBlocks"
				:key="block.id"
				:id="block.id"
				:title="block.title"
				:icon="block.icon"
				:visible="true"
			>
				<component
					:is="setting.component"
					v-for="setting in visibleRootSettings(block)"
					:key="setting.id"
					v-bind="settingProps(setting)"
					:data-testid="'crm-settings-hub-application-setting-' + setting.id"
					@activate="activate"
				/>
			</CrmSettingsHubSettingsBlock>
			<CrmSettingsHubEmptyState
				v-if="visibleSettingIds.size === 0"
				:narrowed="isNarrowed"
				@reset="resetSearch"
			/>
		</div>
	`
	});

	const navigationContextKey = Symbol('crm-settings-hub-navigation');
	function createNavigationContext(navigation) {
		const targets = ui_vue3.shallowRef(navigation);
		return {
			get(navigationId) {
				return Object.hasOwn(targets.value, navigationId) ? targets.value[navigationId] : null;
			},
			replaceTargets(nextNavigation) {
				targets.value = nextNavigation;
			}
		};
	}
	function useNavigationContext() {
		const context = ui_vue3.inject(navigationContextKey, null);
		if (context === null) {
			throw new Error('CRM Settings Hub navigation provider is missing');
		}
		return context;
	}

	function fail(path, message) {
		throw new TypeError(`Invalid Settings Hub bootstrap at ${path}: ${message}`);
	}
	function readRecord(value, path) {
		return main_core.Type.isPlainObject(value) ? value : fail(path, 'plain object expected');
	}
	function assertExactKeys(record, keys, path) {
		const actualKeys = Object.keys(record);
		if (actualKeys.length !== keys.length || actualKeys.some(key => !keys.includes(key))) {
			fail(path, `expected fields ${keys.join(', ')}`);
		}
	}
	function parseNavigationTarget(value, path) {
		const target = readRecord(value, path);
		if (target.available === false) {
			assertExactKeys(target, ['available', 'disabledReason', 'restrictionSliderCode'], path);
			if (!main_core.Type.isString(target.disabledReason) || target.disabledReason.trim() === '') {
				return fail(`${path}.disabledReason`, 'non-empty string expected');
			}
			if (target.restrictionSliderCode !== null && (!main_core.Type.isString(target.restrictionSliderCode) || target.restrictionSliderCode.trim() === '')) {
				return fail(`${path}.restrictionSliderCode`, 'null or non-empty string expected');
			}
			return {
				available: false,
				disabledReason: target.disabledReason,
				restrictionSliderCode: target.restrictionSliderCode
			};
		}
		if (target.available !== true) {
			return fail(`${path}.available`, 'boolean expected');
		}
		assertExactKeys(target, ['available', 'url'], path);
		if (!main_core.Type.isString(target.url) || target.url.trim() === '') {
			return fail(`${path}.url`, 'non-empty string expected');
		}
		return {
			available: true,
			url: target.url
		};
	}
	function parseNavigationTargets(value, path) {
		const source = readRecord(value, path);
		const navigation = Object.create(null);
		for (const [navigationId, target] of Object.entries(source)) {
			navigation[navigationId] = parseNavigationTarget(target, `${path}.${navigationId}`);
		}
		return navigation;
	}
	function parseFeatures(value, path) {
		const features = readRecord(value, path);
		assertExactKeys(features, ['capabilitiesEnabled'], path);
		if (!main_core.Type.isBoolean(features.capabilitiesEnabled)) {
			return fail(`${path}.capabilitiesEnabled`, 'boolean expected');
		}
		return {
			capabilitiesEnabled: features.capabilitiesEnabled
		};
	}
	function hydrateSettingsHubBootstrap(value) {
		const bootstrap = readRecord(value, 'root');
		assertExactKeys(bootstrap, ['settings', 'navigation', 'features'], 'root');
		return {
			settings: hydrateSettingsPresentation({
				settings: bootstrap.settings
			}),
			navigation: parseNavigationTargets(bootstrap.navigation, 'root.navigation'),
			features: parseFeatures(bootstrap.features, 'root.features')
		};
	}
	function parseSettingsHubUpdatePresentation(value) {
		const presentation = readRecord(value, 'root');
		assertExactKeys(presentation, ['settings', 'navigation'], 'root');
		return {
			settings: parseSettingsPresentation({
				settings: presentation.settings
			}),
			navigation: parseNavigationTargets(presentation.navigation, 'root.navigation')
		};
	}

	class SettingsPresentationRefreshError extends Error {
		constructor() {
			super('SETTINGS_PRESENTATION_REFRESH_FAILED');
		}
	}

	const LIST_ACTION = 'crm.v2.SettingsHub.list';
	const UPDATE_ACTION = 'crm.v2.SettingsHub.update';
	const PRESENTATION_REFRESH_FAILED = 'SETTINGS_PRESENTATION_REFRESH_FAILED';
	function isPresentationRefreshFailure(reason) {
		if (!main_core.Type.isPlainObject(reason) || !('errors' in reason)) {
			return false;
		}
		const {
			errors
		} = reason;
		return Array.isArray(errors) && errors.some(error => main_core.Type.isPlainObject(error) && 'code' in error && error.code === PRESENTATION_REFRESH_FAILED);
	}
	async function requestUpdate(client, id, value, eventId) {
		try {
			return await client.runAction(UPDATE_ACTION, {
				json: eventId === undefined ? {
					id,
					value
				} : {
					id,
					value,
					eventId
				}
			});
		} catch (error) {
			if (isPresentationRefreshFailure(error)) {
				throw new SettingsPresentationRefreshError();
			}
			throw error;
		}
	}
	class SettingsService {
		#ajaxClient;
		constructor(ajaxClient = main_core.ajax) {
			this.#ajaxClient = ajaxClient;
		}
		async get() {
			const response = await this.#ajaxClient.runAction(LIST_ACTION, {
				json: {}
			});
			return parseSettingsPresentation(response.data.presentation);
		}
		async update(id, value, eventId) {
			const response = await requestUpdate(this.#ajaxClient, id, value, eventId);
			try {
				return parseSettingsHubUpdatePresentation(response.data.presentation);
			} catch {
				throw new SettingsPresentationRefreshError();
			}
		}
	}

	const ignoreUpdateError$1 = () => {};
	const copilotFillFieldIds = new Set(['copilot_fill_fields_lead', 'copilot_fill_fields_contact', 'copilot_fill_fields_company', 'copilot_fill_fields_deal']);
	function isBlockedByCopilotParent(context, id) {
		return copilotFillFieldIds.has(id) && context.isVisible('copilot_fill_item_from_call') && (context.get('copilot_fill_item_from_call').raw !== true || context.isPending('copilot_fill_item_from_call'));
	}
	function isSettingObjectValue(value) {
		return main_core.Type.isPlainObject(value);
	}
	function applyOptimisticValues(presentation, optimisticValues) {
		return {
			settings: presentation.settings.map(setting => {
				const optimisticValue = optimisticValues.get(setting.id);
				return optimisticValue === undefined ? setting : {
					...setting,
					value: optimisticValue
				};
			})
		};
	}
	function hydrateUpdatePresentation(presentation, optimisticValues) {
		try {
			return hydrateSettingsPresentation(applyOptimisticValues(presentation, optimisticValues));
		} catch {
			throw new SettingsPresentationRefreshError();
		}
	}
	function discardQueuedOptimisticValue(context, id, snapshot, optimisticValues) {
		optimisticValues.delete(id);
		context.replaceHydratedPresentation(hydrateUpdatePresentation(snapshot, optimisticValues));
		context.setPending(id, false);
	}
	function skipQueuedUpdate(execution) {
		const {
			context,
			binding,
			id,
			snapshot,
			state
		} = execution;
		const {
			coordinator,
			reservation
		} = execution;
		const current = context.getHydrated(id);
		if (state.refreshRequired) {
			state.optimisticValues.delete(binding.id);
			context.restoreSnapshot(snapshot);
			context.setPending(binding.id, false);
			if (reservation !== undefined) {
				coordinator?.cancelSave(reservation);
			}
			return true;
		}
		const authoritative = state.authoritativePresentation?.settings.find(setting => setting.id === binding.id);
		const lostAccess = state.authoritativePresentation !== null && (authoritative?.editable !== true || !authoritative.visible);
		if (current?.editable !== true || !context.isVisible(id) || lostAccess || isBlockedByCopilotParent(context, id)) {
			if (state.authoritativePresentation !== null && coordinator === null) {
				discardQueuedOptimisticValue(context, binding.id, state.authoritativePresentation, state.optimisticValues);
			}
			state.optimisticValues.delete(binding.id);
			context.setPending(binding.id, false);
			if (reservation !== undefined) {
				coordinator?.cancelSave(reservation);
			}
			return true;
		}
		return false;
	}
	async function runUpdate(execution) {
		if (skipQueuedUpdate(execution)) {
			return;
		}
		const {
			context,
			navigationContext,
			service,
			onError,
			binding,
			value,
			snapshot,
			state
		} = execution;
		const {
			coordinator,
			reservation
		} = execution;
		try {
			if (reservation !== undefined) {
				coordinator?.sentSave(reservation);
			}
			const presentation = await service.update(binding.id, value, reservation?.eventId);
			state.optimisticValues.delete(binding.id);
			const hydrated = hydrateUpdatePresentation(presentation.settings, state.optimisticValues);
			state.authoritativePresentation = presentation.settings;
			if (coordinator === null || reservation === undefined) {
				context.replaceHydratedPresentation(hydrated);
			} else {
				coordinator.finishSave(reservation, presentation.settings);
			}
			navigationContext.replaceTargets(presentation.navigation);
		} catch (error) {
			state.optimisticValues.delete(binding.id);
			if (reservation !== undefined) {
				coordinator?.finishSave(reservation, null);
			}
			if (error instanceof SettingsPresentationRefreshError) {
				state.refreshRequired = true;
				onError('refresh');
			} else {
				context.restoreSnapshot(snapshot);
				onError('write');
			}
		} finally {
			context.setPending(binding.id, false);
		}
	}
	function createUpdateSetting(context, navigationContext, service, onError = ignoreUpdateError$1, coordinator = null) {
		let saveQueue = null;
		const state = {
			optimisticValues: new Map(),
			authoritativePresentation: context.getPresentation(),
			refreshRequired: false
		};
		return async (id, projectedValue) => {
			const binding = settingBindingRegistry.get(id);
			const currentState = context.getHydrated(id);
			if (binding?.kind !== 'v2' || currentState === null || !currentState.editable || context.isIdPending(binding.id) || isBlockedByCopilotParent(context, id) || state.refreshRequired) {
				return;
			}
			if (saveQueue === null) {
				state.authoritativePresentation = context.getPresentation();
			}
			const snapshot = currentState.setting;
			let value = projectedValue;
			if (binding.valuePath !== undefined) {
				if (!isSettingObjectValue(snapshot.value)) {
					return;
				}
				value = {
					...snapshot.value,
					[binding.valuePath]: projectedValue
				};
			}
			try {
				context.applyOptimisticValue(binding.id, value);
			} catch {
				return;
			}
			state.optimisticValues.set(binding.id, value);
			const reservation = coordinator?.reserveSave(coordinator.createEventId());
			const update = () => runUpdate({
				context,
				navigationContext,
				service,
				onError,
				binding,
				id,
				value,
				snapshot,
				state,
				coordinator,
				reservation
			});
			context.setPending(binding.id, true);
			const queued = saveQueue === null ? update() : saveQueue.then(update, update);
			saveQueue = queued;
			await queued;
			if (saveQueue === queued) {
				saveQueue = null;
			}
		};
	}

	function isConfigTargetFollowable(target) {
		if (target.type === 'helper') {
			return target.id.trim() !== '';
		}
		return target.type === 'url' && normalizeSafeUrl(target.href) !== null;
	}
	function activateConfigTarget(target) {
		if (target.type === 'url') {
			const href = normalizeSafeUrl(target.href);
			if (href === null) {
				return false;
			}
			window.location.href = href;
			return true;
		}
		if (target.type === 'helper' && target.id.trim() !== '') {
			const infoHelper = window.top?.BX?.UI?.InfoHelper;
			if (infoHelper?.show) {
				infoHelper.show(target.id);
				return true;
			}
		}
		return false;
	}
	function normalizeSafeUrl(value) {
		const href = value.trim();
		if (href === '' || href.startsWith('//') || href.startsWith('\\') || /\p{Cc}/u.test(href)) {
			return null;
		}
		if (/^https?:\/\//i.test(href)) {
			return href;
		}
		if (/^[a-z][\d+.a-z-]*:/i.test(href)) {
			return null;
		}
		return href;
	}

	const CrmSettingsHubCapabilityCard = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCapabilityCard',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			capability: {
				type: Object,
				required: true
			},
			interactive: {
				type: Boolean,
				required: true
			}
		},
		emits: ['select'],
		computed: {
			safeIcon() {
				return resolveSectionIcon(this.capability.icon);
			},
			interactiveAttributes() {
				return this.interactive ? {
					role: 'button',
					tabindex: 0
				} : {};
			},
			interactiveListeners() {
				return this.interactive ? {
					click: this.handleSelect,
					keydown: this.handleKeydown
				} : {};
			}
		},
		methods: {
			handleSelect() {
				this.$emit('select', this.capability);
			},
			handleKeydown(event) {
				if (!['Enter', ' '].includes(event.key)) {
					return;
				}
				event.preventDefault();
				this.handleSelect();
			}
		},
		template: `
		<div
			class="crm-settings-hub-application__cap-card"
			:class="{ '--clickable': interactive }"
			:data-testid="'crm-settings-hub-application-capability-' + capability.id"
			v-bind="interactiveAttributes"
			v-on="interactiveListeners"
		>
			<div class="crm-settings-hub-application__cap-card-head">
				<span class="crm-settings-hub-application__cap-icon"><BIcon :name="safeIcon"/></span>
			</div>
			<span class="crm-settings-hub-application__cap-title">{{ capability.title }}</span>
			<span class="crm-settings-hub-application__cap-task">{{ capability.task }}</span>
		</div>
	`
	});

	const reasons = new WeakMap();
	function toNativeBinding(element, value) {
		if (!value) {
			return {
				value
			};
		}
		const title = element.querySelector('.crm-settings-hub-application__setting-field-title-text');
		return {
			value: {
				...value,
				popupOptions: {
					ariaLabel: value.text,
					...(title ? {
						bindElement: title
					} : {})
				}
			}
		};
	}
	const unavailableHint = {
		mounted(element, binding) {
			reasons.set(element, binding.value?.text ?? null);
			ui_vue3_directives_hint.hint.mounted(element, toNativeBinding(element, binding.value));
		},
		updated(element, binding) {
			const previousReason = reasons.get(element) ?? null;
			const reason = binding.value?.text ?? null;
			if (previousReason !== reason) {
				ui_vue3_directives_hint.hint.updated(element, toNativeBinding(element, null));
			}
			reasons.set(element, reason);
			ui_vue3_directives_hint.hint.updated(element, toNativeBinding(element, binding.value));
		},
		beforeUnmount(element) {
			ui_vue3_directives_hint.hint.beforeUnmount(element);
			reasons.delete(element);
		}
	};

	const CrmSettingsHubSettingField = ui_vue3.defineComponent({
		name: 'CrmSettingsHubSettingField',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			UiLabel: ui_system_label_vue.Label
		},
		directives: {
			unavailableHint
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			title: {
				type: String,
				required: true
			},
			description: {
				type: String,
				default: ''
			},
			titleId: {
				type: String,
				default: ''
			},
			showChevron: {
				type: Boolean,
				default: false
			},
			unavailable: {
				type: Boolean,
				default: false
			},
			disabledReason: {
				type: String,
				default: null
			}
		},
		setup() {
			return {
				LabelSize: ui_system_label.LabelSize,
				LabelStyle: ui_system_label.LabelStyle,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		computed: {
			hintParams() {
				return this.unavailable && this.disabledReason?.trim() ? {
					text: this.disabledReason
				} : null;
			},
			disabledReasonId() {
				return this.titleId === '' ? null : `${this.titleId}-disabled-reason`;
			},
			hasControl() {
				return Boolean(this.$slots.control);
			},
			unavailableTestId() {
				const titleSuffix = '-title';
				if (this.titleId === '') {
					return null;
				}
				return this.titleId.endsWith(titleSuffix) ? `${this.titleId.slice(0, -titleSuffix.length)}-unavailable` : `${this.titleId}-unavailable`;
			}
		},
		template: `
		<div class="crm-settings-hub-application__setting-field" :class="{ '--no-toggle': !hasControl }">
			<div
				v-unavailable-hint="hintParams"
				class="crm-settings-hub-application__setting-field-header"
				:tabindex="hintParams ? 0 : -1"
				:role="hintParams ? 'group' : null"
				:aria-labelledby="hintParams && titleId ? titleId : null"
				:aria-label="hintParams && !titleId ? title : null"
				:aria-describedby="hintParams ? disabledReasonId : null"
			>
				<slot name="control"/>
				<div :id="titleId || null" class="crm-settings-hub-application__setting-field-title">
					<span class="crm-settings-hub-application__setting-field-title-text">{{ title }}</span>
					<UiLabel
						v-if="unavailable"
						:size="LabelSize.SM"
						:style="LabelStyle.FILLED_NO_ACCENT"
						:value="loc('CRM_SETTINGS_HUB_SETTING_UNAVAILABLE_BADGE')"
						:data-testid="unavailableTestId"
					/>
				</div>
				<BIcon
					v-if="showChevron"
					:name="Outline.CHEVRON_RIGHT_M"
					class="crm-settings-hub-application__setting-field-chevron"
				/>
			</div>
			<span v-if="hintParams && disabledReasonId" :id="disabledReasonId" hidden>{{ disabledReason }}</span>
			<div class="crm-settings-hub-application__setting-field-body">
				<div class="crm-settings-hub-application__setting-field-main">
					<div class="crm-settings-hub-application__setting-field-desc">{{ description }}</div>
					<slot name="value"/><slot name="dependents"/>
				</div>
			</div>
		</div>
	`
	});

	const CrmSettingsHubSettingRow = ui_vue3.defineComponent({
		name: 'CrmSettingsHubSettingRow',
		inheritAttrs: false,
		props: {
			action: {
				type: Object,
				default: null
			},
			disabled: {
				type: Boolean,
				default: false
			}
		},
		emits: ['activate'],
		computed: {
			actionTestId() {
				const rootTestId = this.$attrs['data-testid'];
				return main_core.Type.isString(rootTestId) ? `${rootTestId}-action` : null;
			},
			isFollowable() {
				if (this.disabled || this.action === null) {
					return false;
				}
				return this.action.type === 'matrix' || isConfigTargetFollowable(this.action);
			},
			actionAttributes() {
				if (this.isFollowable) {
					return {
						role: 'button',
						tabindex: 0
					};
				}
				return this.action !== null || this.disabled ? {
					'aria-disabled': 'true'
				} : {};
			},
			actionListeners() {
				return this.isFollowable ? {
					click: this.handleClick,
					keydown: this.handleKeydown
				} : {};
			}
		},
		methods: {
			handleClick(event) {
				if (this.isNestedControl(event)) {
					return;
				}
				event.preventDefault();
				this.emitAction();
			},
			handleKeydown(event) {
				if (this.isNestedControl(event) || !['Enter', ' '].includes(event.key)) {
					return;
				}
				event.preventDefault();
				this.emitAction();
			},
			isNestedControl(event) {
				const target = event.target;
				const currentTarget = event.currentTarget;
				if (!(target instanceof Element) || !(currentTarget instanceof Element) || target === currentTarget) {
					return false;
				}
				const control = target.closest('input, button, select, textarea, [role="switch"], .ui-system-input, .ui-switcher');
				return control !== null && currentTarget.contains(control);
			},
			emitAction() {
				if (this.action !== null) {
					this.$emit('activate', this.action);
				}
			}
		},
		template: `
		<div class="crm-settings-hub-application__settings-row" v-bind="$attrs">
			<div
				class="crm-settings-hub-application__settings-row-action"
				:class="{ '--followable': isFollowable }"
				:data-testid="actionTestId"
				v-bind="actionAttributes"
				v-on="actionListeners"
			>
				<slot/>
			</div>
		</div>
	`
	});

	const CrmSettingsHubConfigSettingView = ui_vue3.defineComponent({
		name: 'CrmSettingsHubConfigSettingView',
		components: {
			CrmSettingsHubSettingField,
			CrmSettingsHubSettingRow
		},
		props: {
			settingId: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			description: {
				type: String,
				default: ''
			},
			target: {
				type: Object,
				default: null
			},
			unavailable: {
				type: Boolean,
				default: false
			},
			disabledReason: {
				type: String,
				default: null
			}
		},
		emits: ['activate'],
		setup(props) {
			const settingsStateContext = useSettingsStateContext();
			ui_vue3.onBeforeMount(() => {
				settingsStateContext.get(props.settingId);
			});
			return {};
		},
		computed: {
			titleId() {
				return `crm-settings-hub-application-setting-${this.settingId}-title`;
			}
		},
		template: `
		<CrmSettingsHubSettingRow :action="target" @activate="$emit('activate', $event)">
			<CrmSettingsHubSettingField
				:title="title"
				:title-id="titleId"
				:description="description"
				:show-chevron="target !== null"
				:unavailable="unavailable || target?.type === 'unavailable'"
				:disabled-reason="disabledReason"
			>
			</CrmSettingsHubSettingField>
		</CrmSettingsHubSettingRow>
	`
	});

	const sidePanelOptionsByNavigationId = {
		'business-processes': {
			cacheable: false,
			allowChangeHistory: false
		},
		currencies: {
			cacheable: false
		},
		taxes: {
			cacheable: false,
			allowChangeHistory: false
		},
		'product-properties': {
			cacheable: false,
			allowChangeHistory: false
		},
		'mail-sendsave': {
			cacheable: false,
			allowChangeHistory: false
		},
		'sms-marketplace': {
			cacheable: false,
			customLeftBoundary: 0
		},
		'sms-integrations': {
			width: 920,
			cacheable: false
		},
		'document-numerators': {
			cacheable: false,
			allowChangeHistory: false
		},
		'smart-invoice-numerator': {
			width: 480
		},
		'legacy-invoice-numerator': {
			width: 480
		},
		'quote-numerator': {
			width: 480
		},
		'payment-systems': {
			cacheable: false,
			allowChangeHistory: false
		},
		'requisite-templates': {
			cacheable: false,
			allowChangeHistory: false
		},
		'external-sale': {
			cacheable: false,
			allowChangeHistory: false
		},
		'exchange-1c': {
			cacheable: false,
			allowChangeHistory: false
		},
		locations: {
			cacheable: false,
			customLeftBoundary: 40
		},
		directories: {
			cacheable: false,
			allowChangeHistory: false,
			customLeftBoundary: 40
		},
		pipelines: {
			cacheable: false,
			allowChangeHistory: false,
			customLeftBoundary: 40
		},
		'user-fields': {
			cacheable: false,
			allowChangeHistory: false
		},
		'analytics-reports': {
			cacheable: false
		},
		'crm-volume': {
			cacheable: false,
			allowChangeHistory: false
		}
	};

	function sanitizeOptions(options) {
		const sanitizedOptions = {};
		if (main_core.Type.isBoolean(options.cacheable)) {
			sanitizedOptions.cacheable = options.cacheable;
		}
		if (main_core.Type.isBoolean(options.allowChangeHistory)) {
			sanitizedOptions.allowChangeHistory = options.allowChangeHistory;
		}
		if (main_core.Type.isNumber(options.width)) {
			sanitizedOptions.width = options.width;
		}
		if (main_core.Type.isNumber(options.customLeftBoundary)) {
			sanitizedOptions.customLeftBoundary = options.customLeftBoundary;
		}
		return sanitizedOptions;
	}
	const CrmSettingsHubSidePanelLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubSidePanelLink',
		components: {
			CrmSettingsHubConfigSettingView
		},
		props: {
			settingId: {
				type: String,
				required: true
			},
			navigationId: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			description: {
				type: String,
				default: ''
			}
		},
		emits: ['activate'],
		setup(props) {
			const navigation = useNavigationContext();
			const navigationTarget = ui_vue3.computed(() => navigation.get(props.navigationId));
			const normalizedUrl = ui_vue3.computed(() => {
				return navigationTarget.value?.available === true ? normalizeSafeUrl(navigationTarget.value.url) : null;
			});
			const unavailable = ui_vue3.computed(() => navigationTarget.value?.available === false);
			const disabledReason = ui_vue3.computed(() => navigationTarget.value?.available === false ? navigationTarget.value.disabledReason : null);
			const target = ui_vue3.computed(() => {
				if (navigationTarget.value?.available === false) {
					const code = navigationTarget.value.restrictionSliderCode;
					return code === null ? {
						type: 'unavailable'
					} : {
						type: 'helper',
						id: code
					};
				}
				return normalizedUrl.value === null ? {
					type: 'unavailable'
				} : {
					type: 'url',
					href: normalizedUrl.value
				};
			});
			const activate = async () => {
				const currentTarget = target.value;
				if (currentTarget.type === 'helper') {
					const exports = await main_core.Runtime.loadExtension('ui.info-helper').catch(() => null);
					if (main_core.Type.isFunction(exports?.InfoHelper?.show)) {
						exports.InfoHelper.show(currentTarget.id);
					}
					return;
				}
				if (currentTarget.type !== 'url') {
					return;
				}
				const url = normalizedUrl.value;
				if (url !== null) {
					const exports = await main_core.Runtime.loadExtension('main.sidepanel').catch(() => null);
					if (!main_core.Type.isFunction(exports?.SidePanel?.Instance?.open)) {
						return;
					}
					exports.SidePanel.Instance.open(url, sanitizeOptions(sidePanelOptionsByNavigationId[props.navigationId] ?? {}));
				}
			};
			return {
				activate,
				target,
				unavailable,
				disabledReason
			};
		},
		template: `
		<CrmSettingsHubConfigSettingView
			:data-testid="$attrs['data-testid'] ?? ('crm-settings-hub-application-setting-' + settingId)"
			:setting-id="settingId"
			:title="title"
			:description="description"
			:target="target"
			:unavailable="unavailable"
			:disabled-reason="disabledReason"
			@activate="activate"
		/>
	`
	});

	function getMessage$O(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1Q = 'permissions';
	const navigationId$z = 'crm-permissions';
	const title$z = getMessage$O('CRM_SETTINGS_HUB_SETTING_PERMISSIONS_TITLE');
	const why$z = getMessage$O('CRM_SETTINGS_HUB_SETTING_PERMISSIONS_WHY');
	const note$h = getMessage$O('CRM_SETTINGS_HUB_SETTING_PERMISSIONS_NOTE');
	const optionKey$z = '';
	const description$z = why$z || note$h || optionKey$z;
	const CrmSettingsHubPermissionsLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubPermissionsSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$z,
				navigationId: navigationId$z,
				settingId: settingId$1Q,
				title: title$z
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const CrmSettingsHubPermissionsSetting = CrmSettingsHubPermissionsLink;
	const registration$1Q = {
		id: settingId$1Q,
		navigationId: navigationId$z,
		component: CrmSettingsHubPermissionsLink,
		searchText: composeNavigationSearchText(title$z, optionKey$z, note$h, why$z)
	};

	const CrmSettingsHubToggleSettingView = ui_vue3.defineComponent({
		name: 'CrmSettingsHubToggleSettingView',
		components: {
			CrmSettingsHubSettingField,
			CrmSettingsHubSettingRow,
			Switcher: ui_vue3_components_switcher.Switcher
		},
		props: {
			settingId: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			description: {
				type: String,
				default: ''
			},
			readonlyTrueLabel: {
				type: String,
				default: ''
			},
			additionalDisabled: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				AirSwitcherStyle: ui_switcher.AirSwitcherStyle,
				SwitcherSize: ui_switcher.SwitcherSize,
				settingsStateContext: useSettingsStateContext()
			};
		},
		computed: {
			state() {
				return this.settingsStateContext.get(this.settingId);
			},
			displayTitle() {
				return this.state.title ?? '';
			},
			displayDescription() {
				return this.state.description || this.state.note || this.state.optionKey || '';
			},
			isDisabled() {
				return this.state.editable !== true || this.settingsStateContext.isPending(this.settingId) || this.additionalDisabled;
			},
			showReadonlyTrue() {
				return this.readonlyTrueLabel !== '' && this.state.editable === false && this.state.raw === true;
			},
			titleId() {
				return `crm-settings-hub-application-setting-${this.settingId}-title`;
			}
		},
		methods: {
			updateValue(value) {
				if (this.isDisabled) {
					return;
				}
				void this.settingsStateContext.update(this.settingId, value);
			}
		},
		template: `
		<CrmSettingsHubSettingRow :action="null">
			<CrmSettingsHubSettingField
				:title="displayTitle"
				:title-id="titleId"
				:description="displayDescription"
				:unavailable="state.editable === false"
				:disabled-reason="state.disabledReason ?? null"
			>
				<template #control>
					<span
						v-if="showReadonlyTrue"
						class="crm-settings-hub-application__setting-field-readonly-value"
					>{{ readonlyTrueLabel }}</span>
					<Switcher
						v-else
						class="crm-settings-hub-application__setting-field-switch"
						:data-testid="'crm-settings-hub-application-setting-' + settingId + '-switcher'"
						:is-checked="state.raw === true"
						:is-disabled="isDisabled"
						:options="{
							accessible: true,
							ariaLabelledBy: titleId,
							size: SwitcherSize.medium,
							useAirDesign: true,
							style: AirSwitcherStyle.SOLID,
						}"
						@click.stop
						@keydown.stop
						@check="updateValue(true)"
						@uncheck="updateValue(false)"
					/>
				</template>
				<template #dependents><slot name="dependents"/></template>
			</CrmSettingsHubSettingField>
		</CrmSettingsHubSettingRow>
	`
	});

	const settingId$1P = 'lead_opened_flag';
	const CrmSettingsHubLeadOpenedFlagSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubLeadOpenedFlagSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1P);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="lead_opened_flag"
		/>
	`
	});
	const registration$1P = {
		id: settingId$1P,
		component: CrmSettingsHubLeadOpenedFlagSetting
	};

	const settingId$1O = 'contact_opened_flag';
	const CrmSettingsHubContactOpenedFlagSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubContactOpenedFlagSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1O);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="contact_opened_flag"
		/>
	`
	});
	const registration$1O = {
		id: settingId$1O,
		component: CrmSettingsHubContactOpenedFlagSetting
	};

	const settingId$1N = 'company_opened_flag';
	const CrmSettingsHubCompanyOpenedFlagSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCompanyOpenedFlagSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1N);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="company_opened_flag"
		/>
	`
	});
	const registration$1N = {
		id: settingId$1N,
		component: CrmSettingsHubCompanyOpenedFlagSetting
	};

	const settingId$1M = 'deal_opened_flag';
	const CrmSettingsHubDealOpenedFlagSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDealOpenedFlagSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1M);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="deal_opened_flag"
		/>
	`
	});
	const registration$1M = {
		id: settingId$1M,
		component: CrmSettingsHubDealOpenedFlagSetting
	};

	const settingId$1L = 'quote_opened_flag';
	const CrmSettingsHubQuoteOpenedFlagSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubQuoteOpenedFlagSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1L);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="quote_opened_flag"
		/>
	`
	});
	const registration$1L = {
		id: settingId$1L,
		component: CrmSettingsHubQuoteOpenedFlagSetting
	};

	function getMessage$N(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const accessSection = {
		id: 'access',
		title: getMessage$N('CRM_SETTINGS_HUB_SECTION_ACCESS_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'rights',
			title: getMessage$N('CRM_SETTINGS_HUB_BLOCK_RIGHTS_TITLE'),
			icon: 'o-key',
			settings: [registration$1Q]
		}, {
			id: 'default_openness',
			title: getMessage$N('CRM_SETTINGS_HUB_BLOCK_DEFAULT_OPENNESS_TITLE'),
			icon: 'o-three-persons',
			settings: [registration$1P, registration$1O, registration$1N, registration$1M, registration$1L]
		}]
	};

	const CrmSettingsHubSelectSettingView = ui_vue3.defineComponent({
		name: 'CrmSettingsHubSelectSettingView',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			CrmSettingsHubSettingField,
			CrmSettingsHubSettingRow,
			Popup: ui_vue3_components_popup.Popup
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			settingId: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			description: {
				type: String,
				default: ''
			},
			showSelectedOptionHint: {
				type: Boolean,
				default: false
			},
			unavailableNote: {
				type: String,
				default: ''
			}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				settingsStateContext: useSettingsStateContext()
			};
		},
		data() {
			return {
				open: false,
				activeOptionIndex: 0
			};
		},
		computed: {
			state() {
				return this.settingsStateContext.get(this.settingId);
			},
			displayTitle() {
				return this.state.title ?? '';
			},
			displayDescription() {
				return this.state.description || this.state.note || this.state.optionKey || '';
			},
			displayValue() {
				return this.state.label ?? '';
			},
			placeholder() {
				return this.loc('CRM_SETTINGS_HUB_VALUE_EMPTY');
			},
			titleId() {
				return `crm-settings-hub-application-setting-${this.settingId}-title`;
			},
			ariaDescribedBy() {
				const ids = [this.state.editable === false && this.state.disabledReason?.trim() ? `${this.titleId}-disabled-reason` : null, this.selectedOptionHint ? `${this.titleId}-example` : null, this.showUnavailableNote ? `${this.titleId}-unavailable-note` : null].filter(Boolean);
				return ids.length > 0 ? ids.join(' ') : null;
			},
			popupId() {
				return `crm-settings-hub-application-setting-${this.settingId}-select-popup`;
			},
			options() {
				return this.state.schema?.type === 'select' ? this.state.schema.options : [];
			},
			selectedOptionHint() {
				return this.showSelectedOptionHint ? this.options.find(option => option.value === this.state.raw)?.description ?? '' : '';
			},
			showUnavailableNote() {
				return this.state.editable === false && this.unavailableNote !== '';
			},
			isDisabled() {
				return this.state.editable !== true || this.settingsStateContext.isPending(this.settingId);
			},
			selectedOptionIndex() {
				const selectedIndex = this.options.findIndex(option => option.value === this.state.raw);
				return selectedIndex === -1 ? 0 : selectedIndex;
			},
			popupOptions() {
				return {
					id: this.popupId,
					ariaLabelledBy: this.titleId,
					bindElement: this.$refs.selectAnchor ?? window,
					closeByEsc: true,
					autoHide: true,
					cacheable: false,
					padding: 0
				};
			}
		},
		watch: {
			isDisabled(disabled) {
				if (disabled) {
					this.closePopup(false);
				}
			}
		},
		methods: {
			openPopup() {
				if (this.isDisabled || this.open) {
					return;
				}
				this.activeOptionIndex = this.selectedOptionIndex;
				this.open = true;
				this.$nextTick(() => this.focusOption(this.activeOptionIndex));
			},
			closePopup(restoreFocus = true) {
				if (!this.open) {
					return;
				}
				this.open = false;
				if (restoreFocus) {
					this.$nextTick(() => this.$refs.selectTrigger?.focus());
				}
			},
			focusOption(index) {
				const optionButtons = this.$refs.optionButtons;
				optionButtons?.[index]?.focus();
			},
			handleOptionKeydown(event, index) {
				const lastIndex = this.options.length - 1;
				let nextIndex = index;
				switch (event.key) {
					case 'ArrowDown':
						nextIndex = index === lastIndex ? 0 : index + 1;
						break;
					case 'ArrowUp':
						nextIndex = index === 0 ? lastIndex : index - 1;
						break;
					case 'Home':
						nextIndex = 0;
						break;
					case 'End':
						nextIndex = lastIndex;
						break;
					default:
						return;
				}
				event.preventDefault();
				this.activeOptionIndex = nextIndex;
				this.$nextTick(() => this.focusOption(nextIndex));
			},
			selectOption(option) {
				if (this.isDisabled) {
					return;
				}
				this.closePopup();
				void this.settingsStateContext.update(this.settingId, option.value);
			}
		},
		template: `
		<CrmSettingsHubSettingRow :action="null">
			<CrmSettingsHubSettingField
				:title="displayTitle"
				:title-id="titleId"
				:description="displayDescription"
				:unavailable="state.editable === false"
				:disabled-reason="state.disabledReason ?? null"
			>
				<template #value>
					<div
						ref="selectAnchor"
						class="crm-settings-hub-application__setting-field-value"
					>
						<div
							class="ui-system-input --l --stretched --dropdown crm-settings-hub-application__select"
							:class="{ '--disabled': isDisabled, '--active': open }"
						>
							<button
								ref="selectTrigger"
								type="button"
								class="ui-system-input-container crm-settings-hub-application__select-trigger"
								:data-testid="'crm-settings-hub-application-setting-' + settingId + '-select'"
								:aria-expanded="open"
								:aria-labelledby="titleId"
								:aria-describedby="ariaDescribedBy"
								:aria-controls="popupId"
								aria-haspopup="listbox"
								:disabled="isDisabled"
								@click.stop="openPopup"
								@keydown.enter.stop.prevent="openPopup"
								@keydown.space.stop.prevent="openPopup"
							>
								<span
									class="ui-system-input-value crm-settings-hub-application__select-value"
									:class="{ '--placeholder': !displayValue }"
								>
									{{ displayValue || placeholder }}
								</span>
								<BIcon class="ui-system-input-dropdown" :name="Outline.CHEVRON_DOWN_L"/>
							</button>
						</div>
						<div
							v-if="selectedOptionHint"
							:id="titleId + '-example'"
							class="crm-settings-hub-application__select-example"
						>{{ selectedOptionHint }}</div>
						<div
							v-if="showUnavailableNote"
							:id="titleId + '-unavailable-note'"
							class="crm-settings-hub-application__select-unavailable-note"
						>{{ unavailableNote }}</div>
						<Popup
							v-if="open"
							:id="popupId"
							:options="popupOptions"
							@close="closePopup"
						>
							<div
								class="crm-settings-hub-application__select-options"
								role="listbox"
								:aria-labelledby="titleId"
							>
								<button
									v-for="(option, index) in options"
									:key="index"
									ref="optionButtons"
									type="button"
									class="crm-settings-hub-application__select-option"
									role="option"
									:aria-selected="option.value === state.raw"
									:tabindex="activeOptionIndex === index ? 0 : -1"
									:data-testid="popupId + '-option-' + index"
									@click="selectOption(option)"
									@keydown="handleOptionKeydown($event, index)"
								>
									<span class="crm-settings-hub-application__select-option-title">{{ option.title }}</span>
									<span v-if="option.description" class="crm-settings-hub-application__select-option-hint">{{ option.description }}</span>
								</button>
							</div>
						</Popup>
					</div>
				</template>
			</CrmSettingsHubSettingField>
		</CrmSettingsHubSettingRow>
	`
	});

	const settingId$1K = 'is_counters_use_activity_responsible';
	const CrmSettingsHubIsCountersUseActivityResponsibleSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubIsCountersUseActivityResponsibleSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$1K);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="is_counters_use_activity_responsible"
		/>
	`
	});
	const registration$1K = {
		id: settingId$1K,
		component: CrmSettingsHubIsCountersUseActivityResponsibleSetting
	};

	const settingId$1J = 'activity_remove_entity_badges_interval_days';
	const CrmSettingsHubActivityRemoveEntityBadgesIntervalDaysSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubActivityRemoveEntityBadgesIntervalDaysSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$1J);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="activity_remove_entity_badges_interval_days"
		/>
	`
	});
	const registration$1J = {
		id: settingId$1J,
		component: CrmSettingsHubActivityRemoveEntityBadgesIntervalDaysSetting
	};

	const CrmSettingsHubMatrixSettingView = ui_vue3.defineComponent({
		name: 'CrmSettingsHubMatrixSettingView',
		components: {
			CrmSettingsHubSettingField,
			CrmSettingsHubSettingRow
		},
		props: {
			settingId: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			description: {
				type: String,
				default: ''
			}
		},
		emits: ['activate'],
		setup() {
			return {
				settingsStateContext: useSettingsStateContext()
			};
		},
		computed: {
			state() {
				return this.settingsStateContext.get(this.settingId);
			},
			displayTitle() {
				return this.state.title ?? '';
			},
			displayDescription() {
				return this.state.description || this.state.note || this.state.optionKey || '';
			},
			titleId() {
				return `crm-settings-hub-application-setting-${this.settingId}-title`;
			},
			matrixAction() {
				const {
					matrix
				} = this.state;
				if (matrix === undefined || matrix === null) {
					return null;
				}
				return {
					type: 'matrix',
					settingId: this.settingId
				};
			},
			isDisabled() {
				return this.matrixAction === null || this.state.editable !== true || this.settingsStateContext.isPending(this.settingId);
			}
		},
		methods: {
			handleActivate(action) {
				if (!this.isDisabled) {
					this.$emit('activate', action);
				}
			}
		},
		template: `
		<CrmSettingsHubSettingRow
			:action="matrixAction"
			:disabled="isDisabled"
			@activate="handleActivate"
		>
			<CrmSettingsHubSettingField
				:title="displayTitle"
				:title-id="titleId"
				:description="displayDescription"
				:show-chevron="true"
				:unavailable="state.editable === false"
				:disabled-reason="state.disabledReason ?? null"
			>
			</CrmSettingsHubSettingField>
		</CrmSettingsHubSettingRow>
	`
	});

	const settingId$1I = 'lead_act_completion_cfg';
	const CrmSettingsHubLeadActCompletionCfgSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubLeadActCompletionCfgSetting',
		components: {
			CrmSettingsHubMatrixSettingView
		},
		emits: ['activate'],
		setup() {
			useSettingState(settingId$1I);
			return {};
		},
		template: `
		<CrmSettingsHubMatrixSettingView
			setting-id="lead_act_completion_cfg"
			@activate="$emit('activate', $event)"
		/>
	`
	});
	const registration$1I = {
		id: settingId$1I,
		component: CrmSettingsHubLeadActCompletionCfgSetting
	};

	const settingId$1H = 'is_create_calendar_event_for_call';
	const CrmSettingsHubIsCreateCalendarEventForCallSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubIsCreateCalendarEventForCallSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1H);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="is_create_calendar_event_for_call"
		/>
	`
	});
	const registration$1H = {
		id: settingId$1H,
		component: CrmSettingsHubIsCreateCalendarEventForCallSetting
	};

	const settingId$1G = 'act_cal_show_compl_call';
	const CrmSettingsHubActCalShowComplCallSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubActCalShowComplCallSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1G);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="act_cal_show_compl_call"
		/>
	`
	});
	const registration$1G = {
		id: settingId$1G,
		component: CrmSettingsHubActCalShowComplCallSetting
	};

	const settingId$1F = 'act_cal_show_compl_meeting';
	const CrmSettingsHubActCalShowComplMeetingSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubActCalShowComplMeetingSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1F);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="act_cal_show_compl_meeting"
		/>
	`
	});
	const registration$1F = {
		id: settingId$1F,
		component: CrmSettingsHubActCalShowComplMeetingSetting
	};

	const settingId$1E = 'act_cal_keep_reassign_call';
	const CrmSettingsHubActCalKeepReassignCallSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubActCalKeepReassignCallSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1E);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="act_cal_keep_reassign_call"
		/>
	`
	});
	const registration$1E = {
		id: settingId$1E,
		component: CrmSettingsHubActCalKeepReassignCallSetting
	};

	const settingId$1D = 'act_cal_keep_reassign_meeting';
	const CrmSettingsHubActCalKeepReassignMeetingSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubActCalKeepReassignMeetingSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1D);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="act_cal_keep_reassign_meeting"
		/>
	`
	});
	const registration$1D = {
		id: settingId$1D,
		component: CrmSettingsHubActCalKeepReassignMeetingSetting
	};

	const settingId$1C = 'activityless_items_counter';
	const CrmSettingsHubActivitylessItemsCounterSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubActivitylessItemsCounterSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1C);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="activityless_items_counter"
		/>
	`
	});
	const registration$1C = {
		id: settingId$1C,
		component: CrmSettingsHubActivitylessItemsCounterSetting
	};

	function getMessage$M(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const activitiesSection = {
		id: 'activities',
		title: getMessage$M('CRM_SETTINGS_HUB_SECTION_ACTIVITIES_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'activity',
			title: getMessage$M('CRM_SETTINGS_HUB_BLOCK_ACTIVITY_TITLE'),
			icon: 'o-activity',
			settings: [registration$1C, registration$1K, registration$1J, registration$1I]
		}, {
			id: 'calendar',
			title: getMessage$M('CRM_SETTINGS_HUB_BLOCK_CALENDAR_TITLE'),
			icon: 'o-calendar',
			settings: [registration$1H, registration$1G, registration$1F, registration$1E, registration$1D]
		}]
	};

	function getMessage$L(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1B = 'lead_automation';
	const navigationId$y = 'automation-lead';
	const title$y = getMessage$L('CRM_SETTINGS_HUB_SETTING_LEAD_AUTOMATION_TITLE');
	const why$y = getMessage$L('CRM_SETTINGS_HUB_SETTING_LEAD_AUTOMATION_WHY');
	const optionKey$y = '';
	const description$y = why$y || optionKey$y;
	const CrmSettingsHubLeadAutomationLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubLeadAutomationSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$y,
				navigationId: navigationId$y,
				settingId: settingId$1B,
				title: title$y
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$1B = {
		id: settingId$1B,
		navigationId: navigationId$y,
		component: CrmSettingsHubLeadAutomationLink,
		searchText: composeNavigationSearchText(title$y, optionKey$y, '', why$y)
	};

	function getMessage$K(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1A = 'deal_automation';
	const navigationId$x = 'automation-deal';
	const title$x = getMessage$K('CRM_SETTINGS_HUB_SETTING_DEAL_AUTOMATION_TITLE');
	const why$x = getMessage$K('CRM_SETTINGS_HUB_SETTING_DEAL_AUTOMATION_WHY');
	const optionKey$x = '';
	const description$x = why$x || optionKey$x;
	const CrmSettingsHubDealAutomationLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDealAutomationSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$x,
				navigationId: navigationId$x,
				settingId: settingId$1A,
				title: title$x
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$1A = {
		id: settingId$1A,
		navigationId: navigationId$x,
		component: CrmSettingsHubDealAutomationLink,
		searchText: composeNavigationSearchText(title$x, optionKey$x, '', why$x)
	};

	function getMessage$J(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1z = 'order_automation';
	const navigationId$w = 'automation-order';
	const title$w = getMessage$J('CRM_SETTINGS_HUB_SETTING_ORDER_AUTOMATION_TITLE');
	const why$w = getMessage$J('CRM_SETTINGS_HUB_SETTING_ORDER_AUTOMATION_WHY');
	const optionKey$w = '';
	const description$w = why$w || optionKey$w;
	const CrmSettingsHubOrderAutomationLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubOrderAutomationSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$w,
				navigationId: navigationId$w,
				settingId: settingId$1z,
				title: title$w
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$1z = {
		id: settingId$1z,
		navigationId: navigationId$w,
		component: CrmSettingsHubOrderAutomationLink,
		searchText: composeNavigationSearchText(title$w, optionKey$w, '', why$w)
	};

	function getMessage$I(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1y = 'bizproc';
	const navigationId$v = 'business-processes';
	const title$v = getMessage$I('CRM_SETTINGS_HUB_SETTING_BIZPROC_TITLE');
	const why$v = getMessage$I('CRM_SETTINGS_HUB_SETTING_BIZPROC_WHY');
	const optionKey$v = '';
	const description$v = why$v || optionKey$v;
	const CrmSettingsHubBusinessProcessesLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubBizprocSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$v,
				navigationId: navigationId$v,
				settingId: settingId$1y,
				title: title$v
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$1y = {
		id: settingId$1y,
		navigationId: navigationId$v,
		component: CrmSettingsHubBusinessProcessesLink,
		searchText: composeNavigationSearchText(title$v, optionKey$v, '', why$v)
	};

	function getMessage$H(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const automationSection = {
		id: 'automation',
		title: getMessage$H('CRM_SETTINGS_HUB_SECTION_AUTOMATION_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'robots',
			title: getMessage$H('CRM_SETTINGS_HUB_BLOCK_ROBOTS_TITLE'),
			icon: 'o-robot',
			settings: [registration$1B, registration$1A, registration$1z]
		}, {
			id: 'business_processes',
			title: getMessage$H('CRM_SETTINGS_HUB_BLOCK_BUSINESS_PROCESSES_TITLE'),
			icon: 'o-business-process',
			settings: [registration$1y]
		}]
	};

	function getMessage$G(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1x = 'currencies';
	const navigationId$u = 'currencies';
	const title$u = getMessage$G('CRM_SETTINGS_HUB_SETTING_CURRENCIES_TITLE');
	const why$u = getMessage$G('CRM_SETTINGS_HUB_SETTING_CURRENCIES_WHY');
	const optionKey$u = '';
	const description$u = why$u || optionKey$u;
	const CrmSettingsHubCurrenciesLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCurrenciesSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$u,
				navigationId: navigationId$u,
				settingId: settingId$1x,
				title: title$u
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$1x = {
		id: settingId$1x,
		navigationId: navigationId$u,
		component: CrmSettingsHubCurrenciesLink,
		searchText: composeNavigationSearchText(title$u, optionKey$u, '', why$u)
	};

	function getMessage$F(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1w = 'taxes';
	const navigationId$t = 'taxes';
	const title$t = getMessage$F('CRM_SETTINGS_HUB_SETTING_TAXES_TITLE');
	const why$t = getMessage$F('CRM_SETTINGS_HUB_SETTING_TAXES_WHY');
	const optionKey$t = '';
	const description$t = why$t || optionKey$t;
	const CrmSettingsHubTaxesLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubTaxesSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$t,
				navigationId: navigationId$t,
				settingId: settingId$1w,
				title: title$t
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$1w = {
		id: settingId$1w,
		navigationId: navigationId$t,
		component: CrmSettingsHubTaxesLink,
		searchText: composeNavigationSearchText(title$t, optionKey$t, '', why$t)
	};

	function getMessage$E(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1v = 'measures';
	const navigationId$s = 'measures';
	const title$s = getMessage$E('CRM_SETTINGS_HUB_SETTING_MEASURES_TITLE');
	const why$s = getMessage$E('CRM_SETTINGS_HUB_SETTING_MEASURES_WHY');
	const optionKey$s = '';
	const description$s = why$s || optionKey$s;
	const CrmSettingsHubMeasuresLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubMeasuresSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$s,
				navigationId: navigationId$s,
				settingId: settingId$1v,
				title: title$s
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$1v = {
		id: settingId$1v,
		navigationId: navigationId$s,
		component: CrmSettingsHubMeasuresLink,
		searchText: composeNavigationSearchText(title$s, optionKey$s, '', why$s)
	};

	function getMessage$D(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1u = 'product_props';
	const navigationId$r = 'product-properties';
	const title$r = getMessage$D('CRM_SETTINGS_HUB_SETTING_PRODUCT_PROPS_TITLE');
	const why$r = getMessage$D('CRM_SETTINGS_HUB_SETTING_PRODUCT_PROPS_WHY');
	const optionKey$r = '';
	const description$r = why$r || optionKey$r;
	const CrmSettingsHubProductPropsLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubProductPropsSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$r,
				navigationId: navigationId$r,
				settingId: settingId$1u,
				title: title$r
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$1u = {
		id: settingId$1u,
		navigationId: navigationId$r,
		component: CrmSettingsHubProductPropsLink,
		searchText: composeNavigationSearchText(title$r, optionKey$r, '', why$r)
	};

	const settingId$1t = 'full_catalog';
	const CrmSettingsHubFullCatalogSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubFullCatalogSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1t);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="full_catalog"
		/>
	`
	});
	const registration$1t = {
		id: settingId$1t,
		component: CrmSettingsHubFullCatalogSetting
	};

	const settingId$1s = 'commodity_item_creation';
	const CrmSettingsHubCommodityItemCreationSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCommodityItemCreationSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1s);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="commodity_item_creation"
		/>
	`
	});
	const registration$1s = {
		id: settingId$1s,
		component: CrmSettingsHubCommodityItemCreationSetting
	};

	const settingId$1r = 'lead_product_rows_export';
	const CrmSettingsHubLeadProductRowsExportSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubLeadProductRowsExportSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1r);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="lead_product_rows_export"
		/>
	`
	});
	const registration$1r = {
		id: settingId$1r,
		component: CrmSettingsHubLeadProductRowsExportSetting
	};

	const settingId$1q = 'deal_product_rows_export';
	const CrmSettingsHubDealProductRowsExportSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDealProductRowsExportSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1q);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="deal_product_rows_export"
		/>
	`
	});
	const registration$1q = {
		id: settingId$1q,
		component: CrmSettingsHubDealProductRowsExportSetting
	};

	function getMessage$C(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const catalogSection = {
		id: 'catalog',
		title: getMessage$C('CRM_SETTINGS_HUB_SECTION_CATALOG_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'products_work',
			title: getMessage$C('CRM_SETTINGS_HUB_BLOCK_PRODUCTS_WORK_TITLE'),
			icon: 'o-product',
			settings: [registration$1t, registration$1s, registration$1r, registration$1q]
		}, {
			id: 'products_and_directories',
			title: getMessage$C('CRM_SETTINGS_HUB_BLOCK_PRODUCTS_AND_DIRECTORIES_TITLE'),
			icon: 'o-product',
			settings: [registration$1x, registration$1w, registration$1v, registration$1u]
		}]
	};

	const settingId$1p = 'dup_ctrl_lead';
	const CrmSettingsHubDupCtrlLeadSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDupCtrlLeadSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1p);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="dup_ctrl_lead"
		/>
	`
	});
	const registration$1p = {
		id: settingId$1p,
		component: CrmSettingsHubDupCtrlLeadSetting
	};

	const settingId$1o = 'dup_ctrl_contact';
	const CrmSettingsHubDupCtrlContactSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDupCtrlContactSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1o);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="dup_ctrl_contact"
		/>
	`
	});
	const registration$1o = {
		id: settingId$1o,
		component: CrmSettingsHubDupCtrlContactSetting
	};

	const settingId$1n = 'dup_ctrl_company';
	const CrmSettingsHubDupCtrlCompanySetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDupCtrlCompanySetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1n);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="dup_ctrl_company"
		/>
	`
	});
	const registration$1n = {
		id: settingId$1n,
		component: CrmSettingsHubDupCtrlCompanySetting
	};

	const settingId$1m = 'prsn_nm_frmt_id';
	const CrmSettingsHubPrsnNmFrmtIdSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubPrsnNmFrmtIdSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$1m);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="prsn_nm_frmt_id"
		/>
	`
	});
	const registration$1m = {
		id: settingId$1m,
		component: CrmSettingsHubPrsnNmFrmtIdSetting
	};

	const settingId$1l = 'ent_addr_frmt_id';
	const CrmSettingsHubEntAddrFrmtIdSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEntAddrFrmtIdSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			const settingsStateContext = useSettingsStateContext();
			const note = ui_vue3.computed(() => settingsStateContext.get(settingId$1l).note ?? '');
			return {
				note
			};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="ent_addr_frmt_id"
			:show-selected-option-hint="true"
			:unavailable-note="note"
		/>
	`
	});
	const registration$1l = {
		id: settingId$1l,
		component: CrmSettingsHubEntAddrFrmtIdSetting
	};

	function getMessage$B(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const clientsSection = {
		id: 'clients',
		title: getMessage$B('CRM_SETTINGS_HUB_SECTION_CLIENTS_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'duplicates',
			title: getMessage$B('CRM_SETTINGS_HUB_BLOCK_DUPLICATES_TITLE'),
			icon: 'o-duplicate',
			settings: [registration$1p, registration$1o, registration$1n]
		}, {
			id: 'data_formats',
			title: getMessage$B('CRM_SETTINGS_HUB_BLOCK_DATA_FORMATS_TITLE'),
			icon: 'o-text',
			settings: [registration$1m, registration$1l]
		}]
	};

	function getMessage$A(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1k = 'integrations';
	const navigationId$q = 'contact-center';
	const title$q = getMessage$A('CRM_SETTINGS_HUB_SETTING_INTEGRATIONS_TITLE');
	const why$q = getMessage$A('CRM_SETTINGS_HUB_SETTING_INTEGRATIONS_WHY');
	const note$g = getMessage$A('CRM_SETTINGS_HUB_SETTING_INTEGRATIONS_NOTE');
	const optionKey$q = '';
	const description$q = why$q || note$g || optionKey$q;
	const CrmSettingsHubIntegrationsSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubIntegrationsSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$q,
				navigationId: navigationId$q,
				settingId: settingId$1k,
				title: title$q
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$1k = {
		id: settingId$1k,
		navigationId: navigationId$q,
		component: CrmSettingsHubIntegrationsSetting,
		searchText: composeNavigationSearchText(title$q, optionKey$q, note$g, why$q)
	};

	function getMessage$z(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1j = 'sms_marketplace';
	const navigationId$p = 'sms-marketplace';
	const title$p = getMessage$z('CRM_SETTINGS_HUB_SETTING_SMS_MARKETPLACE_TITLE');
	const why$p = getMessage$z('CRM_SETTINGS_HUB_SETTING_SMS_MARKETPLACE_WHY');
	const note$f = getMessage$z('CRM_SETTINGS_HUB_SETTING_SMS_MARKETPLACE_NOTE');
	const optionKey$p = '';
	const description$p = why$p || note$f || optionKey$p;
	const CrmSettingsHubSmsMarketplaceSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubSmsMarketplaceSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$p,
				navigationId: navigationId$p,
				settingId: settingId$1j,
				title: title$p
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$1j = {
		id: settingId$1j,
		navigationId: navigationId$p,
		component: CrmSettingsHubSmsMarketplaceSetting,
		searchText: composeNavigationSearchText(title$p, optionKey$p, note$f, why$p)
	};

	function getMessage$y(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1i = 'mail_sendsave';
	const navigationId$o = 'mail-sendsave';
	const title$o = getMessage$y('CRM_SETTINGS_HUB_SETTING_MAIL_SENDSAVE_TITLE');
	const why$o = getMessage$y('CRM_SETTINGS_HUB_SETTING_MAIL_SENDSAVE_WHY');
	const optionKey$o = '';
	const description$o = why$o || optionKey$o;
	const CrmSettingsHubMailSendsaveLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubMailSendsaveSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$o,
				navigationId: navigationId$o,
				settingId: settingId$1i,
				title: title$o
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$1i = {
		id: settingId$1i,
		navigationId: navigationId$o,
		component: CrmSettingsHubMailSendsaveLink,
		searchText: composeNavigationSearchText(title$o, optionKey$o, '', why$o)
	};

	const settingId$1h = 'act_mark_fwd_emai_outgoing';
	const CrmSettingsHubActMarkFwdEmaiOutgoingSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubActMarkFwdEmaiOutgoingSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1h);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="act_mark_fwd_emai_outgoing"
		/>
	`
	});
	const registration$1h = {
		id: settingId$1h,
		component: CrmSettingsHubActMarkFwdEmaiOutgoingSetting
	};

	const CrmSettingsHubDependentSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDependentSetting',
		props: {
			visible: {
				type: Boolean,
				required: true
			}
		},
		template: `
		<div class="crm-settings-hub-application__setting-field-divider" :hidden="!visible"></div>
		<div class="crm-settings-hub-application__setting-field-value" :hidden="!visible">
			<div class="crm-settings-hub-application__dependent">
				<slot/>
			</div>
		</div>
	`
	});

	const settingId$1g = 'activity_outgoing_email_owner_type';
	const CrmSettingsHubActivityOutgoingEmailOwnerTypeSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubActivityOutgoingEmailOwnerTypeSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$1g);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="activity_outgoing_email_owner_type"
		/>
	`
	});
	const registration$1g = {
		id: settingId$1g,
		component: CrmSettingsHubActivityOutgoingEmailOwnerTypeSetting,
		parentId: 'activity_enable_unconnected_recipients'
	};

	const settingId$1f = 'activity_enable_unconnected_recipients';
	const CrmSettingsHubActivityEnableUnconnectedRecipientsSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubActivityEnableUnconnectedRecipientsSetting',
		components: {
			CrmSettingsHubToggleSettingView,
			CrmSettingsHubDependentSetting,
			CrmSettingsHubActivityOutgoingEmailOwnerTypeSetting
		},
		props: {
			showDependent: {
				type: Boolean,
				default: true
			}
		},
		setup() {
			const settingsStateContext = useSettingsStateContext();
			return {
				dependentVisible: ui_vue3.computed(() => settingsStateContext.get(settingId$1f).raw === true)
			};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="activity_enable_unconnected_recipients"
		>
			<template #dependents>
				<CrmSettingsHubDependentSetting v-if="showDependent" :visible="dependentVisible">
					<CrmSettingsHubActivityOutgoingEmailOwnerTypeSetting
						data-testid="crm-settings-hub-application-setting-activity_outgoing_email_owner_type"
					/>
				</CrmSettingsHubDependentSetting>
			</template>
		</CrmSettingsHubToggleSettingView>
	`
	});
	const registration$1f = {
		id: settingId$1f,
		component: CrmSettingsHubActivityEnableUnconnectedRecipientsSetting
	};

	const settingId$1e = 'email_service_code_allocation';
	const CrmSettingsHubEmailServiceCodeAllocationSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEmailServiceCodeAllocationSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$1e);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="email_service_code_allocation"
		/>
	`
	});
	const registration$1e = {
		id: settingId$1e,
		component: CrmSettingsHubEmailServiceCodeAllocationSetting
	};

	const settingId$1d = 'enable_b24_email_sign';
	const CrmSettingsHubEnableB24EmailSignSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEnableB24EmailSignSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1d);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="enable_b24_email_sign"
		/>
	`
	});
	const registration$1d = {
		id: settingId$1d,
		component: CrmSettingsHubEnableB24EmailSignSetting
	};

	function getMessage$x(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1c = 'mail_tracker';
	const navigationId$n = 'mail-client';
	const title$n = getMessage$x('CRM_SETTINGS_HUB_SETTING_MAIL_TRACKER_TITLE');
	const why$n = getMessage$x('CRM_SETTINGS_HUB_SETTING_MAIL_TRACKER_WHY');
	const note$e = getMessage$x('CRM_SETTINGS_HUB_SETTING_MAIL_TRACKER_NOTE');
	const optionKey$n = '';
	const description$n = why$n || note$e || optionKey$n;
	const CrmSettingsHubMailTrackerSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubMailTrackerSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$n,
				navigationId: navigationId$n,
				settingId: settingId$1c,
				title: title$n
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$1c = {
		id: settingId$1c,
		navigationId: navigationId$n,
		component: CrmSettingsHubMailTrackerSetting,
		searchText: composeNavigationSearchText(title$n, optionKey$n, note$e, why$n)
	};

	function getMessage$w(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$1b = 'mail_templates';
	const navigationId$m = 'mail-templates';
	const title$m = getMessage$w('CRM_SETTINGS_HUB_SETTING_MAIL_TEMPLATES_TITLE');
	const why$m = getMessage$w('CRM_SETTINGS_HUB_SETTING_MAIL_TEMPLATES_WHY');
	const optionKey$m = '';
	const description$m = why$m || optionKey$m;
	const CrmSettingsHubMailTemplatesLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubMailTemplatesSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$m,
				navigationId: navigationId$m,
				settingId: settingId$1b,
				title: title$m
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$1b = {
		id: settingId$1b,
		navigationId: navigationId$m,
		component: CrmSettingsHubMailTemplatesLink,
		searchText: composeNavigationSearchText(title$m, optionKey$m, '', why$m)
	};

	const settingId$1a = 'callto_frmt';
	const CrmSettingsHubCalltoFrmtSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCalltoFrmtSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$1a);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="callto_frmt"
		/>
	`
	});
	const registration$1a = {
		id: settingId$1a,
		component: CrmSettingsHubCalltoFrmtSetting
	};

	const CrmSettingsHubTextSettingView = ui_vue3.defineComponent({
		name: 'CrmSettingsHubTextSettingView',
		components: {
			CrmSettingsHubSettingField,
			CrmSettingsHubSettingRow
		},
		mixins: [ui_vue3_mixins_locMixin.locMixin],
		props: {
			settingId: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			description: {
				type: String,
				default: ''
			}
		},
		setup() {
			return {
				settingsStateContext: useSettingsStateContext()
			};
		},
		data() {
			return {
				draft: '',
				draftActive: false,
				validationError: false
			};
		},
		computed: {
			state() {
				return this.settingsStateContext.get(this.settingId);
			},
			displayTitle() {
				return this.state.title ?? '';
			},
			displayDescription() {
				return this.state.description || this.state.note || this.state.optionKey || '';
			},
			displayValue() {
				return this.draftActive ? this.draft : this.state.label ?? '';
			},
			placeholder() {
				return this.loc('CRM_SETTINGS_HUB_VALUE_EMPTY');
			},
			titleId() {
				return `crm-settings-hub-application-setting-${this.settingId}-title`;
			},
			errorId() {
				return `crm-settings-hub-application-setting-${this.settingId}-error`;
			},
			ariaDescribedBy() {
				const ids = [this.validationError ? this.errorId : null, this.state.editable === false && this.state.disabledReason?.trim() ? `${this.titleId}-disabled-reason` : null].filter(Boolean);
				return ids.length > 0 ? ids.join(' ') : null;
			},
			isDisabled() {
				return this.state.editable !== true || this.settingsStateContext.isPending(this.settingId);
			},
			inputType() {
				return this.state.schema?.type === 'integer' ? 'number' : 'text';
			},
			integerMin() {
				return this.state.schema?.type === 'integer' ? this.state.schema.min ?? undefined : undefined;
			},
			integerMax() {
				return this.state.schema?.type === 'integer' ? this.state.schema.max ?? undefined : undefined;
			},
			integerStep() {
				return this.state.schema?.type === 'integer' ? this.state.schema.step : undefined;
			}
		},
		beforeUnmount() {
			if (this.draftActive) {
				this.settingsStateContext.endDraft?.(this.settingId);
			}
		},
		methods: {
			updateDraft(value) {
				if (this.isDisabled) {
					return;
				}
				if (!this.draftActive) {
					this.settingsStateContext.beginDraft?.(this.settingId);
				}
				this.draft = value;
				this.draftActive = true;
				this.validationError = false;
			},
			commitDraft() {
				if (this.isDisabled || !this.draftActive) {
					return;
				}
				const {
					schema
				} = this.state;
				if (schema?.type === 'string') {
					this.saveValue(this.draft);
					return;
				}
				if (schema?.type !== 'integer') {
					return;
				}
				const normalizedDraft = this.draft.trim();
				if (!/^-?\d+$/.test(normalizedDraft)) {
					this.validationError = true;
					return;
				}
				const value = Number(normalizedDraft);
				const min = schema.min ?? Number.MIN_SAFE_INTEGER;
				const max = schema.max ?? Number.MAX_SAFE_INTEGER;
				const stepBase = schema.min ?? 0;
				if (Number.isSafeInteger(value) && value >= min && value <= max && (value - stepBase) % schema.step === 0) {
					this.saveValue(value);
					return;
				}
				this.validationError = true;
			},
			saveValue(value) {
				this.settingsStateContext.update(this.settingId, value);
				this.draftActive = false;
				this.validationError = false;
				this.settingsStateContext.endDraft?.(this.settingId);
			}
		},
		template: `
		<CrmSettingsHubSettingRow :action="null">
			<CrmSettingsHubSettingField
				:title="displayTitle"
				:title-id="titleId"
				:description="displayDescription"
				:unavailable="state.editable === false"
				:disabled-reason="state.disabledReason ?? null"
			>
				<template #value>
					<div
						class="crm-settings-hub-application__setting-field-value"
						:data-testid="'crm-settings-hub-application-setting-' + settingId + '-input'"
					>
						<div
							class="ui-system-input --l --stretched"
							:class="{ '--disabled': isDisabled, '--error': validationError }"
						>
							<div class="ui-system-input-container">
								<input
									class="ui-system-input-value"
									:value="displayValue"
									:placeholder="placeholder"
									:aria-label="displayTitle"
									:aria-invalid="validationError ? 'true' : null"
									:aria-describedby="ariaDescribedBy"
									:disabled="isDisabled"
									:type="inputType"
									:min="integerMin"
									:max="integerMax"
									:step="integerStep"
									@click.stop
									@keydown.enter.stop.prevent="commitDraft"
									@input="updateDraft($event.target.value)"
									@blur="commitDraft"
								>
							</div>
							<div
								v-if="validationError"
								:id="errorId"
								class="ui-system-input-label --error"
								role="alert"
							>
								{{ loc('CRM_SETTINGS_HUB_INVALID_INTEGER') }}
							</div>
						</div>
					</div>
				</template>
			</CrmSettingsHubSettingField>
		</CrmSettingsHubSettingRow>
	`
	});

	const settingId$19 = 'callto_url_template';
	const CrmSettingsHubCalltoUrlTemplateSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCalltoUrlTemplateSetting',
		components: {
			CrmSettingsHubTextSettingView
		},
		setup() {
			useSettingState(settingId$19);
			return {};
		},
		template: `
		<CrmSettingsHubTextSettingView
			setting-id="callto_url_template"
		/>
	`
	});
	const registration$19 = {
		id: settingId$19,
		component: CrmSettingsHubCalltoUrlTemplateSetting
	};

	const settingId$18 = 'callto_click_handler';
	const CrmSettingsHubCalltoClickHandlerSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCalltoClickHandlerSetting',
		components: {
			CrmSettingsHubTextSettingView
		},
		setup() {
			useSettingState(settingId$18);
			return {};
		},
		template: `
		<CrmSettingsHubTextSettingView
			setting-id="callto_click_handler"
		/>
	`
	});
	const registration$18 = {
		id: settingId$18,
		component: CrmSettingsHubCalltoClickHandlerSetting
	};

	const settingId$17 = 'callto_normalize_number';
	const CrmSettingsHubCalltoNormalizeNumberSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCalltoNormalizeNumberSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$17);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="callto_normalize_number"
		/>
	`
	});
	const registration$17 = {
		id: settingId$17,
		component: CrmSettingsHubCalltoNormalizeNumberSetting
	};

	function getMessage$v(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$16 = 'sms_limits';
	const navigationId$l = 'sms-limits';
	const title$l = getMessage$v('CRM_SETTINGS_HUB_SETTING_SMS_LIMITS_TITLE');
	const why$l = getMessage$v('CRM_SETTINGS_HUB_SETTING_SMS_LIMITS_WHY');
	const note$d = getMessage$v('CRM_SETTINGS_HUB_SETTING_SMS_LIMITS_NOTE');
	const optionKey$l = '';
	const description$l = why$l || note$d || optionKey$l;
	const CrmSettingsHubSmsLimitsSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubSmsLimitsSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$l,
				navigationId: navigationId$l,
				settingId: settingId$16,
				title: title$l
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$16 = {
		id: settingId$16,
		navigationId: navigationId$l,
		component: CrmSettingsHubSmsLimitsSetting,
		searchText: composeNavigationSearchText(title$l, optionKey$l, note$d, why$l)
	};

	const settingId$15 = 'crm_sender';
	const CrmSettingsHubCrmSenderSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCrmSenderSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$15);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="crm_sender"
		/>
	`
	});
	const registration$15 = {
		id: settingId$15,
		component: CrmSettingsHubCrmSenderSetting
	};

	function getMessage$u(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const commsSection = {
		id: 'comms',
		title: getMessage$u('CRM_SETTINGS_HUB_SECTION_COMMS_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'mail_and_channels',
			title: getMessage$u('CRM_SETTINGS_HUB_BLOCK_MAIL_AND_CHANNELS_TITLE'),
			icon: 'o-open-channels',
			settings: [registration$1k, registration$1j, registration$1i]
		}, {
			id: 'emails',
			title: getMessage$u('CRM_SETTINGS_HUB_BLOCK_EMAILS_TITLE'),
			icon: 'o-mail',
			settings: [registration$1h, registration$1f, registration$1g, registration$1e, registration$1d, registration$1c, registration$1b]
		}, {
			id: 'telephony',
			title: getMessage$u('CRM_SETTINGS_HUB_BLOCK_TELEPHONY_TITLE'),
			icon: 'o-telephony',
			settings: [registration$1a, registration$19, registration$18, registration$17]
		}, {
			id: 'sms',
			title: getMessage$u('CRM_SETTINGS_HUB_BLOCK_SMS_TITLE'),
			icon: 'o-sms',
			settings: [registration$16]
		}, {
			id: 'notifications',
			title: getMessage$u('CRM_SETTINGS_HUB_BLOCK_NOTIFICATIONS_TITLE'),
			icon: 'o-notification',
			settings: [registration$15]
		}]
	};

	const settingId$14 = 'ai_call_processing_auto';
	const CrmSettingsHubAiCallProcessingAutoSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubAiCallProcessingAutoSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$14);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="ai_call_processing_auto"
		/>
	`
	});
	const registration$14 = {
		id: settingId$14,
		component: CrmSettingsHubAiCallProcessingAutoSetting
	};

	const settingId$13 = 'copilot_fill_fields_lead';
	const CrmSettingsHubCopilotFillFieldsLeadSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCopilotFillFieldsLeadSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			const context = useSettingsStateContext();
			return {
				parentDisabled: ui_vue3.computed(() => context.isVisible('copilot_fill_item_from_call') && (context.get('copilot_fill_item_from_call').raw !== true || context.isPending('copilot_fill_item_from_call')))
			};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="copilot_fill_fields_lead"
			:additional-disabled="parentDisabled"
		/>
	`
	});
	const registration$13 = {
		id: settingId$13,
		component: CrmSettingsHubCopilotFillFieldsLeadSetting,
		parentId: 'copilot_fill_item_from_call'
	};

	const settingId$12 = 'copilot_fill_fields_contact';
	const CrmSettingsHubCopilotFillFieldsContactSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCopilotFillFieldsContactSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			const context = useSettingsStateContext();
			return {
				parentDisabled: ui_vue3.computed(() => context.isVisible('copilot_fill_item_from_call') && (context.get('copilot_fill_item_from_call').raw !== true || context.isPending('copilot_fill_item_from_call')))
			};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="copilot_fill_fields_contact"
			:additional-disabled="parentDisabled"
		/>
	`
	});
	const registration$12 = {
		id: settingId$12,
		component: CrmSettingsHubCopilotFillFieldsContactSetting,
		parentId: 'copilot_fill_item_from_call'
	};

	const settingId$11 = 'copilot_fill_fields_company';
	const CrmSettingsHubCopilotFillFieldsCompanySetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCopilotFillFieldsCompanySetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			const context = useSettingsStateContext();
			return {
				parentDisabled: ui_vue3.computed(() => context.isVisible('copilot_fill_item_from_call') && (context.get('copilot_fill_item_from_call').raw !== true || context.isPending('copilot_fill_item_from_call')))
			};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="copilot_fill_fields_company"
			:additional-disabled="parentDisabled"
		/>
	`
	});
	const registration$11 = {
		id: settingId$11,
		component: CrmSettingsHubCopilotFillFieldsCompanySetting,
		parentId: 'copilot_fill_item_from_call'
	};

	const settingId$10 = 'copilot_fill_fields_deal';
	const CrmSettingsHubCopilotFillFieldsDealSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCopilotFillFieldsDealSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			const context = useSettingsStateContext();
			return {
				parentDisabled: ui_vue3.computed(() => context.isVisible('copilot_fill_item_from_call') && (context.get('copilot_fill_item_from_call').raw !== true || context.isPending('copilot_fill_item_from_call')))
			};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="copilot_fill_fields_deal"
			:additional-disabled="parentDisabled"
		/>
	`
	});
	const registration$10 = {
		id: settingId$10,
		component: CrmSettingsHubCopilotFillFieldsDealSetting,
		parentId: 'copilot_fill_item_from_call'
	};

	const settingId$$ = 'copilot_fill_item_from_call';
	const CrmSettingsHubCopilotFillItemFromCallSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCopilotFillItemFromCallSetting',
		components: {
			CrmSettingsHubToggleSettingView,
			CrmSettingsHubDependentSetting,
			CrmSettingsHubCopilotFillFieldsLeadSetting,
			CrmSettingsHubCopilotFillFieldsContactSetting,
			CrmSettingsHubCopilotFillFieldsCompanySetting,
			CrmSettingsHubCopilotFillFieldsDealSetting
		},
		props: {
			visibleDependentIds: {
				type: Set,
				default: () => new Set()
			}
		},
		setup() {
			useSettingState(settingId$$);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="copilot_fill_item_from_call"
		>
			<template #dependents>
				<CrmSettingsHubDependentSetting
					v-if="visibleDependentIds.has('copilot_fill_fields_lead')"
					:visible="true"
				>
					<CrmSettingsHubCopilotFillFieldsLeadSetting
						data-testid="crm-settings-hub-application-setting-copilot_fill_fields_lead"
					/>
				</CrmSettingsHubDependentSetting>
				<CrmSettingsHubDependentSetting
					v-if="visibleDependentIds.has('copilot_fill_fields_contact')"
					:visible="true"
				>
					<CrmSettingsHubCopilotFillFieldsContactSetting
						data-testid="crm-settings-hub-application-setting-copilot_fill_fields_contact"
					/>
				</CrmSettingsHubDependentSetting>
				<CrmSettingsHubDependentSetting
					v-if="visibleDependentIds.has('copilot_fill_fields_company')"
					:visible="true"
				>
					<CrmSettingsHubCopilotFillFieldsCompanySetting
						data-testid="crm-settings-hub-application-setting-copilot_fill_fields_company"
					/>
				</CrmSettingsHubDependentSetting>
				<CrmSettingsHubDependentSetting
					v-if="visibleDependentIds.has('copilot_fill_fields_deal')"
					:visible="true"
				>
					<CrmSettingsHubCopilotFillFieldsDealSetting
						data-testid="crm-settings-hub-application-setting-copilot_fill_fields_deal"
					/>
				</CrmSettingsHubDependentSetting>
			</template>
		</CrmSettingsHubToggleSettingView>
	`
	});
	const registration$$ = {
		id: settingId$$,
		component: CrmSettingsHubCopilotFillItemFromCallSetting
	};

	const settingId$_ = 'copilot_call_assessment';
	const CrmSettingsHubCopilotCallAssessmentSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCopilotCallAssessmentSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$_);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="copilot_call_assessment"
		/>
	`
	});
	const registration$_ = {
		id: settingId$_,
		component: CrmSettingsHubCopilotCallAssessmentSetting
	};

	const settingId$Z = 'copilot_analyze_communication';
	const CrmSettingsHubCopilotAnalyzeCommunicationSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCopilotAnalyzeCommunicationSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$Z);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="copilot_analyze_communication"
		/>
	`
	});
	const registration$Z = {
		id: settingId$Z,
		component: CrmSettingsHubCopilotAnalyzeCommunicationSetting
	};

	const settingId$Y = 'copilot_summarize';
	const CrmSettingsHubCopilotSummarizeSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCopilotSummarizeSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$Y);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="copilot_summarize"
		/>
	`
	});
	const registration$Y = {
		id: settingId$Y,
		component: CrmSettingsHubCopilotSummarizeSetting
	};

	const settingId$X = 'copilot_repeat_sale';
	const CrmSettingsHubCopilotRepeatSaleSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCopilotRepeatSaleSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$X);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="copilot_repeat_sale"
		/>
	`
	});
	const registration$X = {
		id: settingId$X,
		component: CrmSettingsHubCopilotRepeatSaleSetting
	};

	const settingId$W = 'copilot_fill_crm_text';
	const CrmSettingsHubCopilotFillCrmTextSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCopilotFillCrmTextSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$W);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="copilot_fill_crm_text"
		/>
	`
	});
	const registration$W = {
		id: settingId$W,
		component: CrmSettingsHubCopilotFillCrmTextSetting
	};

	const settingId$V = 'copilot_message_sender_editor';
	const CrmSettingsHubCopilotMessageSenderEditorSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCopilotMessageSenderEditorSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$V);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="copilot_message_sender_editor"
		/>
	`
	});
	const registration$V = {
		id: settingId$V,
		component: CrmSettingsHubCopilotMessageSenderEditorSetting
	};

	function getMessage$t(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const copilotSection = {
		id: 'copilot',
		title: getMessage$t('CRM_SETTINGS_HUB_SECTION_COPILOT_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'copilot_calls',
			title: getMessage$t('CRM_SETTINGS_HUB_BLOCK_COPILOT_CALLS_TITLE'),
			icon: 'o-telephony',
			settings: [registration$13, registration$12, registration$11, registration$10, registration$14, registration$$, registration$_, registration$Z, registration$Y]
		}, {
			id: 'copilot_assist',
			title: getMessage$t('CRM_SETTINGS_HUB_BLOCK_COPILOT_ASSIST_TITLE'),
			icon: 'o-ai-stars',
			settings: [registration$X, registration$W, registration$V]
		}]
	};

	function getMessage$s(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$U = 'payment_systems';
	const navigationId$k = 'payment-systems';
	const title$k = getMessage$s('CRM_SETTINGS_HUB_SETTING_PAYMENT_SYSTEMS_TITLE');
	const why$k = getMessage$s('CRM_SETTINGS_HUB_SETTING_PAYMENT_SYSTEMS_WHY');
	const note$c = '';
	const optionKey$k = '';
	const description$k = why$k || note$c || optionKey$k;
	const CrmSettingsHubPaymentSystemsLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubPaymentSystemsSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$k,
				navigationId: navigationId$k,
				settingId: settingId$U,
				title: title$k
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$U = {
		id: settingId$U,
		navigationId: navigationId$k,
		component: CrmSettingsHubPaymentSystemsLink,
		searchText: composeNavigationSearchText(title$k, optionKey$k, note$c, why$k)
	};

	function getMessage$r(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$T = 'payment_marketplace';
	const navigationId$j = 'payment-marketplace';
	const title$j = getMessage$r('CRM_SETTINGS_HUB_SETTING_PAYMENT_MARKETPLACE_TITLE');
	const why$j = getMessage$r('CRM_SETTINGS_HUB_SETTING_PAYMENT_MARKETPLACE_WHY');
	const note$b = getMessage$r('CRM_SETTINGS_HUB_SETTING_PAYMENT_MARKETPLACE_NOTE');
	const optionKey$j = '';
	const description$j = why$j || note$b || optionKey$j;
	const CrmSettingsHubPaymentMarketplaceSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubPaymentMarketplaceSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$j,
				navigationId: navigationId$j,
				settingId: settingId$T,
				title: title$j
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$T = {
		id: settingId$T,
		navigationId: navigationId$j,
		component: CrmSettingsHubPaymentMarketplaceSetting,
		searchText: composeNavigationSearchText(title$j, optionKey$j, note$b, why$j)
	};

	function getMessage$q(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$S = 'requisites_templates';
	const navigationId$i = 'requisite-templates';
	const title$i = getMessage$q('CRM_SETTINGS_HUB_SETTING_REQUISITES_TEMPLATES_TITLE');
	const why$i = getMessage$q('CRM_SETTINGS_HUB_SETTING_REQUISITES_TEMPLATES_WHY');
	const optionKey$i = '';
	const description$i = why$i || optionKey$i;
	const CrmSettingsHubRequisitesTemplatesLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubRequisitesTemplatesSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$i,
				navigationId: navigationId$i,
				settingId: settingId$S,
				title: title$i
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$S = {
		id: settingId$S,
		navigationId: navigationId$i,
		component: CrmSettingsHubRequisitesTemplatesLink,
		searchText: composeNavigationSearchText(title$i, optionKey$i, '', why$i)
	};

	function getMessage$p(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$R = 'my_companies_requisites';
	const navigationId$h = 'my-companies';
	const title$h = getMessage$p('CRM_SETTINGS_HUB_SETTING_MY_COMPANIES_REQUISITES_TITLE');
	const why$h = getMessage$p('CRM_SETTINGS_HUB_SETTING_MY_COMPANIES_REQUISITES_WHY');
	const optionKey$h = '';
	const description$h = why$h || optionKey$h;
	const CrmSettingsHubMyCompaniesRequisitesLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubMyCompaniesRequisitesSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$h,
				navigationId: navigationId$h,
				settingId: settingId$R,
				title: title$h
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$R = {
		id: settingId$R,
		navigationId: navigationId$h,
		component: CrmSettingsHubMyCompaniesRequisitesLink,
		searchText: composeNavigationSearchText(title$h, optionKey$h, '', why$h)
	};

	function getMessage$o(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$Q = 'doc_numerators';
	const navigationId$g = 'document-numerators';
	const title$g = getMessage$o('CRM_SETTINGS_HUB_SETTING_DOC_NUMERATORS_TITLE');
	const why$g = getMessage$o('CRM_SETTINGS_HUB_SETTING_DOC_NUMERATORS_WHY');
	const note$a = '';
	const optionKey$g = '';
	const description$g = why$g || note$a || optionKey$g;
	const CrmSettingsHubDocNumeratorsLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDocNumeratorsSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$g,
				navigationId: navigationId$g,
				settingId: settingId$Q,
				title: title$g
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$Q = {
		id: settingId$Q,
		navigationId: navigationId$g,
		component: CrmSettingsHubDocNumeratorsLink,
		searchText: composeNavigationSearchText(title$g, optionKey$g, note$a, why$g)
	};

	function getMessage$n(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$P = 'numerator_invoices';
	const navigationId$f = 'smart-invoice-numerator';
	const title$f = getMessage$n('CRM_SETTINGS_HUB_SETTING_NUMERATOR_INVOICES_TITLE');
	const why$f = getMessage$n('CRM_SETTINGS_HUB_SETTING_NUMERATOR_INVOICES_WHY');
	const note$9 = '';
	const optionKey$f = '';
	const description$f = why$f || note$9 || optionKey$f;
	const CrmSettingsHubNumeratorInvoicesSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubNumeratorInvoicesSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$f,
				navigationId: navigationId$f,
				settingId: settingId$P,
				title: title$f
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$P = {
		id: settingId$P,
		navigationId: navigationId$f,
		component: CrmSettingsHubNumeratorInvoicesSetting,
		searchText: composeNavigationSearchText(title$f, optionKey$f, note$9, why$f)
	};

	function getMessage$m(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$O = 'numerator_invoices_old';
	const navigationId$e = 'legacy-invoice-numerator';
	const title$e = getMessage$m('CRM_SETTINGS_HUB_SETTING_NUMERATOR_INVOICES_OLD_TITLE');
	const why$e = getMessage$m('CRM_SETTINGS_HUB_SETTING_NUMERATOR_INVOICES_OLD_WHY');
	const note$8 = getMessage$m('CRM_SETTINGS_HUB_SETTING_NUMERATOR_INVOICES_OLD_NOTE');
	const optionKey$e = '';
	const description$e = why$e || note$8 || optionKey$e;
	const CrmSettingsHubNumeratorInvoicesOldSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubNumeratorInvoicesOldSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$e,
				navigationId: navigationId$e,
				settingId: settingId$O,
				title: title$e
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$O = {
		id: settingId$O,
		navigationId: navigationId$e,
		component: CrmSettingsHubNumeratorInvoicesOldSetting,
		searchText: composeNavigationSearchText(title$e, optionKey$e, note$8, why$e)
	};

	function getMessage$l(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$N = 'numerator_quotes';
	const navigationId$d = 'quote-numerator';
	const title$d = getMessage$l('CRM_SETTINGS_HUB_SETTING_NUMERATOR_QUOTES_TITLE');
	const why$d = getMessage$l('CRM_SETTINGS_HUB_SETTING_NUMERATOR_QUOTES_WHY');
	const note$7 = '';
	const optionKey$d = '';
	const description$d = why$d || note$7 || optionKey$d;
	const CrmSettingsHubNumeratorQuotesSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubNumeratorQuotesSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$d,
				navigationId: navigationId$d,
				settingId: settingId$N,
				title: title$d
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$N = {
		id: settingId$N,
		navigationId: navigationId$d,
		component: CrmSettingsHubNumeratorQuotesSetting,
		searchText: composeNavigationSearchText(title$d, optionKey$d, note$7, why$d)
	};

	const settingId$M = 'quote_days_before_close';
	const CrmSettingsHubQuoteDaysBeforeCloseSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubQuoteDaysBeforeCloseSetting',
		components: {
			CrmSettingsHubTextSettingView
		},
		setup() {
			useSettingState(settingId$M);
			return {};
		},
		template: `
		<CrmSettingsHubTextSettingView
			setting-id="quote_days_before_close"
		/>
	`
	});
	const registration$M = {
		id: settingId$M,
		component: CrmSettingsHubQuoteDaysBeforeCloseSetting
	};

	const settingId$L = 'smart_invoice_days_before_close';
	const CrmSettingsHubSmartInvoiceDaysBeforeCloseSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubSmartInvoiceDaysBeforeCloseSetting',
		components: {
			CrmSettingsHubTextSettingView
		},
		setup() {
			useSettingState(settingId$L);
			return {};
		},
		template: `
		<CrmSettingsHubTextSettingView
			setting-id="smart_invoice_days_before_close"
		/>
	`
	});
	const registration$L = {
		id: settingId$L,
		component: CrmSettingsHubSmartInvoiceDaysBeforeCloseSetting
	};

	const settingId$K = 'legacy_invoice';
	const CrmSettingsHubLegacyInvoiceSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubLegacyInvoiceSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$K);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="legacy_invoice"
		/>
	`
	});
	const registration$K = {
		id: settingId$K,
		component: CrmSettingsHubLegacyInvoiceSetting
	};

	const settingId$J = 'public_invoice_signature';
	const CrmSettingsHubPublicInvoiceSignatureSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubPublicInvoiceSignatureSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$J);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="public_invoice_signature"
		/>
	`
	});
	const registration$J = {
		id: settingId$J,
		component: CrmSettingsHubPublicInvoiceSignatureSetting
	};

	function getMessage$k(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const docsSection = {
		id: 'docs',
		title: getMessage$k('CRM_SETTINGS_HUB_SECTION_DOCS_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'invoices_and_quotes',
			title: getMessage$k('CRM_SETTINGS_HUB_BLOCK_INVOICES_AND_QUOTES_TITLE'),
			icon: 'o-invoice',
			settings: [registration$M, registration$L, registration$K, registration$J]
		}, {
			id: 'payment',
			title: getMessage$k('CRM_SETTINGS_HUB_BLOCK_PAYMENT_TITLE'),
			icon: 'o-payment',
			settings: [registration$U, registration$T]
		}, {
			id: 'requisites',
			title: getMessage$k('CRM_SETTINGS_HUB_BLOCK_REQUISITES_TITLE'),
			icon: 'o-company',
			settings: [registration$S, registration$R]
		}, {
			id: 'numerators',
			title: getMessage$k('CRM_SETTINGS_HUB_BLOCK_NUMERATORS_TITLE'),
			icon: 'o-numbered-list',
			settings: [registration$Q, registration$P, registration$O, registration$N]
		}]
	};

	const settingId$I = 'history_enable_export_event';
	const CrmSettingsHubHistoryEnableExportEventSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubHistoryEnableExportEventSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$I);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="history_enable_export_event"
		/>
	`
	});
	const registration$I = {
		id: settingId$I,
		component: CrmSettingsHubHistoryEnableExportEventSetting
	};

	const settingId$H = 'history_enable_view_event';
	const CrmSettingsHubHistoryEnableViewEventSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubHistoryEnableViewEventSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$H);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="history_enable_view_event"
		/>
	`
	});
	const registration$H = {
		id: settingId$H,
		component: CrmSettingsHubHistoryEnableViewEventSetting
	};

	const settingId$G = 'history_view_event_group_interval';
	const CrmSettingsHubHistoryViewEventGroupIntervalSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubHistoryViewEventGroupIntervalSetting',
		components: {
			CrmSettingsHubTextSettingView
		},
		setup() {
			useSettingState(settingId$G);
			return {};
		},
		template: `
		<CrmSettingsHubTextSettingView
			setting-id="history_view_event_group_interval"
		/>
	`
	});
	const registration$G = {
		id: settingId$G,
		component: CrmSettingsHubHistoryViewEventGroupIntervalSetting
	};

	const settingId$F = 'history_enable_lead_rm_event';
	const CrmSettingsHubHistoryEnableLeadRmEventSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubHistoryEnableLeadRmEventSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$F);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="history_enable_lead_rm_event"
		/>
	`
	});
	const registration$F = {
		id: settingId$F,
		component: CrmSettingsHubHistoryEnableLeadRmEventSetting
	};

	const settingId$E = 'history_enable_contact_rm_event';
	const CrmSettingsHubHistoryEnableContactRmEventSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubHistoryEnableContactRmEventSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$E);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="history_enable_contact_rm_event"
		/>
	`
	});
	const registration$E = {
		id: settingId$E,
		component: CrmSettingsHubHistoryEnableContactRmEventSetting
	};

	const settingId$D = 'history_enable_company_rm_event';
	const CrmSettingsHubHistoryEnableCompanyRmEventSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubHistoryEnableCompanyRmEventSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$D);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="history_enable_company_rm_event"
		/>
	`
	});
	const registration$D = {
		id: settingId$D,
		component: CrmSettingsHubHistoryEnableCompanyRmEventSetting
	};

	const settingId$C = 'history_enable_deal_rm_event';
	const CrmSettingsHubHistoryEnableDealRmEventSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubHistoryEnableDealRmEventSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$C);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="history_enable_deal_rm_event"
		/>
	`
	});
	const registration$C = {
		id: settingId$C,
		component: CrmSettingsHubHistoryEnableDealRmEventSetting
	};

	const settingId$B = 'history_enable_quote_rm_event';
	const CrmSettingsHubHistoryEnableQuoteRmEventSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubHistoryEnableQuoteRmEventSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$B);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="history_enable_quote_rm_event"
		/>
	`
	});
	const registration$B = {
		id: settingId$B,
		component: CrmSettingsHubHistoryEnableQuoteRmEventSetting
	};

	const settingId$A = 'enable_deal_recycle_bin';
	const CrmSettingsHubEnableDealRecycleBinSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEnableDealRecycleBinSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$A);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="enable_deal_recycle_bin"
		/>
	`
	});
	const registration$A = {
		id: settingId$A,
		component: CrmSettingsHubEnableDealRecycleBinSetting
	};

	const settingId$z = 'enable_lead_recycle_bin';
	const CrmSettingsHubEnableLeadRecycleBinSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEnableLeadRecycleBinSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$z);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="enable_lead_recycle_bin"
		/>
	`
	});
	const registration$z = {
		id: settingId$z,
		component: CrmSettingsHubEnableLeadRecycleBinSetting
	};

	const settingId$y = 'enable_contact_recycle_bin';
	const CrmSettingsHubEnableContactRecycleBinSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEnableContactRecycleBinSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$y);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="enable_contact_recycle_bin"
		/>
	`
	});
	const registration$y = {
		id: settingId$y,
		component: CrmSettingsHubEnableContactRecycleBinSetting
	};

	const settingId$x = 'enable_company_recycle_bin';
	const CrmSettingsHubEnableCompanyRecycleBinSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEnableCompanyRecycleBinSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$x);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="enable_company_recycle_bin"
		/>
	`
	});
	const registration$x = {
		id: settingId$x,
		component: CrmSettingsHubEnableCompanyRecycleBinSetting
	};

	const settingId$w = 'recyclebin_ttl';
	const CrmSettingsHubRecyclebinTtlSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubRecyclebinTtlSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$w);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="recyclebin_ttl"
		/>
	`
	});
	const registration$w = {
		id: settingId$w,
		component: CrmSettingsHubRecyclebinTtlSetting
	};

	function getMessage$j(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$v = 'volume';
	const navigationId$c = 'crm-volume';
	const title$c = getMessage$j('CRM_SETTINGS_HUB_SETTING_VOLUME_TITLE');
	const why$c = getMessage$j('CRM_SETTINGS_HUB_SETTING_VOLUME_WHY');
	const note$6 = getMessage$j('CRM_SETTINGS_HUB_SETTING_VOLUME_NOTE');
	const optionKey$c = '';
	const description$c = why$c || note$6 || optionKey$c;
	const CrmSettingsHubVolumeSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubVolumeSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$c,
				navigationId: navigationId$c,
				settingId: settingId$v,
				title: title$c
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$v = {
		id: settingId$v,
		navigationId: navigationId$c,
		component: CrmSettingsHubVolumeSetting,
		searchText: composeNavigationSearchText(title$c, optionKey$c, note$6, why$c)
	};

	function getMessage$i(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const historySection = {
		id: 'history',
		title: getMessage$i('CRM_SETTINGS_HUB_SECTION_HISTORY_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'events',
			title: getMessage$i('CRM_SETTINGS_HUB_BLOCK_EVENTS_TITLE'),
			icon: 'o-timeline',
			settings: [registration$I, registration$H, registration$G, registration$F, registration$E, registration$D, registration$C, registration$B]
		}, {
			id: 'recycle_bin',
			title: getMessage$i('CRM_SETTINGS_HUB_BLOCK_RECYCLE_BIN_TITLE'),
			icon: 'o-trashcan',
			settings: [registration$A, registration$z, registration$y, registration$x, registration$w]
		}, {
			id: 'disk_space',
			title: getMessage$i('CRM_SETTINGS_HUB_BLOCK_DISK_SPACE_TITLE'),
			icon: 'o-storage',
			settings: [registration$v]
		}]
	};

	function getMessage$h(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$u = 'external_sale';
	const navigationId$b = 'external-sale';
	const title$b = getMessage$h('CRM_SETTINGS_HUB_SETTING_EXTERNAL_SALE_TITLE');
	const why$b = getMessage$h('CRM_SETTINGS_HUB_SETTING_EXTERNAL_SALE_WHY');
	const optionKey$b = '';
	const description$b = why$b || optionKey$b;
	const CrmSettingsHubExternalSaleLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubExternalSaleSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$b,
				navigationId: navigationId$b,
				settingId: settingId$u,
				title: title$b
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$u = {
		id: settingId$u,
		navigationId: navigationId$b,
		component: CrmSettingsHubExternalSaleLink,
		searchText: composeNavigationSearchText(title$b, optionKey$b, '', why$b)
	};

	function getMessage$g(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$t = 'integrations_sms';
	const navigationId$a = 'sms-integrations';
	const title$a = getMessage$g('CRM_SETTINGS_HUB_SETTING_INTEGRATIONS_SMS_TITLE');
	const why$a = getMessage$g('CRM_SETTINGS_HUB_SETTING_INTEGRATIONS_SMS_WHY');
	const optionKey$a = '';
	const description$a = why$a || optionKey$a;
	const CrmSettingsHubIntegrationsSmsLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubIntegrationsSmsSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$a,
				navigationId: navigationId$a,
				settingId: settingId$t,
				title: title$a
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$t = {
		id: settingId$t,
		navigationId: navigationId$a,
		component: CrmSettingsHubIntegrationsSmsLink,
		searchText: composeNavigationSearchText(title$a, optionKey$a, '', why$a)
	};

	function getMessage$f(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$s = 'integrations_1c';
	const navigationId$9 = 'exchange-1c';
	const title$9 = getMessage$f('CRM_SETTINGS_HUB_SETTING_INTEGRATIONS_1C_TITLE');
	const why$9 = getMessage$f('CRM_SETTINGS_HUB_SETTING_INTEGRATIONS_1C_WHY');
	const optionKey$9 = '';
	const description$9 = why$9 || optionKey$9;
	const CrmSettingsHubIntegrations1cLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubIntegrations1cSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$9,
				navigationId: navigationId$9,
				settingId: settingId$s,
				title: title$9
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$s = {
		id: settingId$s,
		navigationId: navigationId$9,
		component: CrmSettingsHubIntegrations1cLink,
		searchText: composeNavigationSearchText(title$9, optionKey$9, '', why$9)
	};

	function getMessage$e(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$r = 'crm_migration';
	const navigationId$8 = 'crm-migration';
	const title$8 = getMessage$e('CRM_SETTINGS_HUB_SETTING_CRM_MIGRATION_TITLE');
	const why$8 = getMessage$e('CRM_SETTINGS_HUB_SETTING_CRM_MIGRATION_WHY');
	const note$5 = getMessage$e('CRM_SETTINGS_HUB_SETTING_CRM_MIGRATION_NOTE');
	const optionKey$8 = '';
	const description$8 = why$8 || note$5 || optionKey$8;
	const CrmSettingsHubCrmMigrationSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCrmMigrationSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$8,
				navigationId: navigationId$8,
				settingId: settingId$r,
				title: title$8
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$r = {
		id: settingId$r,
		navigationId: navigationId$8,
		component: CrmSettingsHubCrmMigrationSetting,
		searchText: composeNavigationSearchText(title$8, optionKey$8, note$5, why$8)
	};

	function getMessage$d(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const integrationsSection = {
		id: 'integrations',
		title: getMessage$d('CRM_SETTINGS_HUB_SECTION_INTEGRATIONS_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'external_systems',
			title: getMessage$d('CRM_SETTINGS_HUB_BLOCK_EXTERNAL_SYSTEMS_TITLE'),
			icon: 'o-connection',
			settings: [registration$u, registration$t, registration$s, registration$r]
		}]
	};

	const settingId$q = 'lead_default_list_view';
	const CrmSettingsHubLeadDefaultListViewSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubLeadDefaultListViewSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$q);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="lead_default_list_view"
		/>
	`
	});
	const registration$q = {
		id: settingId$q,
		component: CrmSettingsHubLeadDefaultListViewSetting
	};

	const settingId$p = 'contact_default_list_view';
	const CrmSettingsHubContactDefaultListViewSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubContactDefaultListViewSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$p);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="contact_default_list_view"
		/>
	`
	});
	const registration$p = {
		id: settingId$p,
		component: CrmSettingsHubContactDefaultListViewSetting
	};

	const settingId$o = 'company_default_list_view';
	const CrmSettingsHubCompanyDefaultListViewSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCompanyDefaultListViewSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$o);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="company_default_list_view"
		/>
	`
	});
	const registration$o = {
		id: settingId$o,
		component: CrmSettingsHubCompanyDefaultListViewSetting
	};

	const settingId$n = 'deal_default_list_view';
	const CrmSettingsHubDealDefaultListViewSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDealDefaultListViewSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$n);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="deal_default_list_view"
		/>
	`
	});
	const registration$n = {
		id: settingId$n,
		component: CrmSettingsHubDealDefaultListViewSetting
	};

	const settingId$m = 'invoice_default_list_view';
	const CrmSettingsHubInvoiceDefaultListViewSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubInvoiceDefaultListViewSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$m);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="invoice_default_list_view"
		/>
	`
	});
	const registration$m = {
		id: settingId$m,
		component: CrmSettingsHubInvoiceDefaultListViewSetting
	};

	const settingId$l = 'enable_user_name_sorting';
	const CrmSettingsHubEnableUserNameSortingSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEnableUserNameSortingSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$l);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="enable_user_name_sorting"
		/>
	`
	});
	const registration$l = {
		id: settingId$l,
		component: CrmSettingsHubEnableUserNameSortingSetting
	};

	const settingId$k = 'enable_simple_time_format';
	const CrmSettingsHubEnableSimpleTimeFormatSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEnableSimpleTimeFormatSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$k);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="enable_simple_time_format"
		/>
	`
	});
	const registration$k = {
		id: settingId$k,
		component: CrmSettingsHubEnableSimpleTimeFormatSetting
	};

	const settingId$j = 'activity_default_list_view';
	const CrmSettingsHubActivityDefaultListViewSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubActivityDefaultListViewSetting',
		components: {
			CrmSettingsHubSelectSettingView
		},
		setup() {
			useSettingState(settingId$j);
			return {};
		},
		template: `
		<CrmSettingsHubSelectSettingView
			setting-id="activity_default_list_view"
		/>
	`
	});
	const registration$j = {
		id: settingId$j,
		component: CrmSettingsHubActivityDefaultListViewSetting
	};

	const settingId$i = 'file_previewer';
	const CrmSettingsHubFilePreviewerSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubFilePreviewerSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$i);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="file_previewer"
		/>
	`
	});
	const registration$i = {
		id: settingId$i,
		component: CrmSettingsHubFilePreviewerSetting
	};

	const settingId$h = 'livefeed_merge';
	const CrmSettingsHubLivefeedMergeSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubLivefeedMergeSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$h);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="livefeed_merge"
		/>
	`
	});
	const registration$h = {
		id: settingId$h,
		component: CrmSettingsHubLivefeedMergeSetting
	};

	function getMessage$c(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const interfaceSection = {
		id: 'interface',
		title: getMessage$c('CRM_SETTINGS_HUB_SECTION_INTERFACE_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'list_views',
			title: getMessage$c('CRM_SETTINGS_HUB_BLOCK_LIST_VIEWS_TITLE'),
			icon: 'o-list-viewer',
			settings: [registration$j, registration$q, registration$p, registration$o, registration$n, registration$m]
		}, {
			id: 'display',
			title: getMessage$c('CRM_SETTINGS_HUB_BLOCK_DISPLAY_TITLE'),
			icon: 'o-screen',
			settings: [registration$i, registration$h, registration$l, registration$k]
		}]
	};

	const settingId$g = 'enable_slider';
	const CrmSettingsHubEnableSliderSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEnableSliderSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$g);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="enable_slider"
		/>
	`
	});
	const registration$g = {
		id: settingId$g,
		component: CrmSettingsHubEnableSliderSetting
	};

	const settingId$f = 'enable_depricated_statuses';
	const CrmSettingsHubEnableDepricatedStatusesSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEnableDepricatedStatusesSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$f);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="enable_depricated_statuses"
		/>
	`
	});
	const registration$f = {
		id: settingId$f,
		component: CrmSettingsHubEnableDepricatedStatusesSetting
	};

	const settingId$e = 'enable_auto_using_finished_lead';
	const CrmSettingsHubEnableAutoUsingFinishedLeadSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEnableAutoUsingFinishedLeadSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$e);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="enable_auto_using_finished_lead"
		/>
	`
	});
	const registration$e = {
		id: settingId$e,
		component: CrmSettingsHubEnableAutoUsingFinishedLeadSetting
	};

	function getMessage$b(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const legacySection = {
		id: 'legacy',
		title: getMessage$b('CRM_SETTINGS_HUB_SECTION_LEGACY_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'compatibility',
			title: getMessage$b('CRM_SETTINGS_HUB_BLOCK_COMPATIBILITY_TITLE'),
			icon: 'o-alert',
			settings: [registration$g, registration$f, registration$e]
		}]
	};

	const settingId$d = 'rest_enable_req_uf_check';
	const CrmSettingsHubRestEnableReqUfCheckSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubRestEnableReqUfCheckSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$d);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="rest_enable_req_uf_check"
		/>
	`
	});
	const registration$d = {
		id: settingId$d,
		component: CrmSettingsHubRestEnableReqUfCheckSetting
	};

	function getMessage$a(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$c = 'marketplace';
	const navigationId$7 = 'crm-marketplace';
	const title$7 = getMessage$a('CRM_SETTINGS_HUB_SETTING_MARKETPLACE_TITLE');
	const why$7 = getMessage$a('CRM_SETTINGS_HUB_SETTING_MARKETPLACE_WHY');
	const note$4 = getMessage$a('CRM_SETTINGS_HUB_SETTING_MARKETPLACE_NOTE');
	const optionKey$7 = '';
	const description$7 = why$7 || note$4 || optionKey$7;
	const CrmSettingsHubMarketplaceSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubMarketplaceSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$7,
				navigationId: navigationId$7,
				settingId: settingId$c,
				title: title$7
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$c = {
		id: settingId$c,
		navigationId: navigationId$7,
		component: CrmSettingsHubMarketplaceSetting,
		searchText: composeNavigationSearchText(title$7, optionKey$7, note$4, why$7)
	};

	function getMessage$9(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$b = 'app_configuration';
	const navigationId$6 = 'app-configuration';
	const title$6 = getMessage$9('CRM_SETTINGS_HUB_SETTING_APP_CONFIGURATION_TITLE');
	const why$6 = getMessage$9('CRM_SETTINGS_HUB_SETTING_APP_CONFIGURATION_WHY');
	const note$3 = getMessage$9('CRM_SETTINGS_HUB_SETTING_APP_CONFIGURATION_NOTE');
	const optionKey$6 = '';
	const description$6 = why$6 || note$3 || optionKey$6;
	const CrmSettingsHubAppConfigurationSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubAppConfigurationSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$6,
				navigationId: navigationId$6,
				settingId: settingId$b,
				title: title$6
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$b = {
		id: settingId$b,
		navigationId: navigationId$6,
		component: CrmSettingsHubAppConfigurationSetting,
		searchText: composeNavigationSearchText(title$6, optionKey$6, note$3, why$6)
	};

	function getMessage$8(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const restSection = {
		id: 'rest',
		title: getMessage$8('CRM_SETTINGS_HUB_SECTION_REST_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'rest_api',
			title: getMessage$8('CRM_SETTINGS_HUB_BLOCK_REST_API_TITLE'),
			icon: 'o-developer-resources',
			settings: [registration$d]
		}, {
			id: 'applications',
			title: getMessage$8('CRM_SETTINGS_HUB_BLOCK_APPLICATIONS_TITLE'),
			icon: 'o-apps',
			settings: [registration$c, registration$b]
		}]
	};

	function getMessage$7(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$a = 'pipelines';
	const navigationId$5 = 'pipelines';
	const title$5 = getMessage$7('CRM_SETTINGS_HUB_SETTING_PIPELINES_TITLE');
	const why$5 = getMessage$7('CRM_SETTINGS_HUB_SETTING_PIPELINES_WHY');
	const optionKey$5 = '';
	const description$5 = why$5 || optionKey$5;
	const CrmSettingsHubPipelinesLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubPipelinesSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$5,
				navigationId: navigationId$5,
				settingId: settingId$a,
				title: title$5
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$a = {
		id: settingId$a,
		navigationId: navigationId$5,
		component: CrmSettingsHubPipelinesLink,
		searchText: composeNavigationSearchText(title$5, optionKey$5, '', why$5)
	};

	function getMessage$6(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$9 = 'user_fields';
	const navigationId$4 = 'user-fields';
	const title$4 = getMessage$6('CRM_SETTINGS_HUB_SETTING_USER_FIELDS_TITLE');
	const why$4 = getMessage$6('CRM_SETTINGS_HUB_SETTING_USER_FIELDS_WHY');
	const optionKey$4 = '';
	const description$4 = why$4 || optionKey$4;
	const CrmSettingsHubUserFieldsLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubUserFieldsSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$4,
				navigationId: navigationId$4,
				settingId: settingId$9,
				title: title$4
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$9 = {
		id: settingId$9,
		navigationId: navigationId$4,
		component: CrmSettingsHubUserFieldsLink,
		searchText: composeNavigationSearchText(title$4, optionKey$4, '', why$4)
	};

	function getMessage$5(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$8 = 'directories';
	const navigationId$3 = 'directories';
	const title$3 = getMessage$5('CRM_SETTINGS_HUB_SETTING_DIRECTORIES_TITLE');
	const why$3 = getMessage$5('CRM_SETTINGS_HUB_SETTING_DIRECTORIES_WHY');
	const note$2 = getMessage$5('CRM_SETTINGS_HUB_SETTING_DIRECTORIES_NOTE');
	const optionKey$3 = '';
	const description$3 = why$3 || note$2 || optionKey$3;
	const CrmSettingsHubDirectoriesSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDirectoriesSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$3,
				navigationId: navigationId$3,
				settingId: settingId$8,
				title: title$3
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$8 = {
		id: settingId$8,
		navigationId: navigationId$3,
		component: CrmSettingsHubDirectoriesSetting,
		searchText: composeNavigationSearchText(title$3, optionKey$3, note$2, why$3)
	};

	function getMessage$4(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$7 = 'stop_list';
	const navigationId$2 = 'stop-list';
	const title$2 = getMessage$4('CRM_SETTINGS_HUB_SETTING_STOP_LIST_TITLE');
	const why$2 = getMessage$4('CRM_SETTINGS_HUB_SETTING_STOP_LIST_WHY');
	const optionKey$2 = '';
	const description$2 = why$2 || optionKey$2;
	const CrmSettingsHubStopListLink = ui_vue3.defineComponent({
		name: 'CrmSettingsHubStopListSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$2,
				navigationId: navigationId$2,
				settingId: settingId$7,
				title: title$2
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$7 = {
		id: settingId$7,
		navigationId: navigationId$2,
		component: CrmSettingsHubStopListLink,
		searchText: composeNavigationSearchText(title$2, optionKey$2, '', why$2)
	};

	function getMessage$3(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$6 = 'analytics_reports';
	const navigationId$1 = 'analytics-reports';
	const title$1 = getMessage$3('CRM_SETTINGS_HUB_SETTING_ANALYTICS_REPORTS_TITLE');
	const why$1 = getMessage$3('CRM_SETTINGS_HUB_SETTING_ANALYTICS_REPORTS_WHY');
	const note$1 = getMessage$3('CRM_SETTINGS_HUB_SETTING_ANALYTICS_REPORTS_NOTE');
	const optionKey$1 = '';
	const description$1 = why$1 || note$1 || optionKey$1;
	const CrmSettingsHubAnalyticsReportsSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubAnalyticsReportsSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description: description$1,
				navigationId: navigationId$1,
				settingId: settingId$6,
				title: title$1
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$6 = {
		id: settingId$6,
		navigationId: navigationId$1,
		component: CrmSettingsHubAnalyticsReportsSetting,
		searchText: composeNavigationSearchText(title$1, optionKey$1, note$1, why$1)
	};

	function getMessage$2(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const settingId$5 = 'locations';
	const navigationId = 'locations';
	const title = getMessage$2('CRM_SETTINGS_HUB_SETTING_LOCATIONS_TITLE');
	const why = getMessage$2('CRM_SETTINGS_HUB_SETTING_LOCATIONS_WHY');
	const note = getMessage$2('CRM_SETTINGS_HUB_SETTING_LOCATIONS_NOTE');
	const optionKey = '';
	const description = why || note || optionKey;
	const CrmSettingsHubLocationsSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubLocationsSetting',
		components: {
			CrmSettingsHubSidePanelLink
		},
		setup() {
			return {
				description,
				navigationId,
				settingId: settingId$5,
				title
			};
		},
		template: `
		<CrmSettingsHubSidePanelLink
			:setting-id="settingId"
			:navigation-id="navigationId"
			:description="description"
			:title="title"
		/>
	`
	});
	const registration$5 = {
		id: settingId$5,
		navigationId,
		component: CrmSettingsHubLocationsSetting,
		searchText: composeNavigationSearchText(title, optionKey, note, why)
	};

	const settingId$4 = 'conversion_enable_autocreate';
	const readonlyTrueLabel = main_core.Loc.getMessage('CRM_SETTINGS_HUB_VALUE_YES') ?? '';
	const CrmSettingsHubConversionEnableAutocreateSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubConversionEnableAutocreateSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$4);
			return {
				readonlyTrueLabel
			};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="conversion_enable_autocreate"
			:readonly-true-label="readonlyTrueLabel"
		/>
	`
	});
	const registration$4 = {
		id: settingId$4,
		component: CrmSettingsHubConversionEnableAutocreateSetting
	};

	const settingId$3 = 'enable_auto_gen_rc';
	const CrmSettingsHubEnableAutoGenRcSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEnableAutoGenRcSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$3);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="enable_auto_gen_rc"
		/>
	`
	});
	const registration$3 = {
		id: settingId$3,
		component: CrmSettingsHubEnableAutoGenRcSetting
	};

	const settingId$2 = 'enable_close_date_sync';
	const CrmSettingsHubEnableCloseDateSyncSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubEnableCloseDateSyncSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$2);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="enable_close_date_sync"
		/>
	`
	});
	const registration$2 = {
		id: settingId$2,
		component: CrmSettingsHubEnableCloseDateSyncSetting
	};

	const settingId$1 = 'act_task_keep_unbound';
	const CrmSettingsHubActTaskKeepUnboundSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubActTaskKeepUnboundSetting',
		components: {
			CrmSettingsHubToggleSettingView
		},
		setup() {
			useSettingState(settingId$1);
			return {};
		},
		template: `
		<CrmSettingsHubToggleSettingView
			setting-id="act_task_keep_unbound"
		/>
	`
	});
	const registration$1 = {
		id: settingId$1,
		component: CrmSettingsHubActTaskKeepUnboundSetting
	};

	const settingId = 'deal_days_before_close';
	const CrmSettingsHubDealDaysBeforeCloseSetting = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDealDaysBeforeCloseSetting',
		components: {
			CrmSettingsHubTextSettingView
		},
		setup() {
			useSettingState(settingId);
			return {};
		},
		template: `
		<CrmSettingsHubTextSettingView
			setting-id="deal_days_before_close"
		/>
	`
	});
	const registration = {
		id: settingId,
		component: CrmSettingsHubDealDaysBeforeCloseSetting
	};

	function getMessage$1(key) {
		return main_core.Loc.getMessage(key) ?? '';
	}
	const salesSection = {
		id: 'sales',
		title: getMessage$1('CRM_SETTINGS_HUB_SECTION_SALES_TITLE'),
		type: 'settings-group',
		blocks: [{
			id: 'funnels',
			title: getMessage$1('CRM_SETTINGS_HUB_BLOCK_FUNNELS_TITLE'),
			icon: 'o-filter-funnel',
			settings: [registration$a]
		}, {
			id: 'fields_and_reports',
			title: getMessage$1('CRM_SETTINGS_HUB_BLOCK_FIELDS_AND_REPORTS_TITLE'),
			icon: 'o-table',
			settings: [registration$9, registration$8, registration$7, registration$6, registration$5]
		}, {
			id: 'deals',
			title: getMessage$1('CRM_SETTINGS_HUB_BLOCK_DEALS_TITLE'),
			icon: 'o-handshake',
			settings: [registration, registration$4, registration$3, registration$2, registration$1]
		}]
	};

	const settingsSectionRegistry = [salesSection, clientsSection, activitiesSection, automationSection, copilotSection, commsSection, docsSection, catalogSection, accessSection, integrationsSection, interfaceSection, historySection, restSection, legacySection];

	const capabilityPackProps = {
		capability: {
			type: Object,
			required: true
		},
		activeCapabilityId: {
			type: String,
			default: null
		},
		selectedSectionId: {
			type: String,
			default: null
		},
		query: {
			type: String,
			required: true
		}
	};
	const capabilityPackEmits = {
		'select-capability': _capability => true,
		'content-sections-change': _payload => true,
		activate: _action => true
	};
	const registrationByComponent = new Map();
	const stateByInstance = new WeakMap();
	settingsSectionRegistry.forEach(section => {
		section.blocks.forEach(block => {
			block.settings.forEach(setting => {
				registrationByComponent.set(setting.component, {
					section,
					block,
					setting
				});
			});
		});
	});
	function getInstanceState(instance) {
		const currentState = stateByInstance.get(instance);
		if (currentState !== undefined) {
			return currentState;
		}
		const newState = {
			lastSignature: null,
			scheduledSignature: null,
			notificationVersion: 0
		};
		stateByInstance.set(instance, newState);
		return newState;
	}
	function flattenSlotChildren(children) {
		if (Array.isArray(children)) {
			return children.flatMap(child => flattenSlotChildren(child));
		}
		if (children === null || children === undefined || main_core.Type.isBoolean(children)) {
			return [];
		}
		if (main_core.Type.isString(children)) {
			if (children.trim() === '') {
				return [];
			}
			throw new TypeError('CrmSettingsHubCapabilityPack does not support text children');
		}
		if (!ui_vue3.isVNode(children)) {
			throw new TypeError('CrmSettingsHubCapabilityPack expects registered component VNodes');
		}
		if (children.type === ui_vue3.Fragment) {
			return flattenSlotChildren(children.children);
		}
		if (children.type === ui_vue3.Comment) {
			return [];
		}
		if (children.type === ui_vue3.Text) {
			return flattenSlotChildren(children.children);
		}
		if (main_core.Type.isString(children.type)) {
			throw new TypeError('CrmSettingsHubCapabilityPack does not support native HTML children');
		}
		return [children];
	}
	function registerSlotNodes(nodes) {
		return nodes.map(vnode => {
			const location = registrationByComponent.get(vnode.type);
			if (location === undefined) {
				throw new TypeError('CrmSettingsHubCapabilityPack child component must be registered');
			}
			return {
				vnode,
				location
			};
		});
	}
	function filterNavigationNodes(nodes, navigationContext) {
		return nodes.filter(({
			location: {
				setting
			}
		}) => setting.navigationId === undefined || navigationContext.get(setting.navigationId) !== null);
	}
	function filterScopedNodes(nodes, capability, settingsStateContext) {
		const relatedIds = new Set(capability.relatedSettingIds);
		const availableIds = new Set(nodes.map(({
			location
		}) => location.setting.id));
		const visibleIds = new Set(nodes.filter(({
			location: {
				setting
			}
		}) => setting.navigationId !== undefined || settingsStateContext.isVisible(setting.id)).map(({
			location
		}) => location.setting.id));
		return nodes.filter(({
			location: {
				setting
			}
		}) => {
			if (!visibleIds.has(setting.id)) {
				return false;
			}
			if (relatedIds.has(setting.id)) {
				const parentId = setting.parentId;
				return parentId === undefined || availableIds.has(parentId) && visibleIds.has(parentId);
			}
			return nodes.some(({
				location: {
					setting: child
				}
			}) => child.parentId === setting.id && relatedIds.has(child.id) && visibleIds.has(child.id));
		});
	}
	function getVisibleSections(nodes, query, settingsStateContext) {
		const filter = new HubFilter();
		filter.setQuery(query);
		return settingsSectionRegistry.flatMap(section => {
			const blocks = section.blocks.flatMap(block => {
				const blockNodes = nodes.filter(({
					location
				}) => location.section === section && location.block === block);
				const visibleSettingIds = new Set(filter.filterBlock(block.title, blockNodes.map(({
					location
				}) => ({
					...location.setting,
					searchText: location.setting.navigationId === undefined ? settingsStateContext.getSearchText(location.setting.id) : location.setting.searchText ?? ''
				}))).map(setting => setting.id));
				const visibleNodes = blockNodes.filter(({
					location
				}) => visibleSettingIds.has(location.setting.id)).filter(({
					location
				}) => location.setting.parentId === undefined).map(({
					vnode,
					location
				}) => location.setting.id === 'activity_enable_unconnected_recipients' ? ui_vue3.cloneVNode(vnode, {
					showDependent: visibleSettingIds.has('activity_outgoing_email_owner_type')
				}) : vnode);
				return visibleNodes.length === 0 ? [] : [{
					registration: block,
					nodes: visibleNodes
				}];
			});
			return blocks.length === 0 ? [] : [{
				registration: section,
				blocks
			}];
		});
	}
	function getContentSections(sections) {
		return sections.map(({
			registration
		}) => ({
			id: registration.id,
			title: registration.title,
			type: registration.type
		}));
	}
	function getSectionsSignature(capabilityId, sections) {
		return JSON.stringify([capabilityId, ...sections.map(({
			id
		}) => id)]);
	}
	const CrmSettingsHubCapabilityPack = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCapabilityPack',
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		setup() {
			return {
				navigationContext: useNavigationContext(),
				settingsStateContext: useSettingsStateContext()
			};
		},
		beforeUnmount() {
			this.invalidateSectionsChange();
			stateByInstance.delete(this);
		},
		methods: {
			handleSelectCapability() {
				this.$emit('select-capability', this.capability);
			},
			handleActivate(action) {
				this.$emit('activate', action);
			},
			invalidateSectionsChange() {
				const state = getInstanceState(this);
				state.notificationVersion += 1;
				state.lastSignature = null;
				state.scheduledSignature = null;
			},
			scheduleSectionsChange(sections) {
				const capabilityId = this.capability.id;
				const signature = getSectionsSignature(capabilityId, sections);
				const state = getInstanceState(this);
				if (signature === state.lastSignature || signature === state.scheduledSignature) {
					return;
				}
				state.notificationVersion += 1;
				state.scheduledSignature = signature;
				const notificationVersion = state.notificationVersion;
				void ui_vue3.nextTick(() => {
					if (state.notificationVersion !== notificationVersion || this.activeCapabilityId !== capabilityId || this.capability.id !== capabilityId) {
						return;
					}
					state.lastSignature = signature;
					state.scheduledSignature = null;
					this.$emit('content-sections-change', {
						capabilityId,
						sections
					});
				});
			}
		},
		render() {
			if (this.activeCapabilityId !== null && this.activeCapabilityId !== this.capability.id) {
				this.invalidateSectionsChange();
				return null;
			}
			const slotNodes = this.$slots.default?.() ?? [];
			const registeredNodes = filterScopedNodes(filterNavigationNodes(registerSlotNodes(flattenSlotChildren(slotNodes)), this.navigationContext), this.capability, this.settingsStateContext);
			if (this.activeCapabilityId === null) {
				this.invalidateSectionsChange();
				if (registeredNodes.length === 0) {
					return null;
				}
				return ui_vue3.h(CrmSettingsHubCapabilityCard, {
					capability: this.capability,
					interactive: true,
					onSelect: this.handleSelectCapability
				});
			}
			const visibleSections = getVisibleSections(registeredNodes, this.query, this.settingsStateContext);
			this.scheduleSectionsChange(getContentSections(visibleSections));
			const selectedSection = visibleSections.find(({
				registration
			}) => registration.id === this.selectedSectionId);
			if (selectedSection === undefined) {
				return ui_vue3.h(ui_vue3.Fragment);
			}
			return ui_vue3.h(ui_vue3.Fragment, null, selectedSection.blocks.map(({
				registration,
				nodes
			}) => ui_vue3.h(CrmSettingsHubSettingsBlock, {
				key: registration.id,
				id: registration.id,
				title: registration.title,
				icon: registration.icon,
				visible: true
			}, {
				default: () => nodes.map(vnode => ui_vue3.cloneVNode(vnode, {
					onActivate: this.handleActivate
				}))
			})));
		}
	});

	const CrmSettingsHubBitrixGptCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubBitrixGptCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubCopilotFillItemFromCallSetting,
			CrmSettingsHubCopilotCallAssessmentSetting,
			CrmSettingsHubCopilotAnalyzeCommunicationSetting,
			CrmSettingsHubCopilotSummarizeSetting,
			CrmSettingsHubCopilotRepeatSaleSetting,
			CrmSettingsHubCopilotFillCrmTextSetting,
			CrmSettingsHubCopilotMessageSenderEditorSetting,
			CrmSettingsHubAiCallProcessingAutoSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubCopilotFillItemFromCallSetting />
			<CrmSettingsHubCopilotCallAssessmentSetting />
			<CrmSettingsHubCopilotAnalyzeCommunicationSetting />
			<CrmSettingsHubCopilotSummarizeSetting />
			<CrmSettingsHubCopilotRepeatSaleSetting />
			<CrmSettingsHubCopilotFillCrmTextSetting />
			<CrmSettingsHubCopilotMessageSenderEditorSetting />
			<CrmSettingsHubAiCallProcessingAutoSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubCommunicationsCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCommunicationsCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubActivityEnableUnconnectedRecipientsSetting,
			CrmSettingsHubEnableB24EmailSignSetting,
			CrmSettingsHubCalltoFrmtSetting,
			CrmSettingsHubIntegrationsSetting,
			CrmSettingsHubSmsMarketplaceSetting,
			CrmSettingsHubCalltoUrlTemplateSetting,
			CrmSettingsHubCalltoClickHandlerSetting,
			CrmSettingsHubCalltoNormalizeNumberSetting,
			CrmSettingsHubSmsLimitsSetting,
			CrmSettingsHubIntegrationsSmsLink,
			CrmSettingsHubCrmSenderSetting,
			CrmSettingsHubAiCallProcessingAutoSetting,
			CrmSettingsHubCopilotFillItemFromCallSetting,
			CrmSettingsHubCopilotCallAssessmentSetting,
			CrmSettingsHubCopilotAnalyzeCommunicationSetting,
			CrmSettingsHubCopilotSummarizeSetting,
			CrmSettingsHubCopilotMessageSenderEditorSetting,
			CrmSettingsHubCopilotFillCrmTextSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubActivityEnableUnconnectedRecipientsSetting />
			<CrmSettingsHubEnableB24EmailSignSetting />
			<CrmSettingsHubCalltoFrmtSetting />
			<CrmSettingsHubIntegrationsSetting />
			<CrmSettingsHubSmsMarketplaceSetting />
			<CrmSettingsHubCalltoUrlTemplateSetting />
			<CrmSettingsHubCalltoClickHandlerSetting />
			<CrmSettingsHubCalltoNormalizeNumberSetting />
			<CrmSettingsHubSmsLimitsSetting />
			<CrmSettingsHubIntegrationsSmsLink />
			<CrmSettingsHubCrmSenderSetting />
			<CrmSettingsHubAiCallProcessingAutoSetting />
			<CrmSettingsHubCopilotFillItemFromCallSetting />
			<CrmSettingsHubCopilotCallAssessmentSetting />
			<CrmSettingsHubCopilotAnalyzeCommunicationSetting />
			<CrmSettingsHubCopilotSummarizeSetting />
			<CrmSettingsHubCopilotMessageSenderEditorSetting />
			<CrmSettingsHubCopilotFillCrmTextSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubCrmMailCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCrmMailCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubActMarkFwdEmaiOutgoingSetting,
			CrmSettingsHubActivityEnableUnconnectedRecipientsSetting,
			CrmSettingsHubEnableB24EmailSignSetting,
			CrmSettingsHubEmailServiceCodeAllocationSetting,
			CrmSettingsHubMailSendsaveLink,
			CrmSettingsHubActivityOutgoingEmailOwnerTypeSetting,
			CrmSettingsHubMailTrackerSetting,
			CrmSettingsHubMailTemplatesLink
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubActMarkFwdEmaiOutgoingSetting />
			<CrmSettingsHubActivityEnableUnconnectedRecipientsSetting />
			<CrmSettingsHubEnableB24EmailSignSetting />
			<CrmSettingsHubEmailServiceCodeAllocationSetting />
			<CrmSettingsHubMailSendsaveLink />
			<CrmSettingsHubActivityOutgoingEmailOwnerTypeSetting />
			<CrmSettingsHubMailTrackerSetting />
			<CrmSettingsHubMailTemplatesLink />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubDupControlCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDupControlCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubDupCtrlLeadSetting,
			CrmSettingsHubDupCtrlContactSetting,
			CrmSettingsHubDupCtrlCompanySetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubDupCtrlLeadSetting />
			<CrmSettingsHubDupCtrlContactSetting />
			<CrmSettingsHubDupCtrlCompanySetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubStoplistCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubStoplistCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubStopListLink
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubStopListLink />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubCatalogCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubCatalogCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubCurrenciesLink,
			CrmSettingsHubTaxesLink,
			CrmSettingsHubMeasuresLink,
			CrmSettingsHubProductPropsLink
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubCurrenciesLink />
			<CrmSettingsHubTaxesLink />
			<CrmSettingsHubMeasuresLink />
			<CrmSettingsHubProductPropsLink />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubDocumentsCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDocumentsCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubDocNumeratorsLink,
			CrmSettingsHubNumeratorInvoicesSetting,
			CrmSettingsHubNumeratorInvoicesOldSetting,
			CrmSettingsHubNumeratorQuotesSetting,
			CrmSettingsHubRequisitesTemplatesLink
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubDocNumeratorsLink />
			<CrmSettingsHubNumeratorInvoicesSetting />
			<CrmSettingsHubNumeratorInvoicesOldSetting />
			<CrmSettingsHubNumeratorQuotesSetting />
			<CrmSettingsHubRequisitesTemplatesLink />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubPaymentsCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubPaymentsCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubPaymentSystemsLink,
			CrmSettingsHubPaymentMarketplaceSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubPaymentSystemsLink />
			<CrmSettingsHubPaymentMarketplaceSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubRequisitesCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubRequisitesCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubRequisitesTemplatesLink,
			CrmSettingsHubMyCompaniesRequisitesLink
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubRequisitesTemplatesLink />
			<CrmSettingsHubMyCompaniesRequisitesLink />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubUserFieldsCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubUserFieldsCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubUserFieldsLink,
			CrmSettingsHubRestEnableReqUfCheckSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubUserFieldsLink />
			<CrmSettingsHubRestEnableReqUfCheckSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubActivitiesCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubActivitiesCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubActCalShowComplCallSetting,
			CrmSettingsHubActCalShowComplMeetingSetting,
			CrmSettingsHubIsCountersUseActivityResponsibleSetting,
			CrmSettingsHubActivityRemoveEntityBadgesIntervalDaysSetting,
			CrmSettingsHubIsCreateCalendarEventForCallSetting,
			CrmSettingsHubActCalKeepReassignCallSetting,
			CrmSettingsHubActCalKeepReassignMeetingSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubActCalShowComplCallSetting />
			<CrmSettingsHubActCalShowComplMeetingSetting />
			<CrmSettingsHubIsCountersUseActivityResponsibleSetting />
			<CrmSettingsHubActivityRemoveEntityBadgesIntervalDaysSetting />
			<CrmSettingsHubIsCreateCalendarEventForCallSetting />
			<CrmSettingsHubActCalKeepReassignCallSetting />
			<CrmSettingsHubActCalKeepReassignMeetingSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubDistributionCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubDistributionCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubLeadAutomationLink,
			CrmSettingsHubDealAutomationLink,
			CrmSettingsHubOrderAutomationLink
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubLeadAutomationLink />
			<CrmSettingsHubDealAutomationLink />
			<CrmSettingsHubOrderAutomationLink />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubPermissionsCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubPermissionsCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubLeadOpenedFlagSetting,
			CrmSettingsHubDealOpenedFlagSetting,
			CrmSettingsHubCompanyOpenedFlagSetting,
			CrmSettingsHubPermissionsSetting,
			CrmSettingsHubContactOpenedFlagSetting,
			CrmSettingsHubQuoteOpenedFlagSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubLeadOpenedFlagSetting />
			<CrmSettingsHubDealOpenedFlagSetting />
			<CrmSettingsHubCompanyOpenedFlagSetting />
			<CrmSettingsHubPermissionsSetting />
			<CrmSettingsHubContactOpenedFlagSetting />
			<CrmSettingsHubQuoteOpenedFlagSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubIntegrationsCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubIntegrationsCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubIntegrations1cLink,
			CrmSettingsHubExternalSaleLink,
			CrmSettingsHubIntegrationsSmsLink,
			CrmSettingsHubIntegrationsSetting,
			CrmSettingsHubSmsMarketplaceSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubIntegrations1cLink />
			<CrmSettingsHubExternalSaleLink />
			<CrmSettingsHubIntegrationsSmsLink />
			<CrmSettingsHubIntegrationsSetting />
			<CrmSettingsHubSmsMarketplaceSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubMarketplaceCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubMarketplaceCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubMarketplaceSetting,
			CrmSettingsHubAppConfigurationSetting,
			CrmSettingsHubSmsMarketplaceSetting,
			CrmSettingsHubPaymentMarketplaceSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubMarketplaceSetting />
			<CrmSettingsHubAppConfigurationSetting />
			<CrmSettingsHubSmsMarketplaceSetting />
			<CrmSettingsHubPaymentMarketplaceSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubMigrationCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubMigrationCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubCrmMigrationSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubCrmMigrationSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubRestCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubRestCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubRestEnableReqUfCheckSetting,
			CrmSettingsHubAppConfigurationSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubRestEnableReqUfCheckSetting />
			<CrmSettingsHubAppConfigurationSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubAutoActivitiesCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubAutoActivitiesCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubIsCountersUseActivityResponsibleSetting,
			CrmSettingsHubActivityRemoveEntityBadgesIntervalDaysSetting,
			CrmSettingsHubLeadActCompletionCfgSetting,
			CrmSettingsHubActTaskKeepUnboundSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubIsCountersUseActivityResponsibleSetting />
			<CrmSettingsHubActivityRemoveEntityBadgesIntervalDaysSetting />
			<CrmSettingsHubLeadActCompletionCfgSetting />
			<CrmSettingsHubActTaskKeepUnboundSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubAutomationCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubAutomationCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubLeadAutomationLink,
			CrmSettingsHubDealAutomationLink,
			CrmSettingsHubOrderAutomationLink,
			CrmSettingsHubBusinessProcessesLink,
			CrmSettingsHubAiCallProcessingAutoSetting,
			CrmSettingsHubCopilotFillItemFromCallSetting,
			CrmSettingsHubCopilotCallAssessmentSetting,
			CrmSettingsHubCopilotAnalyzeCommunicationSetting,
			CrmSettingsHubCopilotSummarizeSetting,
			CrmSettingsHubCopilotRepeatSaleSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubLeadAutomationLink />
			<CrmSettingsHubDealAutomationLink />
			<CrmSettingsHubOrderAutomationLink />
			<CrmSettingsHubBusinessProcessesLink />
			<CrmSettingsHubAiCallProcessingAutoSetting />
			<CrmSettingsHubCopilotFillItemFromCallSetting />
			<CrmSettingsHubCopilotCallAssessmentSetting />
			<CrmSettingsHubCopilotAnalyzeCommunicationSetting />
			<CrmSettingsHubCopilotSummarizeSetting />
			<CrmSettingsHubCopilotRepeatSaleSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubConversionCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubConversionCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubConversionEnableAutocreateSetting,
			CrmSettingsHubEnableAutoUsingFinishedLeadSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubConversionEnableAutocreateSetting />
			<CrmSettingsHubEnableAutoUsingFinishedLeadSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubPipelinesCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubPipelinesCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubEnableCloseDateSyncSetting,
			CrmSettingsHubPipelinesLink
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubEnableCloseDateSyncSetting />
			<CrmSettingsHubPipelinesLink />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const CrmSettingsHubRepeatSalesCapability = ui_vue3.defineComponent({
		name: 'CrmSettingsHubRepeatSalesCapability',
		components: {
			CrmSettingsHubCapabilityPack,
			CrmSettingsHubEnableAutoGenRcSetting,
			CrmSettingsHubConversionEnableAutocreateSetting,
			CrmSettingsHubEnableAutoUsingFinishedLeadSetting,
			CrmSettingsHubCopilotRepeatSaleSetting
		},
		props: capabilityPackProps,
		emits: capabilityPackEmits,
		template: `
		<CrmSettingsHubCapabilityPack
			:capability="capability"
			:active-capability-id="activeCapabilityId"
			:selected-section-id="selectedSectionId"
			:query="query"
			@select-capability="$emit('select-capability', $event)"
			@content-sections-change="$emit('content-sections-change', $event)"
			@activate="$emit('activate', $event)"
		>
			<CrmSettingsHubEnableAutoGenRcSetting />
			<CrmSettingsHubConversionEnableAutocreateSetting />
			<CrmSettingsHubEnableAutoUsingFinishedLeadSetting />
			<CrmSettingsHubCopilotRepeatSaleSetting />
		</CrmSettingsHubCapabilityPack>
	`
	});

	const callToId = 'crm.format.callto';
	const callToValuePaths = ['format', 'urlTemplate', 'clickHandler', 'normalizeNumber'];
	function validateBindingIds(registry, bindings) {
		for (const id of registry.keys()) {
			if (!bindings.has(id)) {
				throw new Error(`Missing setting binding: "${id}"`);
			}
		}
		for (const id of bindings.keys()) {
			if (!registry.has(id)) {
				throw new Error(`Unknown setting binding id: "${id}"`);
			}
		}
	}
	function validateValuePath(id, binding) {
		if (binding.valuePath === undefined) {
			if (binding.id === callToId) {
				throw new Error(`Missing value path for setting binding: "${id}"`);
			}
			return;
		}
		if (binding.id !== callToId || !callToValuePaths.includes(binding.valuePath)) {
			throw new Error(`Unknown setting binding value path: "${binding.valuePath}"`);
		}
	}
	function validateIdCounts(idCounts) {
		for (const [id, count] of idCounts) {
			if (count > 1 && id !== callToId) {
				throw new Error(`Duplicate setting binding id: "${id}"`);
			}
		}
	}
	function validateV2Bindings(bindings) {
		const idCounts = new Map();
		const actualCallToPaths = new Set();
		for (const [id, binding] of bindings) {
			if (binding.kind !== 'v2') {
				continue;
			}
			validateValuePath(id, binding);
			idCounts.set(binding.id, (idCounts.get(binding.id) ?? 0) + 1);
			if (binding.valuePath !== undefined) {
				actualCallToPaths.add(binding.valuePath);
			}
		}
		validateIdCounts(idCounts);
		if (idCounts.get(callToId) !== callToValuePaths.length || actualCallToPaths.size !== callToValuePaths.length) {
			throw new Error(`Invalid repeated setting binding id: "${callToId}"`);
		}
	}
	function validateNavigationBindings(registry, bindings) {
		const navigationIds = new Set();
		for (const [id, registration] of registry) {
			const binding = bindings.get(id);
			if (binding === undefined) {
				throw new Error(`Missing setting binding: "${id}"`);
			}
			const {
				navigationId
			} = registration;
			if (binding.kind === 'navigation') {
				if (navigationId === undefined || navigationId.trim() === '') {
					throw new Error(`Missing navigation id for setting registration: "${id}"`);
				}
			} else if (navigationId !== undefined) {
				throw new Error(`Unexpected navigation id for setting registration: "${id}"`);
			}
			if (navigationId !== undefined) {
				if (navigationIds.has(navigationId)) {
					throw new Error(`Duplicate setting navigation id: "${navigationId}"`);
				}
				navigationIds.add(navigationId);
			}
		}
	}
	function validateSettingBindings(registry, bindings) {
		validateBindingIds(registry, bindings);
		validateNavigationBindings(registry, bindings);
		validateV2Bindings(bindings);
	}
	function validateParentIds(registry) {
		for (const [id] of registry) {
			const visited = new Set([id]);
			let parentId = registry.get(id)?.parentId;
			while (parentId !== undefined) {
				if (!registry.has(parentId)) {
					throw new Error(`Unknown setting parent id: "${parentId}"`);
				}
				if (visited.has(parentId)) {
					throw new Error(`Circular setting parent: "${id}"`);
				}
				visited.add(parentId);
				parentId = registry.get(parentId)?.parentId;
			}
		}
	}
	function validateCapabilitySettingIds(ids, registry, bindings) {
		const seen = new Set();
		for (const id of ids) {
			if (!registry.has(id)) {
				throw new Error(`Unknown capability setting id: "${id}"`);
			}
			const binding = bindings.get(id);
			if (binding === undefined || binding.kind === 'unsupported') {
				throw new Error(`Unsupported capability setting binding: "${id}"`);
			}
			const registration = registry.get(id);
			if (registration?.navigationId === undefined !== (binding.kind === 'v2')) {
				throw new Error(`Incompatible capability setting binding: "${id}"`);
			}
			if (seen.has(id)) {
				throw new Error(`Duplicate capability setting id: "${id}"`);
			}
			seen.add(id);
		}
	}
	function validateCapabilityLinks(catalog, registry, bindings) {
		for (const group of catalog.groups) {
			for (const capability of group.capabilities) {
				validateCapabilitySettingIds(capability.relatedSettingIds, registry, bindings);
			}
		}
	}
	function createSettingRegistry(sections, bindings = settingBindingRegistry) {
		const registry = new Map();
		for (const section of sections) {
			for (const block of section.blocks) {
				for (const setting of block.settings) {
					if (registry.has(setting.id)) {
						throw new Error(`Duplicate setting registration id: "${setting.id}"`);
					}
					registry.set(setting.id, setting);
				}
			}
		}
		validateSettingBindings(registry, bindings);
		validateParentIds(registry);
		return registry;
	}
	const settingRegistry = createSettingRegistry(settingsSectionRegistry);

	function getMessage(messageId) {
		return main_core.Loc.getMessage(messageId) ?? messageId;
	}
	const capabilityCatalog = {
		groups: [{
			id: 'sales',
			title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_GROUP_SALES_TITLE'),
			capabilities: [{
				id: 'repeat-sales',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_REPEAT_SALES_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_REPEAT_SALES_TASK'),
				relatedSettingIds: ['enable_auto_gen_rc', 'conversion_enable_autocreate', 'enable_auto_using_finished_lead', 'copilot_repeat_sale'],
				icon: 'o-refresh',
				component: CrmSettingsHubRepeatSalesCapability
			}, {
				id: 'pipelines',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_PIPELINES_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_PIPELINES_TASK'),
				relatedSettingIds: ['enable_close_date_sync', 'pipelines'],
				icon: 'o-handshake',
				component: CrmSettingsHubPipelinesCapability
			}, {
				id: 'conversion',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_CONVERSION_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_CONVERSION_TASK'),
				relatedSettingIds: ['conversion_enable_autocreate', 'enable_auto_using_finished_lead'],
				icon: 'o-lead',
				component: CrmSettingsHubConversionCapability
			}, {
				id: 'auto-activities',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_AUTO_ACTIVITIES_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_AUTO_ACTIVITIES_TASK'),
				relatedSettingIds: ['is_counters_use_activity_responsible', 'activity_remove_entity_badges_interval_days', 'lead_act_completion_cfg', 'act_task_keep_unbound'],
				icon: 'o-calendar',
				component: CrmSettingsHubAutoActivitiesCapability
			}, {
				id: 'automation',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_AUTOMATION_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_AUTOMATION_TASK'),
				relatedSettingIds: ['lead_automation', 'deal_automation', 'order_automation', 'bizproc', 'ai_call_processing_auto', 'copilot_fill_item_from_call', 'copilot_call_assessment', 'copilot_analyze_communication', 'copilot_summarize', 'copilot_repeat_sale'],
				icon: 'o-robot',
				component: CrmSettingsHubAutomationCapability
			}]
		}, {
			id: 'clients',
			title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_GROUP_CLIENTS_TITLE'),
			capabilities: [{
				id: 'communications',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_COMMUNICATIONS_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_COMMUNICATIONS_TASK'),
				relatedSettingIds: ['activity_enable_unconnected_recipients', 'enable_b24_email_sign', 'callto_frmt', 'integrations', 'sms_marketplace', 'callto_url_template', 'callto_click_handler', 'callto_normalize_number', 'sms_limits', 'integrations_sms', 'crm_sender', 'ai_call_processing_auto', 'copilot_fill_item_from_call', 'copilot_call_assessment', 'copilot_analyze_communication', 'copilot_summarize', 'copilot_message_sender_editor', 'copilot_fill_crm_text'],
				icon: 'o-phone-up',
				component: CrmSettingsHubCommunicationsCapability
			}, {
				id: 'stoplist',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_STOPLIST_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_STOPLIST_TASK'),
				relatedSettingIds: ['stop_list'],
				icon: 'o-black-list',
				component: CrmSettingsHubStoplistCapability
			}, {
				id: 'dup-control',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_DUP_CONTROL_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_DUP_CONTROL_TASK'),
				relatedSettingIds: ['dup_ctrl_lead', 'dup_ctrl_contact', 'dup_ctrl_company'],
				icon: 'o-duplicate',
				component: CrmSettingsHubDupControlCapability
			}, {
				id: 'crm-mail',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_CRM_MAIL_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_CRM_MAIL_TASK'),
				relatedSettingIds: ['act_mark_fwd_emai_outgoing', 'activity_enable_unconnected_recipients', 'enable_b24_email_sign', 'email_service_code_allocation', 'mail_sendsave', 'activity_outgoing_email_owner_type', 'mail_tracker', 'mail_templates'],
				icon: 'o-mail',
				component: CrmSettingsHubCrmMailCapability
			}]
		}, {
			id: 'employees',
			title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_GROUP_EMPLOYEES_TITLE'),
			capabilities: [{
				id: 'permissions',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_PERMISSIONS_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_PERMISSIONS_TASK'),
				relatedSettingIds: ['lead_opened_flag', 'deal_opened_flag', 'company_opened_flag', 'permissions', 'contact_opened_flag', 'quote_opened_flag'],
				icon: 'o-key',
				component: CrmSettingsHubPermissionsCapability
			}, {
				id: 'activities',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_ACTIVITIES_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_ACTIVITIES_TASK'),
				relatedSettingIds: ['act_cal_show_compl_call', 'act_cal_show_compl_meeting', 'is_counters_use_activity_responsible', 'activity_remove_entity_badges_interval_days', 'is_create_calendar_event_for_call', 'act_cal_keep_reassign_call', 'act_cal_keep_reassign_meeting'],
				icon: 'o-calendar',
				component: CrmSettingsHubActivitiesCapability
			}, {
				id: 'distribution',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_DISTRIBUTION_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_DISTRIBUTION_TASK'),
				relatedSettingIds: ['lead_automation', 'deal_automation', 'order_automation'],
				icon: 'o-business-process',
				component: CrmSettingsHubDistributionCapability
			}]
		}, {
			id: 'data',
			title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_GROUP_DATA_TITLE'),
			capabilities: [{
				id: 'user-fields',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_USER_FIELDS_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_USER_FIELDS_TASK'),
				relatedSettingIds: ['user_fields', 'rest_enable_req_uf_check'],
				icon: 'o-form',
				component: CrmSettingsHubUserFieldsCapability
			}, {
				id: 'requisites',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_REQUISITES_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_REQUISITES_TASK'),
				relatedSettingIds: ['requisites_templates', 'my_companies_requisites'],
				icon: 'o-company',
				component: CrmSettingsHubRequisitesCapability
			}, {
				id: 'documents',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_DOCUMENTS_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_DOCUMENTS_TASK'),
				relatedSettingIds: ['doc_numerators', 'numerator_invoices', 'numerator_invoices_old', 'numerator_quotes', 'requisites_templates'],
				icon: 'o-file',
				component: CrmSettingsHubDocumentsCapability
			}, {
				id: 'payments',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_PAYMENTS_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_PAYMENTS_TASK'),
				relatedSettingIds: ['payment_systems', 'payment_marketplace'],
				icon: 'o-payment',
				component: CrmSettingsHubPaymentsCapability
			}, {
				id: 'catalog',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_CATALOG_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_CATALOG_TASK'),
				relatedSettingIds: ['currencies', 'taxes', 'measures', 'product_props'],
				icon: 'o-box',
				component: CrmSettingsHubCatalogCapability
			}]
		}, {
			id: 'grow',
			title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_GROUP_GROW_TITLE'),
			capabilities: [{
				id: 'migration',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_MIGRATION_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_MIGRATION_TASK'),
				relatedSettingIds: ['crm_migration'],
				icon: 'o-refresh',
				component: CrmSettingsHubMigrationCapability
			}, {
				id: 'integrations',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_INTEGRATIONS_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_INTEGRATIONS_TASK'),
				relatedSettingIds: ['integrations_1c', 'external_sale', 'integrations_sms', 'integrations', 'sms_marketplace'],
				icon: 'o-apps',
				component: CrmSettingsHubIntegrationsCapability
			}, {
				id: 'marketplace',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_MARKETPLACE_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_MARKETPLACE_TASK'),
				relatedSettingIds: ['marketplace', 'app_configuration', 'sms_marketplace', 'payment_marketplace'],
				icon: 'o-market',
				component: CrmSettingsHubMarketplaceCapability
			}, {
				id: 'rest',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_REST_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_REST_TASK'),
				relatedSettingIds: ['rest_enable_req_uf_check', 'app_configuration'],
				icon: 'o-settings',
				component: CrmSettingsHubRestCapability
			}]
		}, {
			id: 'ai',
			title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_GROUP_AI_TITLE'),
			capabilities: [{
				id: 'bitrix-gpt',
				title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_BITRIX_GPT_TITLE'),
				task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_BITRIX_GPT_TASK'),
				relatedSettingIds: ['copilot_fill_item_from_call', 'copilot_call_assessment', 'copilot_analyze_communication', 'copilot_summarize', 'copilot_repeat_sale', 'copilot_fill_crm_text', 'copilot_message_sender_editor', 'ai_call_processing_auto'],
				icon: 'o-copilot',
				component: CrmSettingsHubBitrixGptCapability
			}]
		}]
	};
	validateCapabilityLinks(capabilityCatalog, settingRegistry, settingBindingRegistry);

	const capabilitiesSection = {
		id: 'capabilities',
		title: main_core.Loc.getMessage('CRM_SETTINGS_HUB_SECTION_CAPABILITIES_TITLE') ?? '',
		type: 'capabilities-catalog',
		catalog: capabilityCatalog
	};
	[capabilitiesSection, ...settingsSectionRegistry];

	const defaultSectionId = settingsSectionRegistry[0]?.id ?? null;
	const customCalltoFormat = 3;
	const customCalltoSettingIds = new Set(['callto_url_template', 'callto_click_handler']);
	const independentCopilotChildIds = new Set(['copilot_fill_fields_lead', 'copilot_fill_fields_contact', 'copilot_fill_fields_company', 'copilot_fill_fields_deal']);
	function isVisibleByCalltoFormat(id, settingsStateContext) {
		return !customCalltoSettingIds.has(id) || settingsStateContext.get('callto_frmt').raw === customCalltoFormat;
	}
	function collectVisibleSettingIds(section, filter, settingsStateContext, navigationContext, capability = null) {
		const ids = new Set();
		const relatedIds = capability === null ? null : new Set(capability.relatedSettingIds);
		for (const block of section.blocks) {
			const availableSettings = block.settings.filter(setting => setting.navigationId === undefined || navigationContext.get(setting.navigationId) !== null).filter(setting => setting.navigationId !== undefined || settingsStateContext.isVisible(setting.id)).filter(setting => isVisibleByCalltoFormat(setting.id, settingsStateContext));
			const availableIds = new Set(availableSettings.map(setting => setting.id));
			const scopedIds = new Set(availableSettings.filter(setting => relatedIds === null || relatedIds.has(setting.id)).map(setting => setting.id));
			for (const setting of availableSettings) {
				if (setting.parentId !== undefined && scopedIds.has(setting.id)) {
					scopedIds.add(setting.parentId);
				}
			}
			const scopedSettings = availableSettings.filter(setting => scopedIds.has(setting.id)).filter(setting => setting.parentId === undefined || availableIds.has(setting.parentId) || independentCopilotChildIds.has(setting.id)).map(setting => ({
				...setting,
				searchText: setting.navigationId === undefined ? settingsStateContext.getSearchText(setting.id) : setting.searchText ?? ''
			}));
			for (const setting of filter.filterBlock(block.title, scopedSettings)) {
				ids.add(setting.id);
			}
		}
		return ids;
	}
	function createRootState() {
		return {
			rootElement: ui_vue3.ref(null),
			contentElement: ui_vue3.ref(null),
			query: ui_vue3.ref(''),
			selectedSectionId: ui_vue3.ref(defaultSectionId),
			activeCapabilityId: ui_vue3.ref(null),
			activeMatrixSettingId: ui_vue3.ref(null)
		};
	}
	function createFilter(query) {
		const filter = new HubFilter();
		filter.setQuery(query);
		return filter;
	}
	function createRootDerived(state, settingsStateContext, navigationContext, capabilitiesEnabled) {
		const activeCapability = ui_vue3.computed(() => {
			if (!capabilitiesEnabled.value || state.activeCapabilityId.value === null) {
				return null;
			}
			for (const group of capabilitiesSection.catalog.groups) {
				const capability = group.capabilities.find(({
					id
				}) => id === state.activeCapabilityId.value);
				if (capability !== undefined) {
					return capability;
				}
			}
			return null;
		});
		const activeMatrix = ui_vue3.computed(() => {
			const id = state.activeMatrixSettingId.value;
			return id === null ? null : settingsStateContext.get(id).matrix ?? null;
		});
		const filter = ui_vue3.computed(() => createFilter(state.query.value));
		const visibleSettingIdsBySection = ui_vue3.computed(() => {
			const currentFilter = filter.value;
			return new Map(settingsSectionRegistry.map(section => [section.id, collectVisibleSettingIds(section, currentFilter, settingsStateContext, navigationContext, activeCapability.value)]));
		});
		const visibleSections = ui_vue3.computed(() => {
			const idsBySection = visibleSettingIdsBySection.value;
			const settingsSections = settingsSectionRegistry.filter(section => (idsBySection.get(section.id)?.size ?? 0) > 0);
			const showCapabilities = capabilitiesEnabled.value && activeCapability.value === null && (state.query.value === '' || capabilitiesSection.catalog.groups.some(group => group.capabilities.some(capability => filter.value.matchesCapability(capability))));
			return showCapabilities ? [capabilitiesSection, ...settingsSections] : settingsSections;
		});
		const currentSection = ui_vue3.computed(() => {
			if (capabilitiesEnabled.value && activeCapability.value === null && state.selectedSectionId.value === capabilitiesSection.id) {
				return capabilitiesSection;
			}
			return settingsSectionRegistry.find(section => section.id === state.selectedSectionId.value) ?? null;
		});
		const visibleSettingIds = ui_vue3.computed(() => {
			if (currentSection.value?.type !== 'settings-group') {
				return new Set();
			}
			return visibleSettingIdsBySection.value.get(currentSection.value.id) ?? new Set();
		});
		const isNarrowed = ui_vue3.computed(() => state.query.value !== '');
		const panelTitle = ui_vue3.computed(() => currentSection.value?.type === 'settings-group' ? currentSection.value.title : activeCapability.value?.title ?? '');
		const titleId = ui_vue3.computed(() => {
			if (activeCapability.value !== null) {
				return currentSection.value?.type === 'settings-group' ? `crm-settings-hub-settings-section-${currentSection.value.id}-title` : 'crm-settings-hub-application-active-capability-title';
			}
			if (currentSection.value?.type === 'capabilities-catalog') {
				return 'crm-settings-hub-application-capabilities-title';
			}
			return currentSection.value?.type === 'settings-group' ? `crm-settings-hub-settings-section-${currentSection.value.id}-title` : null;
		});
		return {
			activeCapability,
			activeMatrix,
			currentSection,
			isNarrowed,
			panelTitle,
			titleId,
			visibleSections,
			visibleSettingIds
		};
	}
	function resetContentScroll(element) {
		const scrollContainer = element;
		if (scrollContainer !== null) {
			scrollContainer.scrollTop = 0;
		}
	}
	function focusWithin(root, selector) {
		root?.querySelector(selector)?.focus({
			preventScroll: true
		});
	}
	function createQueryCommands(state, derived) {
		const {
			contentElement,
			query,
			selectedSectionId
		} = state;
		let queryTimer = null;
		function cancelPendingQuery() {
			if (queryTimer !== null) {
				window.clearTimeout(queryTimer);
				queryTimer = null;
			}
		}
		function applyQuery(value) {
			query.value = createFilter(value).query;
			queryTimer = null;
			if (derived.visibleSections.value.some(section => section.id === selectedSectionId.value)) {
				return;
			}
			const [firstVisibleSection] = derived.visibleSections.value;
			if (firstVisibleSection !== undefined) {
				selectedSectionId.value = firstVisibleSection.id;
				ui_vue3.nextTick(() => resetContentScroll(contentElement.value));
			}
		}
		function updateQuery(value) {
			cancelPendingQuery();
			queryTimer = window.setTimeout(() => applyQuery(value), 150);
		}
		function resetQuery() {
			cancelPendingQuery();
			query.value = '';
			if (!derived.visibleSections.value.some(section => section.id === selectedSectionId.value)) {
				selectedSectionId.value = derived.visibleSections.value[0]?.id ?? null;
				ui_vue3.nextTick(() => resetContentScroll(contentElement.value));
			}
		}
		return {
			cancelPendingQuery,
			resetQuery,
			updateQuery
		};
	}
	function createNavigationCommands(state, derived) {
		const {
			contentElement,
			rootElement,
			selectedSectionId
		} = state;
		function selectSection(id) {
			if (!derived.visibleSections.value.some(section => section.id === id)) {
				return;
			}
			selectedSectionId.value = id;
			ui_vue3.nextTick(() => {
				resetContentScroll(contentElement.value);
				focusWithin(rootElement.value, '.crm-settings-hub-application__menu-item[aria-current="page"]');
			});
		}
		return {
			selectSection
		};
	}
	function createSettingCommands(state, settingsStateContext) {
		const {
			activeMatrixSettingId
		} = state;
		function activate(action) {
			if (action.type === 'matrix') {
				const matrix = settingRegistry.has(action.settingId) ? settingsStateContext.get(action.settingId).matrix ?? null : null;
				activeMatrixSettingId.value = matrix === null ? null : action.settingId;
				return;
			}
			activateConfigTarget(action);
		}
		function closeMatrix() {
			activeMatrixSettingId.value = null;
		}
		return {
			activate,
			closeMatrix
		};
	}
	function createCapabilityCommands(state, derived, settingsStateContext, navigationContext, queryCommands, capabilitiesEnabled) {
		const {
			activeCapabilityId,
			contentElement,
			rootElement,
			selectedSectionId
		} = state;
		function selectCapability(capability) {
			if (!capabilitiesEnabled.value || !capabilitiesSection.catalog.groups.some(group => group.capabilities.some(({
				id
			}) => id === capability.id))) {
				return;
			}
			const hasVisibleSettings = settingsSectionRegistry.some(section => collectVisibleSettingIds(section, createFilter(''), settingsStateContext, navigationContext, capability).size > 0);
			if (!hasVisibleSettings) {
				return;
			}
			queryCommands.resetQuery();
			activeCapabilityId.value = capability.id;
			selectedSectionId.value = derived.visibleSections.value[0]?.id ?? null;
			ui_vue3.nextTick(() => {
				resetContentScroll(contentElement.value);
				focusWithin(rootElement.value, '[data-testid="crm-settings-hub-application-active-capability-clear"]');
			});
		}
		function clearCapability() {
			queryCommands.cancelPendingQuery();
			activeCapabilityId.value = null;
			selectedSectionId.value = derived.visibleSections.value[0]?.id ?? null;
			ui_vue3.nextTick(() => {
				resetContentScroll(contentElement.value);
				focusWithin(rootElement.value, '.crm-settings-hub-application__menu-item[aria-current="page"]');
			});
		}
		return {
			selectCapability,
			clearCapability
		};
	}
	const ignoreUpdateError = () => {};
	const CrmSettingsHubRoot = ui_vue3.defineComponent({
		name: 'CrmSettingsHubRoot',
		components: {
			CrmSettingsHubActiveCapabilityChip,
			CrmSettingsHubCapabilitiesPanel,
			CrmSettingsHubEmptyState,
			CrmSettingsHubHubSidebar,
			CrmSettingsHubMatrixDialog,
			CrmSettingsHubSettingsGroupPanel
		},
		props: {
			capabilitiesEnabled: {
				type: Boolean,
				required: true
			},
			settingsState: {
				type: Object,
				required: true
			},
			settingsService: {
				type: Object,
				default: null
			},
			refreshCoordinator: {
				type: Object,
				default: null
			},
			onUpdateError: {
				type: Function,
				default: ignoreUpdateError
			},
			readOnly: {
				type: Boolean,
				default: true
			}
		},
		setup(props) {
			const {
				capabilitiesEnabled,
				onUpdateError,
				refreshCoordinator,
				settingsService,
				settingsState
			} = ui_vue3.toRefs(props);
			const navigationContext = useNavigationContext();
			const settingsStateContext = provideSettingsState(settingsState.value, {
				beginDraft: id => refreshCoordinator.value?.beginDraft(id),
				endDraft: id => refreshCoordinator.value?.endDraft(id)
			});
			refreshCoordinator.value?.setApplyPresentation(settingsStateContext.replacePresentation);
			if (settingsService.value !== null) {
				settingsStateContext.setUpdateHandler(createUpdateSetting(settingsStateContext, navigationContext, settingsService.value, onUpdateError.value, refreshCoordinator.value));
			}
			const state = createRootState();
			const derived = createRootDerived(state, settingsStateContext, navigationContext, capabilitiesEnabled);
			const queryCommands = createQueryCommands(state, derived);
			const capabilityCommands = createCapabilityCommands(state, derived, settingsStateContext, navigationContext, queryCommands, capabilitiesEnabled);
			const navigationCommands = createNavigationCommands(state, derived);
			const settingCommands = createSettingCommands(state, settingsStateContext);
			ui_vue3.onBeforeUnmount(() => {
				queryCommands.cancelPendingQuery();
				state.activeMatrixSettingId.value = null;
			});
			ui_vue3.watch(capabilitiesEnabled, enabled => {
				if (!enabled && state.activeCapabilityId.value !== null) {
					capabilityCommands.clearCapability();
				}
			});
			return {
				...state,
				...derived,
				activate: settingCommands.activate,
				clearCapability: capabilityCommands.clearCapability,
				closeMatrix: settingCommands.closeMatrix,
				resetQuery: queryCommands.resetQuery,
				selectSection: navigationCommands.selectSection,
				selectCapability: capabilityCommands.selectCapability,
				capabilitiesSection,
				updateQuery: queryCommands.updateQuery
			};
		},
		template: `
		<div
			ref="rootElement"
			class="crm-settings-hub-application"
			data-testid="crm-settings-hub-application-root"
		>
			<div
				class="crm-settings-hub-application__layout"
				data-testid="crm-settings-hub-application-layout"
			>
				<CrmSettingsHubHubSidebar
					:sections="visibleSections"
					:selected-id="selectedSectionId"
					:query="query"
					@select-section="selectSection"
					@update-query="updateQuery"
					@clear-query="resetQuery"
				/>
				<div
					ref="contentElement"
					class="crm-settings-hub-application__content"
					data-testid="crm-settings-hub-application-content"
				>
					<CrmSettingsHubActiveCapabilityChip
						v-if="activeCapability !== null"
						:title="activeCapability.title"
						@clear="clearCapability"
					/>
					<section
						class="crm-settings-hub-application__panel"
						data-testid="crm-settings-hub-application-panel"
						:class="{ '--catalog': currentSection?.type === 'capabilities-catalog' }"
						role="region"
						tabindex="-1"
						:aria-labelledby="titleId"
					>
						<h1
							v-if="activeCapability !== null"
							:id="titleId"
							class="crm-settings-hub-application__title crm-settings-hub-application__sr-only"
						>{{ panelTitle }}</h1>
						<CrmSettingsHubCapabilitiesPanel
							v-if="capabilitiesEnabled && (activeCapability !== null || currentSection?.type === 'capabilities-catalog')"
							:section="capabilitiesSection"
							:query="query"
							:active-capability-id="activeCapabilityId"
							:selected-section-id="selectedSectionId"
							@select-capability="selectCapability"
							@reset-search="resetQuery"
							@activate="activate"
						/>
						<CrmSettingsHubEmptyState
							v-if="visibleSections.length === 0 && (activeCapability !== null || currentSection === null)"
							:narrowed="isNarrowed"
							@reset="resetQuery"
						/>
						<CrmSettingsHubSettingsGroupPanel
							v-if="activeCapability === null && currentSection?.type === 'settings-group'"
							:section="currentSection"
							:visible-setting-ids="visibleSettingIds"
							:is-narrowed="isNarrowed"
							@reset-search="resetQuery"
							@activate="activate"
						/>
					</section>
				</div>
			</div>
			<CrmSettingsHubMatrixDialog
				:setting-id="activeMatrixSettingId"
				:matrix="activeMatrix"
				:open="activeMatrix !== null"
				@close="closeMatrix"
			/>
		</div>
	`
	});

	let nextInstanceNumber = 0;
	class RefreshCoordinator {
		#read;
		#apply = null;
		#instanceId = `${Math.random().toString(36).slice(2)}_${++nextInstanceNumber}`;
		#nextEventNumber = 0;
		#ownEventIds = new Set();
		#draftIds = new Set();
		#saves = new Map();
		#externalSeq = 0;
		#coveredSeq = 0;
		#interactionEpoch = 0;
		#appliedVersion = 0;
		#deadline = 0;
		#timer = null;
		#reading = false;
		#reconcilePending = false;
		#retryCount = 0;
		#retryBlocked = false;
		#savedSnapshot = null;
		#disposed = false;
		constructor(read) {
			this.#read = read;
		}
		setApplyPresentation(apply) {
			this.#apply = apply;
			this.#flush();
		}
		onSignal(eventId) {
			if (this.#disposed || eventId !== null && this.#ownEventIds.has(eventId)) {
				return;
			}
			this.#externalSeq++;
			this.#deadline = Date.now() + 3000;
			this.#retryCount = 0;
			this.#retryBlocked = false;
			this.#schedule();
		}
		beginDraft(id) {
			if (!this.#disposed && !this.#draftIds.has(id)) {
				this.#draftIds.add(id);
				this.#interactionEpoch++;
				this.#clearTimer();
			}
		}
		endDraft(id) {
			if (this.#draftIds.delete(id)) {
				this.#flush();
			}
		}
		createEventId() {
			const eventId = `${this.#instanceId}_${++this.#nextEventNumber}`;
			this.#ownEventIds.add(eventId);
			return eventId;
		}
		reserveSave(eventId) {
			const reservation = {
				eventId
			};
			this.#saves.set(reservation, null);
			this.#interactionEpoch++;
			this.#clearTimer();
			return reservation;
		}
		sentSave(reservation) {
			const cutoff = this.#externalSeq;
			this.#saves.set(reservation, cutoff);
			return cutoff;
		}
		cancelSave(reservation) {
			this.#saves.delete(reservation);
			this.#flush();
		}
		finishSave(reservation, presentation) {
			if (!this.#saves.has(reservation) || this.#disposed) {
				return;
			}
			const cutoff = this.#saves.get(reservation) ?? 0;
			this.#saves.delete(reservation);
			if (presentation === null) {
				const hadExternalDirty = this.#externalSeq > this.#coveredSeq;
				this.#reconcilePending = true;
				if (!hadExternalDirty) {
					this.#deadline = Date.now() + 3000;
				}
				this.#retryBlocked = false;
			} else {
				this.#coveredSeq = Math.max(this.#coveredSeq, cutoff);
				this.#savedSnapshot = {
					presentation,
					cutoff
				};
			}
			this.#flush();
		}
		dispose() {
			this.#disposed = true;
			this.#clearTimer();
			this.#draftIds.clear();
			this.#saves.clear();
			this.#apply = null;
		}
		#hasBarrier() {
			return this.#draftIds.size > 0 || this.#saves.size > 0;
		}
		#isDirty() {
			return this.#externalSeq > this.#coveredSeq || this.#reconcilePending;
		}
		#clearTimer() {
			if (this.#timer !== null) {
				window.clearTimeout(this.#timer);
				this.#timer = null;
			}
		}
		#flush() {
			if (this.#disposed || this.#hasBarrier() || this.#apply === null) {
				return;
			}
			if (this.#savedSnapshot !== null) {
				const snapshot = this.#savedSnapshot;
				this.#savedSnapshot = null;
				if (this.#externalSeq <= snapshot.cutoff) {
					this.#apply(snapshot.presentation);
					this.#appliedVersion++;
				}
			}
			this.#schedule();
		}
		#schedule() {
			this.#clearTimer();
			if (this.#disposed || this.#hasBarrier() || this.#reading || !this.#isDirty() || this.#retryBlocked) {
				return;
			}
			const remaining = Math.max(0, this.#deadline - Date.now());
			this.#timer = window.setTimeout(() => {
				this.#timer = null;
				void this.#startRead();
			}, remaining);
		}
		async #startRead() {
			if (this.#disposed || this.#hasBarrier() || this.#reading || this.#apply === null) {
				return;
			}
			this.#reading = true;
			const seq = this.#externalSeq;
			const interactionEpoch = this.#interactionEpoch;
			const appliedVersion = this.#appliedVersion;
			try {
				const presentation = await this.#read();
				if (!this.#disposed && !this.#hasBarrier() && seq === this.#externalSeq && interactionEpoch === this.#interactionEpoch && appliedVersion === this.#appliedVersion) {
					this.#apply?.(presentation);
					this.#appliedVersion++;
					this.#coveredSeq = seq;
					this.#reconcilePending = false;
					this.#retryCount = 0;
				}
			} catch (error) {
				if (!this.#disposed && seq === this.#externalSeq) {
					const accessDenied = this.#isAccessDenied(error);
					if (!accessDenied && this.#retryCount === 0) {
						this.#retryCount = 1;
						this.#deadline = Date.now() + 3000;
					} else {
						this.#retryBlocked = true;
					}
				}
			} finally {
				this.#reading = false;
				this.#flush();
			}
		}
		#isAccessDenied(error) {
			if (!main_core.Type.isObject(error)) {
				return false;
			}
			const failure = error;
			return failure.status === 403 || failure.code === 'ACCESS_DENIED' || Array.isArray(failure.errors) && failure.errors.some(entry => main_core.Type.isObject(entry) && entry.code === 'ACCESS_DENIED');
		}
	}

	let App$1 = class App {
		static #application = null;
		static #coordinator = null;
		static #unsubscribe = null;
		static start(container, bootstrap, subscribe) {
			if (!main_core.Type.isElementNode(container)) {
				throw new TypeError('App.start expects an existing DOM element');
			}
			const {
				settings: settingsState,
				navigation,
				features
			} = hydrateSettingsHubBootstrap(bootstrap);
			const navigationContext = createNavigationContext(navigation);
			const settingsService = new SettingsService();
			this.stop();
			const coordinator = new RefreshCoordinator(() => settingsService.get());
			this.#coordinator = coordinator;
			const application = ui_vue3.BitrixVue.createApp(CrmSettingsHubRoot, {
				settingsState,
				capabilitiesEnabled: features.capabilitiesEnabled,
				settingsService,
				refreshCoordinator: coordinator,
				onUpdateError: kind => {
					if (kind === 'refresh') {
						ui_notification.Center.notify({
							id: 'crm-settings-hub-presentation-reload',
							content: main_core.Loc.getMessage('CRM_SETTINGS_HUB_PRESENTATION_RELOAD') ?? '',
							autoHideDelay: 0,
							actions: [{
								id: 'reload',
								title: main_core.Loc.getMessage('CRM_SETTINGS_HUB_RELOAD') ?? '',
								testId: 'crm-settings-hub-presentation-reload-action',
								events: {
									click: () => window.location.reload()
								}
							}]
						});
						return;
					}
					ui_notification.Center.notify({
						content: main_core.Loc.getMessage('CRM_SETTINGS_HUB_SAVE_ERROR') ?? '',
						autoHideDelay: 5000
					});
				}
			});
			application.provide(navigationContextKey, navigationContext);
			this.#application = application;
			try {
				application.mount(container);
			} catch (error) {
				this.stop();
				throw error;
			}
			try {
				this.#unsubscribe = subscribe(eventId => coordinator.onSignal(eventId));
			} catch {
				this.#unsubscribe = null;
			}
		}
		static stop() {
			try {
				this.#unsubscribe?.();
				this.#unsubscribe = null;
				this.#coordinator?.dispose();
				this.#coordinator = null;
				this.#application?.unmount();
			} finally {
				this.#application = null;
			}
		}
	};

	function subscribeSettingsHub(onChanged) {
		const pullClient = BX.PULL;
		const unsubscribe = pullClient.subscribe({
			moduleId: 'crm',
			command: 'CRM_SETTINGS_HUB_CHANGED',
			callback: payload => {
				const eventId = payload?.eventId;
				onChanged(main_core.Type.isStringFilled(eventId) ? eventId : null);
			}
		});
		try {
			pullClient.extendWatch('CRM_SETTINGS_HUB');
		} catch (error) {
			unsubscribe();
			throw error;
		}
		return () => {
			unsubscribe();
		};
	}

	class App {
		static start(container, bootstrap) {
			App$1.start(container, bootstrap, subscribeSettingsHub);
		}
		static stop() {
			App$1.stop();
		}
	}

	exports.App = App;
	exports.CrmSettingsHubSidePanelLink = CrmSettingsHubSidePanelLink;

})(this.BX.Crm.SettingsHub.Application = this.BX.Crm.SettingsHub.Application || {}, BX, BX.UI.Notification, BX.Vue3, BX.Vue3.Mixins, BX.UI.System.Input.Vue, BX.UI.IconSet, window, BX.UI, BX.UI.Vue3.Components, BX.Vue3.Components, BX.UI.System.Label, BX.UI.System.Label.Vue, BX.Vue3.Directives, BX.UI.Vue3.Components, BX.UI);
//# sourceMappingURL=application.bundle.js.map
