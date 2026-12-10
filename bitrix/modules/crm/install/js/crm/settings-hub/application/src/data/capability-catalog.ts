import { Loc } from 'main.core';

import { CrmSettingsHubBitrixGptCapability } from '../capability/ai/bitrix-gpt';
import { CrmSettingsHubCommunicationsCapability } from '../capability/clients/communications';
import { CrmSettingsHubCrmMailCapability } from '../capability/clients/crm-mail';
import { CrmSettingsHubDupControlCapability } from '../capability/clients/dup-control';
import { CrmSettingsHubStoplistCapability } from '../capability/clients/stoplist';
import { CrmSettingsHubCatalogCapability } from '../capability/data/catalog';
import { CrmSettingsHubDocumentsCapability } from '../capability/data/documents';
import { CrmSettingsHubPaymentsCapability } from '../capability/data/payments';
import { CrmSettingsHubRequisitesCapability } from '../capability/data/requisites';
import { CrmSettingsHubUserFieldsCapability } from '../capability/data/user-fields';
import { CrmSettingsHubActivitiesCapability } from '../capability/employees/activities';
import { CrmSettingsHubDistributionCapability } from '../capability/employees/distribution';
import { CrmSettingsHubPermissionsCapability } from '../capability/employees/permissions';
import { CrmSettingsHubIntegrationsCapability } from '../capability/grow/integrations';
import { CrmSettingsHubMarketplaceCapability } from '../capability/grow/marketplace';
import { CrmSettingsHubMigrationCapability } from '../capability/grow/migration';
import { CrmSettingsHubRestCapability } from '../capability/grow/rest';
import { CrmSettingsHubAutoActivitiesCapability } from '../capability/sales/auto-activities';
import { CrmSettingsHubAutomationCapability } from '../capability/sales/automation';
import { CrmSettingsHubConversionCapability } from '../capability/sales/conversion';
import { CrmSettingsHubPipelinesCapability } from '../capability/sales/pipelines';
import { CrmSettingsHubRepeatSalesCapability } from '../capability/sales/repeat-sales';
import { type CapabilityCatalog } from '../model/types';
import { settingBindingRegistry } from '../registry/setting-binding-registry';
import { settingRegistry, validateCapabilityLinks } from '../registry/setting-registry';

function getMessage(messageId: string): string
{
	return Loc.getMessage(messageId) ?? messageId;
}

export const capabilityCatalog: CapabilityCatalog = {
	groups: [
		{
			id: 'sales',
			title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_GROUP_SALES_TITLE'),
			capabilities: [
				{
					id: 'repeat-sales',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_REPEAT_SALES_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_REPEAT_SALES_TASK'),
					relatedSettingIds: [
						'enable_auto_gen_rc',
						'conversion_enable_autocreate',
						'enable_auto_using_finished_lead',
						'copilot_repeat_sale',
					],
					icon: 'o-refresh',
					component: CrmSettingsHubRepeatSalesCapability,
				},
				{
					id: 'pipelines',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_PIPELINES_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_PIPELINES_TASK'),
					relatedSettingIds: [
						'enable_close_date_sync',
						'pipelines',
					],
					icon: 'o-handshake',
					component: CrmSettingsHubPipelinesCapability,
				},
				{
					id: 'conversion',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_CONVERSION_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_CONVERSION_TASK'),
					relatedSettingIds: [
						'conversion_enable_autocreate',
						'enable_auto_using_finished_lead',
					],
					icon: 'o-lead',
					component: CrmSettingsHubConversionCapability,
				},
				{
					id: 'auto-activities',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_AUTO_ACTIVITIES_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_AUTO_ACTIVITIES_TASK'),
					relatedSettingIds: [
						'is_counters_use_activity_responsible',
						'activity_remove_entity_badges_interval_days',
						'lead_act_completion_cfg',
						'act_task_keep_unbound',
					],
					icon: 'o-calendar',
					component: CrmSettingsHubAutoActivitiesCapability,
				},
				{
					id: 'automation',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_AUTOMATION_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_AUTOMATION_TASK'),
					relatedSettingIds: [
						'lead_automation',
						'deal_automation',
						'order_automation',
						'bizproc',
						'ai_call_processing_auto',
						'copilot_fill_item_from_call',
						'copilot_call_assessment',
						'copilot_analyze_communication',
						'copilot_summarize',
						'copilot_repeat_sale',
					],
					icon: 'o-robot',
					component: CrmSettingsHubAutomationCapability,
				},
			],
		},
		{
			id: 'clients',
			title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_GROUP_CLIENTS_TITLE'),
			capabilities: [
				{
					id: 'communications',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_COMMUNICATIONS_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_COMMUNICATIONS_TASK'),
					relatedSettingIds: [
						'activity_enable_unconnected_recipients',
						'enable_b24_email_sign',
						'callto_frmt',
						'integrations',
						'sms_marketplace',
						'callto_url_template',
						'callto_click_handler',
						'callto_normalize_number',
						'sms_limits',
						'integrations_sms',
						'crm_sender',
						'ai_call_processing_auto',
						'copilot_fill_item_from_call',
						'copilot_call_assessment',
						'copilot_analyze_communication',
						'copilot_summarize',
						'copilot_message_sender_editor',
						'copilot_fill_crm_text',
					],
					icon: 'o-phone-up',
					component: CrmSettingsHubCommunicationsCapability,
				},
				{
					id: 'stoplist',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_STOPLIST_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_STOPLIST_TASK'),
					relatedSettingIds: [
						'stop_list',
					],
					icon: 'o-black-list',
					component: CrmSettingsHubStoplistCapability,
				},
				{
					id: 'dup-control',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_DUP_CONTROL_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_DUP_CONTROL_TASK'),
					relatedSettingIds: [
						'dup_ctrl_lead',
						'dup_ctrl_contact',
						'dup_ctrl_company',
					],
					icon: 'o-duplicate',
					component: CrmSettingsHubDupControlCapability,
				},
				{
					id: 'crm-mail',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_CRM_MAIL_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_CRM_MAIL_TASK'),
					relatedSettingIds: [
						'act_mark_fwd_emai_outgoing',
						'activity_enable_unconnected_recipients',
						'enable_b24_email_sign',
						'email_service_code_allocation',
						'mail_sendsave',
						'activity_outgoing_email_owner_type',
						'mail_tracker',
						'mail_templates',
					],
					icon: 'o-mail',
					component: CrmSettingsHubCrmMailCapability,
				},
			],
		},
		{
			id: 'employees',
			title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_GROUP_EMPLOYEES_TITLE'),
			capabilities: [
				{
					id: 'permissions',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_PERMISSIONS_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_PERMISSIONS_TASK'),
					relatedSettingIds: [
						'lead_opened_flag',
						'deal_opened_flag',
						'company_opened_flag',
						'permissions',
						'contact_opened_flag',
						'quote_opened_flag',
					],
					icon: 'o-key',
					component: CrmSettingsHubPermissionsCapability,
				},
				{
					id: 'activities',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_ACTIVITIES_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_ACTIVITIES_TASK'),
					relatedSettingIds: [
						'act_cal_show_compl_call',
						'act_cal_show_compl_meeting',
						'is_counters_use_activity_responsible',
						'activity_remove_entity_badges_interval_days',
						'is_create_calendar_event_for_call',
						'act_cal_keep_reassign_call',
						'act_cal_keep_reassign_meeting',
					],
					icon: 'o-calendar',
					component: CrmSettingsHubActivitiesCapability,
				},
				{
					id: 'distribution',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_DISTRIBUTION_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_DISTRIBUTION_TASK'),
					relatedSettingIds: [
						'lead_automation',
						'deal_automation',
						'order_automation',
					],
					icon: 'o-business-process',
					component: CrmSettingsHubDistributionCapability,
				},
			],
		},
		{
			id: 'data',
			title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_GROUP_DATA_TITLE'),
			capabilities: [
				{
					id: 'user-fields',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_USER_FIELDS_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_USER_FIELDS_TASK'),
					relatedSettingIds: [
						'user_fields',
						'rest_enable_req_uf_check',
					],
					icon: 'o-form',
					component: CrmSettingsHubUserFieldsCapability,
				},
				{
					id: 'requisites',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_REQUISITES_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_REQUISITES_TASK'),
					relatedSettingIds: [
						'requisites_templates',
						'my_companies_requisites',
					],
					icon: 'o-company',
					component: CrmSettingsHubRequisitesCapability,
				},
				{
					id: 'documents',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_DOCUMENTS_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_DOCUMENTS_TASK'),
					relatedSettingIds: [
						'doc_numerators',
						'numerator_invoices',
						'numerator_invoices_old',
						'numerator_quotes',
						'requisites_templates',
					],
					icon: 'o-file',
					component: CrmSettingsHubDocumentsCapability,
				},
				{
					id: 'payments',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_PAYMENTS_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_PAYMENTS_TASK'),
					relatedSettingIds: [
						'payment_systems',
						'payment_marketplace',
					],
					icon: 'o-payment',
					component: CrmSettingsHubPaymentsCapability,
				},
				{
					id: 'catalog',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_CATALOG_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_CATALOG_TASK'),
					relatedSettingIds: [
						'currencies',
						'taxes',
						'measures',
						'product_props',
					],
					icon: 'o-box',
					component: CrmSettingsHubCatalogCapability,
				},
			],
		},
		{
			id: 'grow',
			title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_GROUP_GROW_TITLE'),
			capabilities: [
				{
					id: 'migration',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_MIGRATION_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_MIGRATION_TASK'),
					relatedSettingIds: [
						'crm_migration',
					],
					icon: 'o-refresh',
					component: CrmSettingsHubMigrationCapability,
				},
				{
					id: 'integrations',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_INTEGRATIONS_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_INTEGRATIONS_TASK'),
					relatedSettingIds: [
						'integrations_1c',
						'external_sale',
						'integrations_sms',
						'integrations',
						'sms_marketplace',
					],
					icon: 'o-apps',
					component: CrmSettingsHubIntegrationsCapability,
				},
				{
					id: 'marketplace',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_MARKETPLACE_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_MARKETPLACE_TASK'),
					relatedSettingIds: [
						'marketplace',
						'app_configuration',
						'sms_marketplace',
						'payment_marketplace',
					],
					icon: 'o-market',
					component: CrmSettingsHubMarketplaceCapability,
				},
				{
					id: 'rest',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_REST_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_REST_TASK'),
					relatedSettingIds: [
						'rest_enable_req_uf_check',
						'app_configuration',
					],
					icon: 'o-settings',
					component: CrmSettingsHubRestCapability,
				},
			],
		},
		{
			id: 'ai',
			title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_GROUP_AI_TITLE'),
			capabilities: [
				{
					id: 'bitrix-gpt',
					title: getMessage('CRM_SETTINGS_HUB_CAPABILITY_BITRIX_GPT_TITLE'),
					task: getMessage('CRM_SETTINGS_HUB_CAPABILITY_BITRIX_GPT_TASK'),
					relatedSettingIds: [
						'copilot_fill_item_from_call',
						'copilot_call_assessment',
						'copilot_analyze_communication',
						'copilot_summarize',
						'copilot_repeat_sale',
						'copilot_fill_crm_text',
						'copilot_message_sender_editor',
						'ai_call_processing_auto',
					],
					icon: 'o-copilot',
					component: CrmSettingsHubBitrixGptCapability,
				},
			],
		},
	],
};

validateCapabilityLinks(capabilityCatalog, settingRegistry, settingBindingRegistry);
