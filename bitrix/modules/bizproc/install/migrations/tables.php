<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

$migration->table('b_bp_workflow_template')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('MODULE_ID', 32);
	$columns->varchar('ENTITY', 64)->notNull();
	$columns->varchar('DOCUMENT_TYPE', 128)->notNull();
	$columns->varchar('DOCUMENT_STATUS', 50);
	$columns->int('AUTO_EXECUTE')->notNull()->default('0');
	$columns->varchar('NAME', 255);
	$columns->text('DESCRIPTION');
	$columns->mediumBlob('TEMPLATE');
	$columns->blob('PARAMETERS');
	$columns->blob('VARIABLES');
	$columns->mediumBlob('CONSTANTS');
	$columns->datetime('MODIFIED')->notNull();
	$columns->char('IS_MODIFIED', 1)->notNull()->default('N');
	$columns->int('USER_ID');
	$columns->varchar('SYSTEM_CODE', 50);
	$columns->char('ACTIVE', 1)->notNull()->default('Y');
	$columns->varchar('ORIGINATOR_ID', 255);
	$columns->varchar('ORIGIN_ID', 255);
	$columns->char('IS_SYSTEM', 1)->notNull()->default('N');
	$columns->int('SORT')->notNull()->default('10');
	$columns->varchar('TYPE', 15)->notNull()->default('default');
	$columns->text('SETTINGS');
	$columns->int('CREATED_BY');
	$columns->int('UPDATED_BY');
	$columns->int('ACTIVATED_BY');
	$columns->datetime('ACTIVATED_AT');
	$columns->varchar('CREATE_SOURCE', 32)->default('USER');
	$columns->datetime('FIRST_PUBLISHED_AT');
	$table->addIndex('ix_bp_wf_template_mo', ['MODULE_ID', 'ENTITY', 'DOCUMENT_TYPE']);
	// The area of the automation health metrics: the automations of the new editor that belong to nobody
	// but the portal. Without it the pair is covered by no index at all, so the page pays a full scan of
	// the templates to learn that it has nothing to show, and the area cannot be materialized to lead the
	// readings of the metrics.
	$table->addIndex('IX_BP_WORKFLOW_TEMPLATE_TYPE_SYSTEM_CODE', ['TYPE', 'SYSTEM_CODE']);
});

$migration->table('b_bp_workflow_state')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->varchar('ID', 32)->notNull();
	$columns->varchar('MODULE_ID', 32);
	$columns->varchar('ENTITY', 64)->notNull();
	$columns->varchar('DOCUMENT_ID', 128)->notNull();
	$columns->int('DOCUMENT_ID_INT')->notNull();
	$columns->int('WORKFLOW_TEMPLATE_ID')->notNull();
	$columns->varchar('STATE', 128);
	$columns->varchar('STATE_TITLE', 255);
	$columns->text('STATE_PARAMETERS');
	$columns->datetime('MODIFIED')->notNull();
	$columns->datetime('STARTED');
	$columns->int('STARTED_BY');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_bp_ws_document_id', ['DOCUMENT_ID', 'ENTITY', 'MODULE_ID']);
	$table->addIndex('ix_bp_ws_document_id1', ['DOCUMENT_ID_INT', 'ENTITY', 'MODULE_ID', 'STATE']);
	$table->addIndex('ix_bp_ws_started_by', ['STARTED_BY']);
	$table->addIndex('ix_bp_ws_started', ['STARTED']);
	$table->addIndex('ix_bp_ws_workflow_template_id_started', ['WORKFLOW_TEMPLATE_ID', 'STARTED']);
});

$migration->table('b_bp_workflow_permissions')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->varchar('OBJECT_ID', 64)->notNull();
	$columns->varchar('PERMISSION', 64)->notNull();
	$table->addIndex('ix_bp_wf_permissions_wt', ['WORKFLOW_ID']);
});

$migration->table('b_bp_workflow_instance')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->varchar('ID', 32)->notNull();
	$columns->varchar('MODULE_ID', 32);
	$columns->varchar('ENTITY', 64)->notNull();
	$columns->varchar('DOCUMENT_ID', 128)->notNull();
	$columns->int('WORKFLOW_TEMPLATE_ID')->notNull();
	$columns->mediumBlob('WORKFLOW');
	$columns->mediumBlob('WORKFLOW_RO');
	$columns->datetime('STARTED');
	$columns->int('STARTED_BY');
	$columns->smallInt('STARTED_EVENT_TYPE')->notNull()->default('0');
	$columns->int('STATUS');
	$columns->datetime('MODIFIED')->notNull();
	$columns->varchar('OWNER_ID', 32);
	$columns->datetime('OWNED_UNTIL');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_bp_wi_document', ['DOCUMENT_ID', 'ENTITY', 'MODULE_ID', 'STARTED_EVENT_TYPE']);
	$table->addIndex('ix_bp_wi_started_by', ['STARTED_BY']);
	$table->addIndex('ix_bp_wi_tpl_started', ['WORKFLOW_TEMPLATE_ID', 'STARTED']);
	$table->addIndex('ix_bp_wi_modified', ['MODIFIED']);
	$table->addIndex('ix_bp_wi_status_modified', ['STATUS', 'MODIFIED']);
	$table->addIndex('ix_bp_wi_modified_id_owned_until', ['MODIFIED', 'ID', 'OWNED_UNTIL']);
});

$migration->table('b_bp_tracking')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->int('TYPE')->notNull();
	$columns->datetime('MODIFIED')->notNull();
	$columns->varchar('ACTION_NAME', 128)->notNull();
	$columns->varchar('ACTION_TITLE', 255);
	$columns->int('EXECUTION_STATUS')->notNull()->default('0');
	$columns->int('EXECUTION_RESULT')->notNull()->default('0');
	$columns->text('ACTION_NOTE');
	$columns->int('MODIFIED_BY');
	$columns->char('COMPLETED', 1)->notNull()->default('N');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_bp_tracking_wft', ['WORKFLOW_ID', 'TYPE']);
	$table->addIndex('ix_bp_tracking_md', ['MODIFIED']);
	$table->addIndex('ix_bp_tracking_ctm', ['COMPLETED', 'TYPE', 'MODIFIED']);
});

$migration->table('b_bp_task')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->varchar('ACTIVITY', 128)->notNull();
	$columns->varchar('ACTIVITY_NAME', 128)->notNull();
	$columns->datetime('CREATED_DATE');
	$columns->datetime('MODIFIED')->notNull();
	$columns->datetime('OVERDUE_DATE');
	$columns->varchar('NAME', 255)->notNull();
	$columns->text('DESCRIPTION');
	$columns->text('PARAMETERS');
	$columns->int('STATUS')->notNull()->default('0');
	$columns->char('IS_INLINE', 1)->notNull()->default('N');
	$columns->int('DELEGATION_TYPE')->notNull()->default('0');
	$columns->varchar('DOCUMENT_NAME', 255);
	$table->addIndex('ix_bp_tasks_sort', ['OVERDUE_DATE', 'MODIFIED']);
	$table->addIndex('ix_bp_tasks_wf_ac', ['WORKFLOW_ID', 'ACTIVITY']);
	$table->addIndex('ix_bp_tasks_wf_od', ['WORKFLOW_ID', 'OVERDUE_DATE']);
	$table->addIndex('ix_bp_tasks_modified', ['MODIFIED']);
	$table->addIndex('ix_bp_tasks_created', ['CREATED_DATE']);
});

$migration->table('b_bp_task_user')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('USER_ID')->notNull();
	$columns->int('TASK_ID')->notNull();
	$columns->int('STATUS')->notNull()->default('0');
	$columns->datetime('DATE_UPDATE');
	$columns->int('ORIGINAL_USER_ID')->notNull()->default('0');
	$table->addUniqueIndex('ix_bp_task_user', ['USER_ID', 'TASK_ID']);
	$table->addIndex('ix_bp_task_user_2', ['TASK_ID']);
	$table->addIndex('ix_bp_task_user_3', ['USER_ID', 'STATUS']);
});

$migration->table('b_bp_history')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('MODULE_ID', 32);
	$columns->varchar('ENTITY', 64)->notNull();
	$columns->varchar('DOCUMENT_ID', 128)->notNull();
	$columns->varchar('NAME', 255)->notNull();
	$columns->blob('DOCUMENT');
	$columns->datetime('MODIFIED')->notNull();
	$columns->int('USER_ID');
	$table->addIndex('ix_bp_history_doc', ['DOCUMENT_ID', 'ENTITY', 'MODULE_ID']);
});

$migration->table('b_bp_workflow_state_identify')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$table->addUniqueIndex('ix_bp_wsi_wf', ['WORKFLOW_ID']);
});

$migration->table('b_bp_rest_activity')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('APP_ID', 128)->notNull();
	$columns->text('APP_NAME');
	$columns->varchar('CODE', 128)->notNull();
	$columns->varchar('INTERNAL_CODE', 32)->notNull();
	$columns->varchar('HANDLER', 1000)->notNull();
	$columns->int('AUTH_USER_ID')->notNull()->default('0');
	$columns->char('USE_SUBSCRIPTION', 1)->notNull()->default('');
	$columns->char('USE_PLACEMENT', 1)->notNull()->default('N');
	$columns->text('NAME');
	$columns->text('DESCRIPTION');
	$columns->text('PROPERTIES');
	$columns->text('RETURN_PROPERTIES');
	$columns->text('DOCUMENT_TYPE');
	$columns->text('FILTER');
	$columns->char('IS_ROBOT', 1)->notNull()->default('N');
	$table->addUniqueIndex('ix_bp_ra_ic', ['INTERNAL_CODE']);
});

$migration->table('b_bp_scheduler_event')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->varchar('HANDLER', 128)->notNull();
	$columns->varchar('EVENT_MODULE', 32)->notNull();
	$columns->varchar('EVENT_TYPE', 100)->notNull();
	$columns->varchar('ENTITY_ID', 100);
	$columns->mediumText('EVENT_PARAMETERS');
	$table->addIndex('ix_b_bp_se_2', ['EVENT_MODULE', 'EVENT_TYPE', 'ENTITY_ID']);
	$table->addIndex('ix_b_bp_se_3', ['WORKFLOW_ID']);
});

$migration->table('b_bp_rest_provider')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('APP_ID', 128)->notNull();
	$columns->text('APP_NAME');
	$columns->varchar('CODE', 128)->notNull();
	$columns->varchar('TYPE', 30)->notNull();
	$columns->varchar('HANDLER', 1000)->notNull();
	$columns->text('NAME');
	$columns->text('DESCRIPTION');
});

$migration->table('b_bp_automation_trigger')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->varchar('NAME', 255)->notNull();
	$columns->varchar('CODE', 30)->notNull();
	$columns->varchar('MODULE_ID', 32)->notNull();
	$columns->varchar('ENTITY', 64)->notNull();
	$columns->varchar('DOCUMENT_TYPE', 128)->notNull();
	$columns->varchar('DOCUMENT_STATUS', 50)->notNull();
	$columns->text('APPLY_RULES');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_bp_atm_trigger_1', ['DOCUMENT_TYPE', 'DOCUMENT_STATUS']);
});

$migration->table('b_bp_global_const')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->varchar('ID', 50)->notNull();
	$columns->text('NAME')->notNull();
	$columns->text('DESCRIPTION');
	$columns->varchar('PROPERTY_TYPE', 30)->notNull();
	$columns->char('IS_REQUIRED', 1)->notNull()->default('N');
	$columns->char('IS_MULTIPLE', 1)->notNull()->default('N');
	$columns->text('PROPERTY_OPTIONS');
	$columns->text('PROPERTY_SETTINGS');
	$columns->text('PROPERTY_VALUE');
	$columns->datetime('CREATED_DATE');
	$columns->int('CREATED_BY');
	$columns->varchar('VISIBILITY', 30)->default('GLOBAL');
	$columns->datetime('MODIFIED_DATE');
	$columns->int('MODIFIED_BY');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_bp_gc_visibility', ['VISIBILITY']);
});

$migration->table('b_bp_script')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('MODULE_ID', 32);
	$columns->varchar('ENTITY', 64)->notNull();
	$columns->varchar('DOCUMENT_TYPE', 128)->notNull();
	$columns->varchar('NAME', 255);
	$columns->text('DESCRIPTION');
	$columns->int('WORKFLOW_TEMPLATE_ID')->notNull();
	$columns->datetime('CREATED_DATE')->notNull();
	$columns->int('CREATED_BY')->notNull();
	$columns->datetime('MODIFIED_DATE')->notNull();
	$columns->int('MODIFIED_BY')->notNull();
	$columns->varchar('ORIGINATOR_ID', 255);
	$columns->varchar('ORIGIN_ID', 255);
	$columns->int('SORT')->notNull()->default('10');
	$columns->char('ACTIVE', 1)->notNull()->default('Y');
	$table->addIndex('ix_bp_script_mo', ['MODULE_ID', 'ENTITY', 'DOCUMENT_TYPE']);
});

$migration->table('b_bp_script_queue')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('SCRIPT_ID')->notNull();
	$columns->datetime('STARTED_DATE');
	$columns->int('STARTED_BY');
	$columns->tinyInt('STATUS')->unsigned()->notNull()->default('0');
	$columns->datetime('MODIFIED_DATE')->notNull();
	$columns->int('MODIFIED_BY')->notNull();
	$columns->mediumText('WORKFLOW_PARAMETERS');
	$table->addIndex('ix_bp_sq_script_id', ['SCRIPT_ID']);
	$table->addIndex('ix_bp_sq_script_id_status', ['SCRIPT_ID', 'STATUS']);
	$table->addIndex('ix_bp_sq_started_by', ['STARTED_BY']);
});

$migration->table('b_bp_script_queue_document')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('QUEUE_ID')->notNull();
	$columns->varchar('DOCUMENT_ID', 128)->notNull();
	$columns->varchar('WORKFLOW_ID', 32)->notNull()->default('');
	$columns->tinyInt('STATUS')->unsigned()->notNull()->default('0');
	$columns->varchar('STATUS_MESSAGE', 255);
	$table->addIndex('ix_bp_sqd_queue_id', ['QUEUE_ID']);
	$table->addIndex('ix_bp_sqd_wf', ['WORKFLOW_ID']);
	$table->addIndex('ix_bp_sqd_queue_wf', ['QUEUE_ID', 'WORKFLOW_ID']);
});

$migration->table('b_bp_storage_activity')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('WORKFLOW_TEMPLATE_ID')->unsigned()->notNull();
	$columns->varchar('ACTIVITY_NAME', 128)->notNull();
	$columns->varchar('KEY_ID', 128)->notNull();
	$columns->text('KEY_VALUE');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_bp_st_act_1', ['WORKFLOW_TEMPLATE_ID', 'ACTIVITY_NAME']);
});

$migration->table('b_bp_global_var')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->varchar('ID', 50)->notNull();
	$columns->text('NAME')->notNull();
	$columns->text('DESCRIPTION');
	$columns->varchar('PROPERTY_TYPE', 30)->notNull();
	$columns->char('IS_REQUIRED', 1)->notNull()->default('N');
	$columns->char('IS_MULTIPLE', 1)->notNull()->default('N');
	$columns->text('PROPERTY_OPTIONS');
	$columns->text('PROPERTY_SETTINGS');
	$columns->text('PROPERTY_VALUE');
	$columns->datetime('CREATED_DATE');
	$columns->int('CREATED_BY');
	$columns->varchar('VISIBILITY', 30)->default('GLOBAL');
	$columns->datetime('MODIFIED_DATE');
	$columns->int('MODIFIED_BY');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_bp_gv_visibility', ['VISIBILITY']);
});

$migration->table('b_bp_debugger_session')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->varchar('ID', 32)->notNull();
	$columns->varchar('MODULE_ID', 32);
	$columns->varchar('ENTITY', 64)->notNull();
	$columns->varchar('DOCUMENT_TYPE', 128)->notNull();
	$columns->int('DOCUMENT_CATEGORY_ID');
	$columns->tinyInt('MODE')->unsigned()->notNull();
	$columns->varchar('TITLE', 256);
	$columns->int('STARTED_BY')->notNull();
	$columns->datetime('STARTED_DATE')->notNull();
	$columns->datetime('FINISHED_DATE');
	$columns->char('ACTIVE', 1)->notNull();
	$columns->char('FIXED', 1)->notNull();
	$columns->tinyInt('DEBUGGER_STATE')->notNull()->default('-1');
	$table->addPrimaryKey('ID');
});

$migration->table('b_bp_debugger_session_document')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->varchar('SESSION_ID', 32)->notNull();
	$columns->varchar('DOCUMENT_ID', 128)->notNull();
	$columns->datetime('DATE_EXPIRE');
	$table->addPrimaryKey('ID');
});

$migration->table('b_bp_debugger_session_workflow_context')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('SESSION_ID', 32)->notNull();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->int('TEMPLATE_SHARDS_ID');
});

$migration->table('b_bp_debugger_session_template_shards')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->mediumBlob('SHARDS');
	$columns->tinyInt('TEMPLATE_TYPE')->unsigned();
	$columns->datetime('MODIFIED')->notNull();
});

$migration->table('b_bp_workflow_duration_stat')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->int('TEMPLATE_ID')->unsigned()->notNull();
	$columns->int('DURATION')->unsigned()->notNull();
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_bp_wf_dur_stat_template', ['TEMPLATE_ID']);
});

$migration->table('b_bp_workflow_user')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('USER_ID')->notNull()->default('0');
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->int('IS_AUTHOR')->notNull()->default('1');
	$columns->int('WORKFLOW_STATUS')->notNull()->default('0');
	$columns->int('TASK_STATUS')->notNull()->default('0');
	$columns->datetime('MODIFIED')->notNull();
	$table->addPrimaryKeys(['USER_ID', 'WORKFLOW_ID']);
	$table->addIndex('ix_bp_wu_status', ['USER_ID', 'WORKFLOW_STATUS', 'TASK_STATUS', 'MODIFIED']);
	$table->addIndex('ix_bp_wu_my', ['USER_ID', 'IS_AUTHOR', 'TASK_STATUS', 'MODIFIED']);
	$table->addIndex('ix_bp_wu_my_task', ['USER_ID', 'TASK_STATUS', 'MODIFIED']);
	$table->addIndex('ix_bp_wu_wf', ['WORKFLOW_ID']);
});

$migration->table('b_bp_workflow_observer')->create(
	function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
		$columns = $table->addColumn();
		$columns->varchar('WORKFLOW_ID', 32)->notNull();
		$columns->int('USER_ID')->notNull();
		$columns->int('ADDED_BY')->notNull()->default('0');
		$columns->datetime('ADDED_AT')->notNull();
		$table->addPrimaryKeys(['USER_ID', 'WORKFLOW_ID']);
		$table->addIndex('IX_BP_WORKFLOW_OBSERVER_WORKFLOW', ['WORKFLOW_ID']);
	}
);

$migration->table('b_bp_workflow_meta')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->unsigned()->notNull()->autoincrement();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->int('START_DURATION')->unsigned();
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_bp_wf_meta_wf_id', ['WORKFLOW_ID']);
});

$migration->table('b_bp_workflow_filter')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->varchar('MODULE_ID', 32)->notNull();
	$columns->varchar('ENTITY', 64)->notNull();
	$columns->varchar('DOCUMENT_ID', 128)->notNull();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->datetime('STARTED')->notNull();
	$table->addPrimaryKey('WORKFLOW_ID');
	$table->addIndex('ix_bp_wf_flt_1', ['DOCUMENT_ID', 'ENTITY', 'MODULE_ID']);
	$table->addIndex('ix_bp_wf_flt_2', ['MODULE_ID']);
	$table->addIndex('ix_bp_wf_flt_3', ['TEMPLATE_ID']);
	$table->addIndex('ix_bp_wf_flt_4', ['STARTED']);
});

$migration->table('b_bp_task_search_content')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->text('SEARCH_CONTENT')->notNull();
	$table->addPrimaryKey('TASK_ID');
	$table->addIndex('ix_bp_task_search_1', ['WORKFLOW_ID']);
	$table->addFulltextIndex('ix_bp_task_search_2', ['SEARCH_CONTENT']);
});

$migration->table('b_bp_workflow_user_comment')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('USER_ID')->notNull()->default('0');
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->int('UNREAD_CNT')->notNull()->default('0');
	$columns->tinyInt('LAST_TYPE')->notNull()->default('0');
	$columns->datetime('MODIFIED')->notNull();
	$table->addPrimaryKeys(['USER_ID', 'WORKFLOW_ID']);
	$table->addIndex('ix_bp_wuc_wf', ['WORKFLOW_ID']);
	$table->addIndex('ix_bp_wuc_lt', ['LAST_TYPE']);
	$table->addIndex('ix_bp_wuc_ltm', ['LAST_TYPE', 'MODIFIED']);
});

$migration->table('b_bp_workflow_chat')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->int('CHAT_ID')->notNull();
	$table->addPrimaryKey('WORKFLOW_ID');
	$table->addIndex('IX_BP_WORKFLOW_CHAT_CHAT_ID', ['CHAT_ID']);
});

$migration->table('b_bp_workflow_result')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->varchar('ACTIVITY', 128)->notNull();
	$columns->text('RESULT');
	$columns->datetime('CREATED_DATE')->notNull();
	$columns->int('PRIORITY')->notNull()->default('0');
	$table->addIndex('ix_bp_r_wf', ['WORKFLOW_ID']);
});

$migration->table('b_bp_workflow_template_settings')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->varchar('NAME', 255)->notNull();
	$columns->text('VALUE');
	$table->addIndex('IX_BP_WORKFLOW_TEMPLATE_SETTINGS_TPL_NAME', ['TEMPLATE_ID', 'NAME']);
	// Covers lookups by setting value, e.g. finding the launched copies of a system AI-agent
	// template by ORIGIN_SYSTEM_CODE. VALUE is TEXT on MySQL, so the prefix length is mandatory.
	$table->addIndex('ix_bp_wf_template_settings_name_value', ['NAME', 'VALUE(50)']);
});

$migration->table('b_bp_workflow_template_user_option')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->int('OPTION_CODE')->notNull();
	$table->addUniqueIndex('ux_bp_template_user_option', ['TEMPLATE_ID', 'USER_ID', 'OPTION_CODE']);
	$table->addIndex('ix_bp_user_option', ['USER_ID', 'OPTION_CODE']);
});

$migration->table('b_bp_document_type_user_option')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('MODULE_ID', 32);
	$columns->varchar('ENTITY', 64)->notNull();
	$columns->varchar('DOCUMENT_TYPE', 128)->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->int('OPTION_CODE')->notNull();
	$table->addUniqueIndex('ux_bp_document_type_user_option', ['MODULE_ID', 'ENTITY', 'DOCUMENT_TYPE', 'USER_ID', 'OPTION_CODE']);
	$table->addIndex('ix_bp_document_type_user_option', ['MODULE_ID', 'ENTITY', 'USER_ID', 'OPTION_CODE']);
});

$migration->table('b_bp_workflow_template_draft')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('MODULE_ID', 32)->notNull();
	$columns->varchar('ENTITY', 64)->notNull();
	$columns->varchar('DOCUMENT_TYPE', 128)->notNull();
	$columns->int('TEMPLATE_ID');
	$columns->mediumBlob('TEMPLATE_DATA')->notNull();
	$columns->int('STATUS')->notNull()->default('0');
	$columns->int('USER_ID')->notNull();
	$columns->datetime('CREATED')->notNull();
	$columns->int('REVISION')->notNull()->default(0);
	$table->addIndex('ix_bp_wf_draft_template', ['TEMPLATE_ID']);
	$table->addIndex('ix_bp_wf_draft_user', ['USER_ID']);
});

$migration->table('b_bp_workflow_template_lock')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->datetime('ACQUIRED_AT')->notNull();
	$columns->datetime('EXPIRES_AT')->notNull();
	$table->addUniqueIndex('ux_bp_workflow_template_lock_template', ['TEMPLATE_ID']);
});

$migration->table('b_bp_workflow_template_change')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->tinyInt('EVENT_TYPE')->notNull();
	$columns->int('USER_ID');
	$columns->datetime('CREATED')->notNull();
	$columns->int('VERSION_NUMBER');
	$columns->tinyInt('PUBLICATION_TYPE');
	$columns->mediumBlob('SNAPSHOT');
	$columns->datetime('TEMPLATE_MODIFIED');
	$columns->tinyInt('AUTHOR_TYPE')->notNull()->default('1');
	$columns->varchar('AI_TOOL', 50);
	$columns->int('INITIATOR_USER_ID');
	$columns->varchar('REQUEST_SOURCE', 20);
	$columns->mediumBlob('CHANGES');
	$columns->mediumBlob('CHANGES_SUMMARY');
	// The cleanup passes by the events keeping a version body, and a blob tells nothing to an index:
	// the scalar mirror of SNAPSHOT is what the pass of the cleanup is read through.
	$columns->char('HAS_SNAPSHOT', 1)->notNull()->default('N');
	$table->addUniqueIndex('ux_bp_wf_tpl_change_version', ['TEMPLATE_ID', 'VERSION_NUMBER']);
	$table->addIndex('ix_bp_wf_tpl_change_event_pub', ['TEMPLATE_ID', 'EVENT_TYPE', 'PUBLICATION_TYPE']);
	$table->addIndex('ix_bp_wf_tpl_change_created', ['TEMPLATE_ID', 'CREATED']);
	$table->addIndex('ix_bp_wf_tpl_change_expired', ['HAS_SNAPSHOT', 'CREATED']);
});

$migration->table('b_bp_workflow_template_pilot')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->varchar('MODULE_ID', 32)->notNull();
	$columns->varchar('ENTITY', 64)->notNull();
	$columns->varchar('DOCUMENT_TYPE', 128)->notNull();
	$columns->mediumBlob('TEMPLATE_DATA')->notNull();
	$columns->varchar('REVISION', 64)->notNull();
	$columns->int('CREATED_BY')->notNull();
	$columns->datetime('CREATED')->notNull();
	// The only mechanism of the "at most one pilot version per template" invariant
	$table->addUniqueIndex('ux_bp_wf_template_pilot_template', ['TEMPLATE_ID']);
});

$migration->table('b_bp_workflow_template_pilot_access')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('PILOT_ID')->notNull();
	$columns->varchar('ACCESS_CODE', 100)->notNull();
	// The mirrored pair: reading the audience of a version, and checking a member by their codes
	$table->addUniqueIndex('ux_bp_wf_pilot_access_code', ['PILOT_ID', 'ACCESS_CODE']);
	$table->addIndex('ix_bp_wf_pilot_access_code_pilot', ['ACCESS_CODE', 'PILOT_ID']);
});

$migration->table('b_bp_workflow_template_note')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->int('AUTHOR_ID')->notNull();
	// N - a node, C - a link between nodes, F - a free point of the canvas
	$columns->char('ANCHOR_TYPE', 1)->notNull();
	$columns->varchar('ANCHOR_NODE_ID', 128);
	$columns->varchar('ANCHOR_SOURCE_BLOCK_ID', 128);
	$columns->varchar('ANCHOR_SOURCE_PORT_ID', 128);
	$columns->varchar('ANCHOR_TARGET_BLOCK_ID', 128);
	$columns->varchar('ANCHOR_TARGET_PORT_ID', 128);
	// The offset carries the note along with a moved node, the absolute point leaves it where it was
	// once the node is gone: neither of the two answers both.
	$columns->int('OFFSET_X')->notNull()->default('0');
	$columns->int('OFFSET_Y')->notNull()->default('0');
	$columns->int('POSITION_X')->notNull();
	$columns->int('POSITION_Y')->notNull();
	$columns->datetime('CREATED')->notNull();
	$table->addIndex('IX_BP_WORKFLOW_TEMPLATE_NOTE_TEMPLATE', ['TEMPLATE_ID']);
});

$migration->table('b_bp_workflow_template_note_message')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('NOTE_ID')->notNull();
	$columns->int('AUTHOR_ID')->notNull();
	$columns->text('MESSAGE')->notNull();
	// An edit is matched against the revision it was started from, so a message changed meanwhile is
	// refused instead of being silently overwritten.
	$columns->int('REVISION')->notNull()->default('1');
	$columns->datetime('CREATED')->notNull();
	$columns->datetime('MODIFIED');
	// The discussion is read in the order it was written, hence ID beside the note
	$table->addIndex('IX_BP_WORKFLOW_TEMPLATE_NOTE_MESSAGE_NOTE', ['NOTE_ID', 'ID']);
});

$migration->table('b_bp_task_archive')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->mediumBlob('TASKS_DATA')->notNull();
	$table->addIndex('ix_bp_task_archive_wf_id', ['WORKFLOW_ID']);
});

$migration->table('b_bp_task_archive_tasks')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('ARCHIVE_ID')->notNull();
	$columns->int('TASK_ID')->notNull();
	$columns->datetime('COMPLETED_AT')->notNull();
	$table->addIndex('ix_bp_task_archive_tasks_task_archive', ['TASK_ID', 'ARCHIVE_ID']);
	$table->addIndex('ix_bp_task_archive_tasks_archive_completed_at', ['ARCHIVE_ID', 'COMPLETED_AT']);
	$table->addIndex('ix_bp_task_archive_tasks_competed_at_archive', ['COMPLETED_AT', 'ARCHIVE_ID']);
});

$migration->table('b_bp_robot_version_index')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('ROBOT_CODE', 255)->notNull();
	$columns->int('VERSION')->notNull();
	$columns->date('DATE_CHANGED')->notNull();
	$table->addUniqueIndex('ux_bp_robot_version_index_robot_code', ['ROBOT_CODE']);
	$table->addIndex('ix_bp_robot_version_index_date_changed', ['DATE_CHANGED']);
});

$migration->table('b_bp_workflow_template_trigger')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->varchar('TRIGGER_NAME', 128)->notNull();
	$columns->varchar('TRIGGER_TYPE', 128)->notNull();
	$columns->text('APPLY_RULES');
	$columns->varchar('MODULE_ID', 32)->notNull();
	$columns->varchar('ENTITY', 64)->notNull();
	$columns->varchar('DOCUMENT_TYPE', 128)->notNull();
	// the user who wrote the graph of the template, 0 - unknown
	$columns->int('AUTHOR_ID')->notNull()->default('0');
	$table->addPrimaryKeys(['TEMPLATE_ID', 'TRIGGER_NAME']);
	$table->addIndex('ix_bp_wtt_tt', ['TRIGGER_TYPE']);
	$table->addIndex('ix_bp_wtt_med', ['MODULE_ID', 'ENTITY', 'DOCUMENT_TYPE']);
});

$migration->table('b_bp_workflow_template_trigger_key')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->varchar('TRIGGER_NAME', 128)->notNull();
	$columns->varchar('TRIGGER_TYPE', 128)->notNull();
	$columns->varchar('SELECTION_KEY', 128)->notNull();
	$table->addPrimaryKeys(['TEMPLATE_ID', 'TRIGGER_NAME']);
	$table->addIndex('IX_BP_WORKFLOW_TEMPLATE_TRIGGER_KEY_SELECTION', ['TRIGGER_TYPE', 'SELECTION_KEY(100)']);
});

$migration->table('b_bp_workflow_trigger_schedule')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->varchar('TRIGGER_NAME', 128)->notNull();
	$columns->varchar('SCHEDULE_TYPE', 16)->notNull();
	$columns->mediumText('SCHEDULE_DATA')->notNull();
	$columns->datetime('NEXT_RUN_AT');
	$columns->datetime('LAST_RUN_AT');
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$columns->datetime('UPDATED_AT')->notNull()->defaultCurrentTimestamp();
	$table->addUniqueIndex('ux_bp_wts_template_trigger', ['TEMPLATE_ID', 'TRIGGER_NAME']);
	$table->addIndex('ix_bp_wts_next', ['NEXT_RUN_AT']);
});

$migration->table('b_bp_workflow_template_section')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->varchar('SECTION_ID', 255)->notNull();
	$columns->varchar('PATH', 255);
	$columns->datetime('DATE_MODIFY')->notNull()->defaultCurrentTimestamp();
	$table->addUniqueIndex('ix_bp_wts_template_section_path', ['TEMPLATE_ID', 'SECTION_ID', 'PATH']);
});

$migration->table('b_bp_storage_type')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('TITLE', 255)->notNull();
	$columns->varchar('CODE', 64);
	$columns->text('DESCRIPTION');
	$columns->int('CREATED_BY')->notNull();
	$columns->int('UPDATED_BY')->notNull();
	$columns->datetime('CREATED_TIME')->notNull()->defaultCurrentTimestamp();
	$columns->datetime('UPDATED_TIME')->notNull()->defaultCurrentTimestamp()->currentTimestampOnUpdate();
	$table->addUniqueIndex('ix_bp_storage_type_code', ['CODE']);
});

$migration->table('b_bp_storage_field')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('STORAGE_ID')->notNull();
	$columns->varchar('CODE', 100)->notNull();
	$columns->int('SORT')->notNull()->default('500');
	$columns->varchar('NAME', 255)->notNull();
	$columns->text('DESCRIPTION');
	$columns->varchar('TYPE', 50)->notNull();
	$columns->char('MULTIPLE', 1)->notNull()->default('N');
	$columns->char('MANDATORY', 1)->notNull()->default('N');
	$columns->text('SETTINGS');
	$table->addUniqueIndex('ux_storage_code', ['STORAGE_ID', 'CODE']);
});

$migration->table('b_bp_storage_record_data')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->int('STORAGE_ID')->notNull();
	$columns->mediumText('VALUE')->notNull();
	$columns->varchar('CODE', 255);
	$columns->varchar('DOCUMENT_ID', 128)->notNull();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->datetime('CREATED_TIME')->notNull()->defaultCurrentTimestamp();
	$columns->datetime('UPDATED_TIME')->notNull()->defaultCurrentTimestamp()->currentTimestampOnUpdate();
	$columns->int('CREATED_BY')->notNull();
	$columns->int('UPDATED_BY')->notNull();
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_storage_record_data_time_storage', ['CREATED_TIME', 'STORAGE_ID']);
	$table->addIndex('ix_storage_record_data_document_storage', ['DOCUMENT_ID', 'STORAGE_ID']);
	$table->addIndex('ix_storage_record_data_storage', ['STORAGE_ID']);
	$table->addIndex('ix_storage_record_data_storage_time', ['STORAGE_ID', 'CREATED_TIME']);
	// Keyset batches of the rows owned by a template, used while removing a managed AI-agent copy.
	$table->addIndex('ix_bp_storage_record_data_template', ['TEMPLATE_ID', 'ID']);
});

$migration->table('b_bp_workflow_template_file')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->int('FILE_ID')->notNull();
	$table->addUniqueIndex('ux_bp_wf_template_file_template_id', ['TEMPLATE_ID', 'FILE_ID']);
});

$migration->table('b_bp_messenger_workflow_start_message')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('QUEUE_ID', 255)->notNull();
	$columns->varchar('ITEM_ID', 255);
	$columns->varchar('CLASS', 255)->notNull();
	$columns->text('PAYLOAD')->notNull();
	$columns->datetime('CREATED_AT')->notNull();
	$columns->datetime('UPDATED_AT')->notNull();
	$columns->int('TTL')->notNull();
	$columns->datetime('AVAILABLE_AT')->notNull();
	$columns->varchar('STATUS', 255)->notNull();
	$table->addIndex('IX_QUEUE_ID_STATUS_AVAILABLE_AT', ['QUEUE_ID', 'STATUS', 'AVAILABLE_AT']);
	$table->addIndex('IX_STATUS_AVAILABLE_AT', ['STATUS', 'UPDATED_AT']);
});

$migration->table('b_bp_messenger_workflow_resume_message')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->varchar('QUEUE_ID', 255)->notNull();
	$columns->varchar('ITEM_ID', 255);
	$columns->varchar('CLASS', 255)->notNull();
	$columns->text('PAYLOAD')->notNull();
	$columns->datetime('CREATED_AT')->notNull();
	$columns->datetime('UPDATED_AT')->notNull();
	$columns->int('TTL')->notNull();
	$columns->datetime('AVAILABLE_AT')->notNull();
	$columns->varchar('STATUS', 255)->notNull();
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_QUEUE_ID_AVAILABLE_AT', ['QUEUE_ID', 'AVAILABLE_AT']);
	$table->addIndex('IX_QUEUE_ID_ITEM_ID', ['QUEUE_ID', 'ITEM_ID']);
	$table->addIndex('IX_BP_MESSENGER_WORKFLOW_RESUME_MESSAGE_STATUS_UPDATED', ['STATUS', 'UPDATED_AT']);
});

$migration->table('b_bp_workflow_template_user_data')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->varchar('ENTITY_ID', 50)->notNull();
	$columns->varchar('TYPE', 50)->notNull();
	$columns->varchar('NAME', 100)->notNull();
	$columns->varchar('VALUE', 255)->notNull();
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_bp_wf_tpl_ud_type_entity_name', ['TYPE', 'ENTITY_ID', 'NAME']);
	$table->addIndex('ix_bp_wf_tpl_ud_tpl_type', ['TEMPLATE_ID', 'TYPE']);
});

$migration->table('b_bp_debug')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->int('USER_ID')->notNull();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->varchar('MODULE_ID', 32);
	$columns->varchar('ENTITY', 64);
	$columns->varchar('DOCUMENT_ID', 128);
	$columns->char('ENABLED', 1)->notNull()->default('Y');
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$columns->datetime('UPDATED_AT')->notNull()->defaultCurrentTimestamp()->currentTimestampOnUpdate();
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_BP_DEBUG_USER_ID', ['USER_ID']);
	$table->addIndex('IX_BP_DEBUG_USER_TEMPLATE_ID', ['USER_ID', 'TEMPLATE_ID']);
});

$migration->table('b_bp_debug_session')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->bigInt('DEBUG_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('MODULE_ID', 32);
	$columns->varchar('ENTITY', 64);
	$columns->varchar('DOCUMENT_ID', 128);
	$columns->varchar('WORKFLOW_ID', 32);
	$columns->int('TEMPLATE_ID');
	$columns->decimal('START_TIME', 16, 6)->notNull();
	$columns->decimal('END_TIME', 16, 6);
	$columns->text('METADATA');
	$columns->text('LOGS');
	$columns->text('METRICS');
	$columns->datetime('CREATED_AT')->notNull();
	$columns->datetime('UPDATED_AT')->notNull();
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_BP_DEBUG_SESSION_USER_TEMPLATE_END', ['USER_ID', 'TEMPLATE_ID', 'END_TIME', 'START_TIME']);
	$table->addIndex('IX_BP_DEBUG_SESSION_END_START', ['END_TIME', 'START_TIME']);
});

$migration->table('b_bp_debug_trace')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->bigInt('DEBUG_SESSION_ID')->notNull();
	$columns->varchar('KEY', 255)->notNull();
	$columns->varchar('TYPE', 50)->notNull();
	$columns->varchar('MESSAGE', 255);
	$columns->text('DATA');
	$columns->text('CONTEXT');
	$columns->decimal('TIMESTAMP', 16, 6)->notNull();
	$columns->datetime('CREATED_AT')->notNull();
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_BP_DEBUG_SESSION_ID', ['DEBUG_SESSION_ID']);
});

$migration->table('b_bp_storage_record_field')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->bigInt('RECORD_ID')->notNull();
	$columns->int('FIELD_ID')->notNull();
	$columns->text('VALUE')->notNull();
	$columns->decimal('VALUE_NUM', 18, 4);
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_storage_record_field_record_field', ['RECORD_ID', 'FIELD_ID']);
	$table->addIndex('ix_storage_record_field_value_record', ['FIELD_ID', 'VALUE(100)', 'RECORD_ID']);
	$table->addIndex('ix_storage_record_field_num_record', ['FIELD_ID', 'VALUE_NUM', 'RECORD_ID']);
});

$migration->table('b_bp_storage_data_view')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('STORAGE_TYPE_ID')->notNull();
	$columns->text('DEFINITION');
	$columns->char('STATUS', 1)->notNull()->default('N');
	$columns->text('ERROR_TEXT');
	$columns->mediumText('DELETION_MARKS');
	$columns->datetime('MATERIALIZED_AT');
	$columns->int('MATERIALIZED_BY');
	$columns->int('OWNER_TEMPLATE_ID');
	$columns->varchar('OWNER_ACTIVITY_NAME', 255);
	$columns->int('CREATED_BY')->notNull();
	$columns->int('UPDATED_BY')->notNull();
	$columns->datetime('CREATED_TIME')->notNull()->defaultCurrentTimestamp();

	$columns->datetime('UPDATED_TIME')->notNull()->defaultCurrentTimestamp();
	$table->addUniqueIndex('ix_bp_storage_data_view_st', ['STORAGE_TYPE_ID']);
	$table->addIndex('ix_bp_storage_data_view_owner', ['OWNER_TEMPLATE_ID', 'OWNER_ACTIVITY_NAME']);
});

$migration->table('b_bp_workflow_last_values')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->datetime('VERSION_KEY')->notNull();
	$columns->varchar('BLOCK_ID', 255)->notNull()->default('');
	$columns->char('VERSION_HASH', 64);
	$columns->varchar('CAPTURE_KIND', 16)->notNull()->default('terminal');
	$columns->varchar('CAPTURE_STATE', 16)->notNull()->default('ready');
	$columns->datetime('TRIGGERED_AT');
	$columns->varchar('WORKFLOW_ID', 32);
	$columns->varchar('MODULE_ID', 32);
	$columns->varchar('ENTITY', 64);
	$columns->varchar('DOCUMENT_ID', 128);
	$columns->int('STATUS')->notNull()->default('0');
	$columns->datetime('COMPLETED_AT');
	$columns->datetime('UPDATED_AT')->notNull();
	$columns->text('VALUES_DATA')->notNull();
	$columns->text('TRIGGER_VALUES_DATA');
	$columns->text('DOCUMENT_DATA');
	$columns->text('SCHEMA_DATA');
	$columns->text('OMITTED_DATA');
	$table->addIndex('IX_BP_WORKFLOW_LAST_VALUES_NODE', ['TEMPLATE_ID', 'VERSION_HASH', 'BLOCK_ID', 'ID']);
	$table->addIndex('IX_BP_WORKFLOW_LAST_VALUES_TEMPLATE', ['TEMPLATE_ID', 'ID']);
	$table->addIndex('IX_BP_WORKFLOW_LAST_VALUES_TIME', ['TRIGGERED_AT', 'ID']);
	$table->addIndex('IX_BP_WORKFLOW_LAST_VALUES_STATE', ['CAPTURE_STATE', 'TRIGGERED_AT', 'ID']);
	$table->addIndex('IX_BP_WF_LAST_VALUES_COMPLETED', ['COMPLETED_AT']);
});

$migration->table('b_bp_test_run_saved')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->text('DATA')->notNull();
	$columns->datetime('UPDATED_AT')->notNull();
	$columns->text('NODE_SETTINGS');
	$table->addPrimaryKeys(['TEMPLATE_ID', 'USER_ID']);
	$table->addIndex('IX_BP_TEST_RUN_SAVED_UPDATED_KEY', ['UPDATED_AT', 'TEMPLATE_ID', 'USER_ID']);
	$table->addIndex('IX_BP_TEST_RUN_SAVED_USER', ['USER_ID']);
});

$migration->table('b_bp_access_role')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('NAME', 250)->notNull();
});

$migration->table('b_bp_access_role_relation')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('ROLE_ID')->unsigned()->notNull();
	$columns->varchar('RELATION', 100)->notNull()->default('');
	$table->addIndex('ix_bp_access_rel_role', ['ROLE_ID']);
	$table->addIndex('ix_bp_access_rel_code', ['RELATION']);
});

$migration->table('b_bp_access_permission')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('ROLE_ID')->unsigned()->notNull();
	$columns->varchar('PERMISSION_ID', 32)->notNull()->default('0');
	$columns->int('VALUE')->notNull()->default(0);
	$table->addIndex('ix_bp_access_perm_role', ['ROLE_ID']);
	$table->addIndex('ix_bp_access_perm_pid', ['PERMISSION_ID']);
	$table->addIndex('ix_bp_access_perm_value_pid', ['VALUE', 'PERMISSION_ID']);
	$table->addIndex('ix_bp_access_perm_role_pid_value', ['ROLE_ID', 'PERMISSION_ID', 'VALUE']);
});

// Managed copies of system AI agents: the instance row owns the launched copy, the resource rows own
// everything created around it. No foreign keys: resource rows are deleted explicitly, the instance row last.
$migration->table('b_bp_managed_agent_instance')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->char('IDENTITY_HASH', 64)->notNull();
	$columns->varchar('SYSTEM_CODE', 50)->notNull();
	$columns->varchar('CONTEXT_NAMESPACE', 64)->notNull();
	$columns->varchar('CONTEXT_TYPE', 64)->notNull();
	$columns->varchar('CONTEXT_ID', 128)->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->int('TEMPLATE_ID');
	$columns->varchar('STATE', 24)->notNull();
	$columns->char('CONFIG_FINGERPRINT', 64)->notNull();
	$columns->int('RETRY_COUNT')->notNull()->default('0');
	$columns->datetime('NEXT_RETRY_AT');
	$columns->varchar('LAST_ERROR_CODE', 64);
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$columns->datetime('UPDATED_AT')->notNull()->defaultCurrentTimestamp();
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('ux_bp_ma_instance_identity', ['IDENTITY_HASH']);
	$table->addUniqueIndex('ux_bp_ma_instance_template', ['TEMPLATE_ID']);
	$table->addIndex('ix_bp_ma_instance_cleanup', ['STATE', 'NEXT_RETRY_AT', 'ID']);
});

$migration->table('b_bp_managed_agent_resource')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->bigInt('INSTANCE_ID')->notNull();
	$columns->varchar('TYPE', 32)->notNull();
	$columns->varchar('RESOURCE_ID', 128)->notNull();
	$columns->mediumText('DATA');
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('ux_bp_ma_resource_identity', ['INSTANCE_ID', 'TYPE', 'RESOURCE_ID']);
	$table->addIndex('ix_bp_ma_resource_cleanup', ['INSTANCE_ID', 'TYPE', 'ID']);
	$table->addIndex('ix_bp_ma_resource_lookup', ['TYPE', 'RESOURCE_ID']);
});

$migration->table('b_bp_workflow_template_fragment')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('NAME', 255)->notNull();
	$columns->int('AUTHOR_ID')->notNull();
	// Y - available to everyone, N - to the author only. Opening the personal fragment of an inactive
	// author is decided on reading and never rewrites this column.
	$columns->char('IS_SHARED', 1)->notNull()->default('Y');
	// The number of nodes: the only thing the list tells about the content of a fragment, and the only
	// reason not to unpack the envelope per row of the answer. The document type and the format number
	// live inside the envelope.
	$columns->int('NODE_COUNT')->notNull()->default('0');
	$columns->mediumBlob('FRAGMENT')->notNull();
	$columns->int('UPDATED_BY');
	$columns->datetime('CREATED')->notNull();
	$columns->datetime('MODIFIED');
	// The two branches of the visibility predicate, each with its own ordering: shared fragments and own
	// ones. The third branch (the author is inactive) is not served by an index - its condition stands on
	// the joined b_user, and that is the price of the shape chosen to open the fragments of the dismissed.
	$table->addIndex('IX_BP_WORKFLOW_TEMPLATE_FRAGMENT_SHARED_CREATED', ['IS_SHARED', 'CREATED']);
	$table->addIndex('IX_BP_WORKFLOW_TEMPLATE_FRAGMENT_AUTHOR_CREATED', ['AUTHOR_ID', 'CREATED']);
});

// Daily buckets of successfully completed manual starts, one row per template and portal day. The cleanup
// walks the buckets by date alone, hence the index on STAT_DATE beside the composite key.
$migration->table('b_bp_workflow_start_stat')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->date('STAT_DATE')->notNull();
	$columns->int('CNT')->notNull()->default('0');
	$table->addPrimaryKeys(['TEMPLATE_ID', 'STAT_DATE']);
	$table->addIndex('IX_BP_WORKFLOW_START_STAT_DATE', ['STAT_DATE']);
});

// Daily buckets of automation runs, one row per template and portal day. FAILED_CNT is reserved for the
// error rate and is not written yet. The cleanup walks the buckets by date alone, hence the index on
// STAT_DATE beside the composite key.
$migration->table('b_bp_workflow_automation_stat')->create(function (
	\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table
) {
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->date('STAT_DATE')->notNull();
	$columns->int('STARTED_CNT')->notNull()->default('0');
	$columns->int('FAILED_CNT')->notNull()->default('0');
	$table->addPrimaryKeys(['TEMPLATE_ID', 'STAT_DATE']);
	$table->addIndex('IX_BP_WORKFLOW_AUTOMATION_STAT_DATE', ['STAT_DATE']);
});

// Why the version choice ended up on a started instance: one row per workflow, a companion of
// b_bp_workflow_state instead of columns on it. STARTED_AT is the moment of the start of the instance and
// the range the reader of a period walks, hence the index leading with it; WORKFLOW_ID follows so the join
// to the primary key of the state is carried by the same index. No index over PILOT_AUDIENCE_MATCH,
// IS_PILOT_SCHEME or SURFACE: each would cost every start of the portal an extra write without changing the
// plan of the read.
$migration->table('b_bp_workflow_pilot_state')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	// null belongs to the rows of a stand that carried the table before the column existed
	$columns->datetime('STARTED_AT');
	$columns->char('IS_PILOT_SCHEME', 1)->notNull()->default('N');
	$columns->varchar('PILOT_AUDIENCE_MATCH', 20)->notNull()->default('');
	// the width of the fingerprint of a scheme; an empty revision is a legal answer and is stored as it is
	$columns->varchar('SCHEME_REVISION', 64)->notNull()->default('');
	$columns->varchar('SURFACE', 50);
	// at most one row per instance, held by the database itself
	$table->addPrimaryKey('WORKFLOW_ID');
	$table->addIndex('IX_BP_WORKFLOW_PILOT_STATE_STARTED', ['STARTED_AT', 'WORKFLOW_ID']);
});

// Calendar days of the portal whose diagnostics is known to be incomplete: one row means at least one start
// of that day failed to leave its marks. The day is the key - a day is either incomplete or it is not.
$migration->table('b_bp_workflow_pilot_gap')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->date('FAILURE_DAY')->notNull();
	$columns->datetime('RECORDED_AT')->notNull();
	$table->addPrimaryKey('FAILURE_DAY');
});

// The marks of a refused offer of the similar tasks: one row per user and type of task. The unique pair is
// what the refusal is written by, so a second refusal of the same type raises the counter of an existing row
// instead of adding a row per refusal. The state of the offer has no column of its own - the pause is read
// from LAST_REFUSED_AT and the disabled state from REFUSAL_COUNT - so returning the offers is the deletion of
// the row. The cleanup asks for the counter and the moment of the last refusal at once, hence the second
// index and the order of its columns: an index of the moment alone made every mark in the disabled state be
// read by the primary key only to be dropped, and those marks are never deleted and lie at the head of the
// range, so the cost of a pass grew as they piled up.
$migration->table('b_bp_task_suggestion_refusal')->create(function (
	\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table
) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('USER_ID')->notNull();
	// the width of the similarity hash the offer groups the tasks by
	$columns->char('TYPE_KEY', 32)->notNull();
	$columns->int('REFUSAL_COUNT')->notNull()->default('0');
	$columns->datetime('LAST_REFUSED_AT')->notNull();
	$table->addUniqueIndex('UX_BP_TASK_SUGGESTION_REFUSAL_USER_TYPE', ['USER_ID', 'TYPE_KEY']);
	$table->addIndex('IX_BP_TASK_SUGGESTION_REFUSAL_CLEANUP', ['REFUSAL_COUNT', 'LAST_REFUSED_AT']);
});

// The registry is asked about on the creation and on the completion path of every workflow of the portal, so
// the presence of its two tables is stated here instead of being probed by the first request that needs it.
// Written only after both tables are really there: a create that failed must not be remembered as a schema.
if (
	$migration->context()->tableExists('b_bp_managed_agent_instance')
	&& $migration->context()->tableExists('b_bp_managed_agent_resource')
)
{
	$migration->option()->set('bizproc', 'ai_agent_registry_schema_ready', 'Y');
}

// The portal day the automation statistics starts being counted from. The metric of runs stays empty
// until its whole window lies inside the observation, so the mark is written once in the life of a
// portal: option()->set() is unconditional and has no "set if absent", and a mark rewritten by a later
// update would keep pushing its own boundary forward, leaving the window uncovered forever.
//
// The mark is written only after the table of the buckets is really there: a create that failed must not
// start a clock nothing rewinds - seven days later the window would close over an empty table and its sum
// would be shown as a fact.
//
// The day is calculated here and not taken from Internal\Service\StartStat\PortalDate: migrations do
// not load classes of the module. The offset comes from the same place the helper takes it from, and
// getTimezoneOffset() itself returns zero while time zones are off; the server day without the offset
// would stand a day apart from the days the counter writes its buckets by.
if (
	$migration->context()->tableExists('b_bp_workflow_automation_stat')
	&& $migration->option()->get('bizproc', 'automation_stat_observation_start', '') === ''
)
{
	$migration->option()->set(
		'bizproc',
		'automation_stat_observation_start',
		date('Y-m-d', time() + \CTimeZone::getTimezoneOffset('')),
	);
}

// The beginning of the period the reader of the divergences may trust: before it the marks were not written
// at all, so a period reaching back further is reported incomplete instead of being counted. Written only
// after both tables and the range index are really there, and only while the option is empty - the beginning
// of a portal that already collects the diagnostics must not move forward.
if (
	$migration->option()->get('bizproc', 'pilot_diagnostics_since', '') === ''
	&& $migration->context()->tableExists('b_bp_workflow_pilot_state')
	&& $migration->context()->tableExists('b_bp_workflow_pilot_gap')
	&& $migration->context()->getIndexName('b_bp_workflow_pilot_state', ['STARTED_AT', 'WORKFLOW_ID']) !== null
)
{
	$migration->option()->set(
		'bizproc',
		'pilot_diagnostics_since',
		(new \Bitrix\Main\Type\DateTime())->format('Y-m-d H:i:s'),
	);
}

// Personal rules that dispose of the approval tasks of an employee. A set belongs to one employee and is
// read by them alone, hence the index over OWNER_ID.
//
// The index is unique, because one employee has one set of their own and the reads are written for one:
// the editor and the chain take the row of the smaller id and never look for a second. Two first saves at
// once - two tabs, a repeated request - would otherwise leave their owner a row they cannot see and cannot
// edit, while the hand-out reaches it by the identifier the save gave back and the rules of it decide the
// tasks of their subordinates.
$migration->table('b_bp_approval_rule_set')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('OWNER_ID')->notNull();
	$columns->varchar('NAME', 255)->notNull();
	$columns->char('IS_ACTIVE', 1)->notNull()->default('Y');
	$columns->datetime('CREATED_DATE')->notNull();
	$columns->datetime('MODIFIED')->notNull();
	$table->addUniqueIndex('UX_BP_APPROVAL_RULE_SET_OWNER', ['OWNER_ID']);
});

// One rule of a set: the outcome, the logic over its groups of conditions and an optional document type,
// empty for a rule applying to a document of any type. The groups live in GROUPS as JSON - a group belongs
// to exactly one rule and is never read without it, so a table of its own would only add a join to every
// read of a set. The rules of a set are always read in their order, hence the index leading with SET_ID.
//
// GROUPS holds a medium text and not a plain one: the ceiling the server keeps is ten groups of twenty
// conditions with a thousand characters in each, and the encoder of the field escapes a cyrillic letter
// into six bytes, so eleven full conditions already outgrow the 65 535 bytes of TEXT. MySQL outside the
// strict mode cuts such a value silently, and a cut JSON is a set nobody can read any more.
$migration->table('b_bp_approval_rule')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('SET_ID')->notNull();
	$columns->int('SORT')->notNull()->default('10');
	$columns->varchar('LOGIC', 3)->notNull()->default('AND');
	$columns->varchar('OUTCOME', 10)->notNull();
	$columns->varchar('DOCUMENT_TYPE', 128);
	$columns->mediumText('GROUPS');
	$table->addIndex('IX_BP_APPROVAL_RULE_SET_SORT', ['SET_ID', 'SORT']);
});

// A set handed by a head to a subordinate. The pair is the key: a set is handed to an employee once, and
// the second index answers the other question of the dispatch - which sets were handed to this employee.
$migration->table('b_bp_approval_rule_set_user')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('SET_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->int('ASSIGNED_BY')->notNull();
	$columns->datetime('ASSIGNED_DATE')->notNull();
	$table->addPrimaryKeys(['SET_ID', 'USER_ID']);
	$table->addIndex('IX_BP_APPROVAL_RULE_SET_USER_USER', ['USER_ID']);
});

// The queue of approval tasks awaiting the automation. The shape is the one of the other queues of the
// module; the reads are always "the messages of this queue that are due", hence the leading pair of the
// index, and ITEM_ID keeps the second one - the task a message was written for.
$migration->table('b_bp_messenger_approval_task_message')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->varchar('QUEUE_ID', 255)->notNull();
	$columns->varchar('ITEM_ID', 255);
	$columns->varchar('CLASS', 255)->notNull();
	$columns->text('PAYLOAD')->notNull();
	$columns->datetime('CREATED_AT')->notNull();
	$columns->datetime('UPDATED_AT')->notNull();
	$columns->int('TTL')->notNull();
	$columns->datetime('AVAILABLE_AT')->notNull();
	$columns->varchar('STATUS', 255)->notNull();
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_BP_MESSENGER_APPROVAL_TASK_MESSAGE_QUEUE_AVAILABLE_AT', ['QUEUE_ID', 'AVAILABLE_AT']);
	$table->addIndex('IX_BP_MESSENGER_APPROVAL_TASK_MESSAGE_QUEUE_ITEM', ['QUEUE_ID', 'ITEM_ID']);
});

// The state of a run of the approval rules interrupted on an AI condition. One row per task and not per
// performer: the budget of the calls to the model belongs to the task and is shared by its performers,
// and the row appears on the first question asked, so a run without AI conditions costs no row at all.
// The callback of the queue of the module ai arrives with the hash the run gave it and with nothing
// else, hence the index over EXPECTED_HASH.
$migration->table('b_bp_approval_task_state')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('TASK_ID')->notNull();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->text('PERFORMERS');
	$columns->int('PENDING_USER_ID')->notNull();
	$columns->text('ANSWERS');
	$columns->int('AI_CALLS')->notNull()->default('0');
	// the hash of a job of the queue of the module ai is 32 characters long (QueueTable::HASH_LENGTH);
	// the column keeps room above that, so a longer hash is stored whole instead of being cut into a
	// value no callback would ever find
	$columns->varchar('EXPECTED_HASH', 64);
	// the print of the question the row waits for: the callback of the queue arrives with a hash and
	// nothing else, and the answer it brings belongs to the question and not to the job that carried it
	$columns->varchar('PENDING_FINGERPRINT', 64);
	$columns->datetime('WAIT_UNTIL');
	$columns->datetime('MODIFIED')->notNull();
	$table->addPrimaryKey('TASK_ID');
	$table->addIndex('IX_BP_APPROVAL_TASK_STATE_EXPECTED_HASH', ['EXPECTED_HASH']);
});

// Membership of a launched AI agent copy. The pair template + user is the key: a person takes part in a
// copy once, and the second index answers the other question of the feature - which copies this person
// takes part in. Mirror of dev/updates/current/updater.php, definition for definition.
$migration->table('b_bp_ai_agent_member')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	// active or pending_revoke: the row waits for the value to be taken out of the audience of the agent
	// and only then disappears, so for the person the membership is already over while the row still lives
	$columns->varchar('STATE', 16)->notNull()->default('active');
	// the value this membership wrote into the constants of the copy; a user listed by the owner by hand
	// carries no mark and is never taken out
	$columns->char('IS_AUDIENCE_APPLIED', 1)->notNull()->default('N');
	$columns->text('AUDIENCE_CONSTANT_IDS');
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$columns->int('CREATED_BY')->notNull();
	$columns->datetime('REVOKE_REQUESTED_AT');
	$table->addUniqueIndex('UX_B_BP_AI_AGENT_MEMBER_PAIR', ['TEMPLATE_ID', 'USER_ID']);
	$table->addIndex('IX_B_BP_AI_AGENT_MEMBER_USER', ['USER_ID', 'TEMPLATE_ID']);
});

// A request for access to a launched AI agent copy: one row per pair, the status lives in it. The key is
// the pair and not the pair with the status: a second cycle "request - refusal" would hit a key holding
// the status, and a partial index over pending alone does not exist in MySQL.
$migration->table('b_bp_ai_agent_access_request')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	// pending, accepted, declined or closed; only the first two hold the pair
	$columns->varchar('STATUS', 16)->notNull();
	// a diagnostic and not a barrier: no rule limits a request by the number of refusals
	$columns->int('DECLINE_COUNT')->notNull()->default('0');
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$columns->datetime('DECIDED_AT');
	$columns->int('DECIDED_BY');
	$columns->char('IS_OUTCOME_NOTIFIED', 1)->notNull()->default('Y');
	$table->addUniqueIndex('UX_B_BP_AI_AGENT_ACCESS_REQUEST_PAIR', ['TEMPLATE_ID', 'USER_ID']);
	$table->addIndex('IX_B_BP_AI_AGENT_ACCESS_REQUEST_STATUS', ['TEMPLATE_ID', 'STATUS']);
	$table->addIndex('IX_B_BP_AI_AGENT_ACCESS_REQUEST_USER', ['USER_ID', 'STATUS']);
});

// The decisions the approval automation took for a performer of a task: one row per task and performer, and
// only for a decision of the automation, so a manual decision costs no row at all. b_bp_task_user itself is
// left alone - it grows with every task of the portal. The rows are dropped together with their workflow,
// hence the index over WORKFLOW_ID.
$migration->table('b_bp_approval_auto_decision')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('TASK_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	// CBPTaskUserStatus::Yes or CBPTaskUserStatus::No
	$columns->int('STATUS')->notNull();
	$columns->datetime('CREATED')->notNull();
	$table->addPrimaryKeys(['TASK_ID', 'USER_ID']);
	$table->addIndex('IX_BP_APPROVAL_AUTO_DECISION_WORKFLOW', ['WORKFLOW_ID']);
});

// The jobs of the bulk actions over the forgotten workflows of a template: one row per job, the outcome of
// every workflow of it in ITEMS as JSON. A second job of the same initiator is refused while the first one
// runs, hence the pair of USER_ID and STATUS; the cleanup drops the rows by MODIFIED in any status.
$migration->table('b_bp_forgotten_bulk_job')->create(function (
	\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table
) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('USER_ID')->notNull();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->varchar('OPERATION', 16)->notNull();
	$columns->int('TO_USER_ID');
	$columns->text('ITEMS')->notNull();
	$columns->varchar('STATUS', 16)->notNull();
	$columns->datetime('CREATED')->notNull();
	$columns->datetime('MODIFIED')->notNull();
	$table->addIndex('IX_BP_FORGOTTEN_BULK_JOB_USER_STATUS', ['USER_ID', 'STATUS']);
	$table->addIndex('IX_BP_FORGOTTEN_BULK_JOB_MODIFIED', ['MODIFIED']);
});

// The marker against loops of a stored run of a process control handler or of a run it started: one row per
// marked run, dropped together with its instance. A run without the marker has no row.
$migration->table('b_bp_process_control_guard')->create(function (
	\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table
) {
	$columns = $table->addColumn();
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->varchar('ORIGIN_WORKFLOW_ID', 32)->notNull();
	$columns->datetime('CREATED_AT');
	$table->addPrimaryKeys(['WORKFLOW_ID']);
});

// The pause of a pair (handler, source) of the node «Шаблон опубликован»: a start of the handler by a publication of
// the source pauses the pair until PAUSED_UNTIL. One row per pair, overwritten by the next start.
$migration->table('b_bp_process_control_pause')->create(function (
	\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table
) {
	$columns = $table->addColumn();
	$columns->int('HANDLER_TEMPLATE_ID')->notNull();
	$columns->int('SOURCE_TEMPLATE_ID')->notNull();
	$columns->datetime('PAUSED_UNTIL')->notNull();
	$table->addPrimaryKeys(['HANDLER_TEMPLATE_ID', 'SOURCE_TEMPLATE_ID']);
});

// The limit of a handler of the node «Шаблон опубликован»: the starts of the handler by publications through REST
// within the window begun at WINDOW_STARTED_AT. One row per handler, overwritten by the next window.
$migration->table('b_bp_process_control_handler_limit')->create(function (
	\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table
) {
	$columns = $table->addColumn();
	$columns->int('HANDLER_TEMPLATE_ID')->notNull();
	$columns->datetime('WINDOW_STARTED_AT')->notNull();
	$columns->int('STARTS')->notNull()->default('0');
	$table->addPrimaryKeys(['HANDLER_TEMPLATE_ID']);
});

// The marks of the event «создан запуск» already handed to the handlers: one row per run of a source, written before
// the dispatch so a message the queue delivers again starts no handler twice; removed after a few days by
// ProcessControlRunStartedDoneCleanupAgent. Mirror of dev/updates/current/updater.php.
$migration->table('b_bp_process_control_run_started_done')->create(
	function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
		$columns = $table->addColumn();
		$columns->varchar('WORKFLOW_ID', 32)->notNull();
		$columns->datetime('CREATED_AT')->notNull();
		$table->addPrimaryKeys(['WORKFLOW_ID']);
		$table->addIndex('IX_BP_PROCESS_CONTROL_RUN_STARTED_DONE_CREATED', ['CREATED_AT']);
	},
);

// The run scanner: a published scanner node of a handler template, one row per node. The scanner reads the
// whole table each pass, so the pair of the node is its only key.
$migration->table('b_bp_run_scan_subscription')->create(function (
	\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table
) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('HANDLER_TEMPLATE_ID')->notNull();
	$columns->varchar('TRIGGER_NAME', 128)->notNull();
	$columns->varchar('TRIGGER_TYPE', 128)->notNull();
	$columns->int('THRESHOLD_SECONDS')->notNull();
	$columns->text('PARAMS');
	$columns->datetime('COUNTED_FROM')->notNull();
	$columns->datetime('SERVED_AT');
	// the hash of the decision on the access the open refusals of the subscription were brought in line with
	$columns->char('DENIED_HASH', 32);
	$table->addUniqueIndex('UX_BP_RUN_SCAN_SUBSCRIPTION_NODE', ['HANDLER_TEMPLATE_ID', 'TRIGGER_NAME']);
});

// The state of a source of the run scanner, one row per type of a scanner node: the cursor of the queue the
// subscriptions of the type share, the circle of the queue and the length of the last one, the positions of the bands
// of the thresholds, the moment of the last pass and the cost of a window.
$migration->table('b_bp_run_scan_source')->create(function (
	\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table
) {
	$columns = $table->addColumn();
	$columns->varchar('TRIGGER_TYPE', 128)->notNull();
	// the last candidate the passes got past, none - the head of the queue
	$columns->datetime('CURSOR_REFERENCE_AT');
	$columns->varchar('CURSOR_WORKFLOW_ID', 32);
	$columns->varchar('CURSOR_EPISODE_KEY', 64);
	$columns->datetime('CIRCLE_STARTED_AT');
	$columns->char('CIRCLE_DUE', 1)->notNull()->default('N');
	$columns->datetime('LAST_PASS_AT');
	$columns->int('WINDOW_COST_MS')->notNull()->default('0');
	$columns->int('CIRCLE_SECONDS')->notNull()->default('0');
	// JSON: the threshold in seconds => the position its band is read up to
	$columns->text('BAND_POSITIONS');
	$table->addPrimaryKey('TRIGGER_TYPE');
});

// The marks of the run scanner. The unique key keeps one mark per episode and kind; MARK_KEY is the hash of the
// type of the node and the key of the episode, so the key stays within the index limit of MySQL 5.6 and the episodes
// of two sources never share a mark. Subscription 0 is a mark of the run: an exclusion or a deferral shared by the
// subscriptions of a source. The index over WORKFLOW_ID, KIND, SUBSCRIPTION_ID, STATE, MARK_KEY and CREATED_AT covers
// the closing marks of a portion of runs (and its prefix the marks of the runs that are gone), the one over KIND and
// CREATED_AT serves the expiry of the deferrals, the one over TRIGGER_TYPE, KIND and ID the cleanup of the marks
// a source calls obsolete, the one over SUBSCRIPTION_ID, KIND, STATE and CREATED_AT the list of retries and the
// deferrals that expired within a circle.
$migration->table('b_bp_run_scan_mark')->create(function (
	\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table
) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('SUBSCRIPTION_ID')->notNull()->default('0');
	$columns->varchar('TRIGGER_TYPE', 128)->notNull()->default('');
	$columns->varchar('WORKFLOW_ID', 32)->notNull();
	$columns->varchar('EPISODE_KEY', 64)->notNull()->default('');
	$columns->char('MARK_KEY', 32)->notNull();
	$columns->datetime('REFERENCE_AT');
	$columns->datetime('CREATED_AT')->notNull();
	$columns->varchar('KIND', 16)->notNull();
	$columns->varchar('STATE', 16)->notNull()->default('');
	$columns->int('ATTEMPTS')->notNull()->default('0');
	$columns->varchar('EXCLUSION_CODE', 32);
	$table->addUniqueIndex(
		'UX_BP_RUN_SCAN_MARK_EPISODE',
		['SUBSCRIPTION_ID', 'WORKFLOW_ID', 'MARK_KEY', 'KIND'],
	);
	$table->addIndex(
		'IX_BP_RUN_SCAN_MARK_CLOSING',
		['WORKFLOW_ID', 'KIND', 'SUBSCRIPTION_ID', 'STATE', 'MARK_KEY', 'CREATED_AT'],
	);
	$table->addIndex('IX_BP_RUN_SCAN_MARK_KIND_CREATED', ['KIND', 'CREATED_AT']);
	$table->addIndex('IX_BP_RUN_SCAN_MARK_TYPE_KIND_ID', ['TRIGGER_TYPE', 'KIND', 'ID']);
	$table->addIndex(
		'IX_BP_RUN_SCAN_MARK_SUBSCRIPTION_KIND_STATE',
		['SUBSCRIPTION_ID', 'KIND', 'STATE', 'CREATED_AT'],
	);
});

// The access refusals of the run scanner, one row per pair "subscription - source template" and period of
// the refusal; source 0 is the refusal of the whole subscription. A row with CATCHUP_STARTED is a refusal that
// is over: the runs of the template of the pair are read again from the position CATCHUP_*.
$migration->table('b_bp_run_scan_refusal')->create(function (
	\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table
) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('SUBSCRIPTION_ID')->notNull();
	$columns->int('SOURCE_TEMPLATE_ID')->notNull()->default('0');
	$columns->varchar('CODE', 64)->notNull();
	$columns->datetime('REFUSED_AT')->notNull();
	$columns->datetime('CATCHUP_STARTED');
	$columns->varchar('CATCHUP_WORKFLOW_ID', 32);
	$table->addUniqueIndex('UX_BP_RUN_SCAN_REFUSAL_PAIR', ['SUBSCRIPTION_ID', 'SOURCE_TEMPLATE_ID']);
	// the queue of catch-ups, few, among the open refusals, many after a right is taken away
	$table->addIndex('IX_BP_RUN_SCAN_REFUSAL_CATCHUP', ['CATCHUP_STARTED', 'SUBSCRIPTION_ID']);
});

$migration->table('b_bp_test_run_node_snapshot')->create(
	function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
		$columns = $table->addColumn();
		$columns->bigInt('DEBUG_SESSION_ID')->notNull();
		$columns->mediumBlob('SNAPSHOT')->notNull();
		$table->addPrimaryKey('DEBUG_SESSION_ID');
	},
);

// The data the grid of AI agents derives from the body of a template of type nodes, one row per template: the raw
// bot codes, the revision and the active setup constant codes, with the MODIFIED of the template they were derived
// at. Mirror of dev/updates/current/updater.php, definition for definition.
$migration->table('b_bp_workflow_template_digest')->create(
	function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
		$columns = $table->addColumn();
		$columns->int('TEMPLATE_ID')->notNull();
		$columns->int('PARSER_VERSION')->notNull();
		$columns->datetime('TEMPLATE_MODIFIED');
		$columns->varchar('REVISION', 64);
		$columns->text('BOT_CODES');
		// skip or codes
		$columns->varchar('SETUP_STATE', 8)->notNull();
		$columns->text('SETUP_CODES');
		$table->addPrimaryKeys(['TEMPLATE_ID']);
	},
);
