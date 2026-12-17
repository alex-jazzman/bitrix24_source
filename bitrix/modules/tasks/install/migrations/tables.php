<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

$migration->table('b_tasks')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->varchar('TITLE', 255);
	$columns->text('DESCRIPTION');
	$columns->char('DESCRIPTION_IN_BBCODE', 1)->notNull()->default('N');
	$columns->tinyInt('PRIORITY')->unsigned()->notNull()->default('1');
	$columns->tinyInt('STATUS')->unsigned()->notNull()->default('0');
	$columns->int('RESPONSIBLE_ID');
	$columns->datetime('DATE_START');
	$columns->int('DURATION_PLAN');
	$columns->int('DURATION_FACT');
	$columns->varchar('DURATION_TYPE', 5)->notNull()->default('days');
	$columns->int('TIME_ESTIMATE')->notNull()->default('0');
	$columns->char('REPLICATE', 1)->notNull()->default('N');
	$columns->datetime('DEADLINE');
	$columns->datetime('START_DATE_PLAN');
	$columns->datetime('END_DATE_PLAN');
	$columns->int('CREATED_BY');
	$columns->datetime('CREATED_DATE');
	$columns->int('CHANGED_BY');
	$columns->datetime('CHANGED_DATE');
	$columns->int('STATUS_CHANGED_BY');
	$columns->datetime('STATUS_CHANGED_DATE');
	$columns->int('CLOSED_BY');
	$columns->datetime('CLOSED_DATE');
	$columns->datetime('ACTIVITY_DATE');
	$columns->varchar('GUID', 50);
	$columns->varchar('XML_ID', 50);
	$columns->varchar('EXCHANGE_ID', 196);
	$columns->varchar('EXCHANGE_MODIFIED', 196);
	$columns->int('OUTLOOK_VERSION');
	$columns->char('MARK', 1);
	$columns->char('ALLOW_CHANGE_DEADLINE', 1)->notNull()->default('N');
	$columns->char('ALLOW_TIME_TRACKING', 1)->notNull()->default('N');
	$columns->char('MATCH_WORK_TIME', 1)->notNull()->default('N');
	$columns->char('TASK_CONTROL', 1)->notNull()->default('N');
	$columns->char('ADD_IN_REPORT', 1)->notNull()->default('N');
	$columns->int('GROUP_ID')->default('0');
	$columns->int('PARENT_ID');
	$columns->bigInt('FORUM_TOPIC_ID');
	$columns->char('MULTITASK', 1)->notNull()->default('N');
	$columns->char('IS_REGULAR', 1)->notNull()->default('N');
	$columns->char('SITE_ID', 2)->notNull();
	$columns->text('DECLINE_REASON');
	$columns->int('FORKED_BY_TEMPLATE_ID');
	$columns->char('ZOMBIE', 1)->notNull()->default('N');
	$columns->int('DEADLINE_COUNTED')->notNull()->default('0');
	$columns->int('STAGE_ID')->notNull()->default('0');
	$table->addPrimaryKey('ID');
	$table->addIndex('FORUM_TOPIC_ID', ['FORUM_TOPIC_ID']);
	$table->addIndex('PARENT_ID', ['PARENT_ID']);
	$table->addIndex('CREATED_BY', ['CREATED_BY']);
	$table->addIndex('ix_b_tasks_responsible_closed_date', ['RESPONSIBLE_ID', 'CLOSED_DATE']);
	$table->addIndex('CHANGED_BY', ['CHANGED_BY']);
	$table->addUniqueIndex('GUID', ['GUID']);
	$table->addIndex('ix_b_tasks_activity_created_date', ['ACTIVITY_DATE', 'CREATED_DATE']);
	$table->addIndex('ix_b_tasks_created_activity_date', ['CREATED_DATE', 'ACTIVITY_DATE']);
	$table->addIndex('b_tasks_deadline_ibuk', ['DEADLINE', 'DEADLINE_COUNTED']);
	$table->addIndex('ix_tasks_deadline_g', ['GROUP_ID']);
	$table->addIndex('ix_tasks_group_zombie_created', ['GROUP_ID', 'ZOMBIE', 'CREATED_DATE']);
	$table->addIndex('ix_b_tasks_status_is_regular', ['STATUS', 'IS_REGULAR']);
	$table->addIndex('ix_tasks_standard_filter', ['DEADLINE', 'STATUS', 'GROUP_ID']);
	$table->addIndex('ix_b_tasks_forked_created_date', ['FORKED_BY_TEMPLATE_ID', 'CREATED_DATE']);
	$table->addIndex('IDX_TASKS_STAGE_ID', ['STAGE_ID']);
});

$migration->table('b_tasks_files_temporary')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('USER_ID')->notNull();
	$columns->int('FILE_ID')->notNull();
	$columns->int('UNIX_TS')->notNull();
	$table->addPrimaryKey('FILE_ID');
	$table->addIndex('UNIX_TS', ['UNIX_TS']);
	$table->addIndex('USER_ID', ['USER_ID']);
});

$migration->table('b_tasks_dependence')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull()->default('0');
	$columns->int('DEPENDS_ON_ID')->notNull()->default('0');
	$table->addPrimaryKeys(['TASK_ID', 'DEPENDS_ON_ID']);
	$table->addIndex('DEPENDS_ON_ID', ['DEPENDS_ON_ID']);
});

$migration->table('b_tasks_proj_dep')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull()->default('0');
	$columns->int('DEPENDS_ON_ID')->notNull()->default('0');
	$columns->tinyInt('TYPE')->notNull()->default('2');
	$columns->tinyInt('DIRECT')->default('0');
	$columns->int('MPCITY')->default('1');
	$columns->int('CREATOR_ID');
	$table->addPrimaryKeys(['TASK_ID', 'DEPENDS_ON_ID']);
	$table->addIndex('IX_TASKS_PROJ_DEP_DOI', ['DEPENDS_ON_ID']);
	$table->addIndex('IX_TASKS_PROJ_DEP_DIR', ['DIRECT']);
});

$migration->table('b_tasks_file')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull()->default('0');
	$columns->int('FILE_ID')->notNull()->default('0');
	$table->addPrimaryKeys(['TASK_ID', 'FILE_ID']);
	$table->addIndex('FILE_ID', ['FILE_ID']);
});

$migration->table('b_tasks_member')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull()->default('0');
	$columns->int('USER_ID')->notNull()->default('0');
	$columns->char('TYPE', 1)->notNull()->default('');
	$table->addPrimaryKeys(['TASK_ID', 'USER_ID', 'TYPE']);
	$table->addIndex('USER_ID_TYPE', ['USER_ID', 'TYPE']);
});

$migration->table('b_tasks_tag')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('NAME', 255)->notNull();
	$table->addPrimaryKeys(['TASK_ID', 'USER_ID', 'NAME']);
	$table->addIndex('NAME', ['NAME']);
	$table->addIndex('ix_tasks_tag_user_id_name', ['USER_ID', 'NAME']);
});

$migration->table('b_tasks_template')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('TASK_ID');
	$columns->varchar('TITLE', 255);
	$columns->text('DESCRIPTION');
	$columns->char('DESCRIPTION_IN_BBCODE', 1)->notNull()->default('N');
	$columns->char('PRIORITY', 1)->notNull()->default('1');
	$columns->char('STATUS', 1)->notNull()->default('1');
	$columns->int('RESPONSIBLE_ID');
	$columns->int('DEADLINE_AFTER');
	$columns->int('START_DATE_PLAN_AFTER');
	$columns->int('END_DATE_PLAN_AFTER');
	$columns->int('TIME_ESTIMATE')->notNull()->default('0');
	$columns->char('REPLICATE', 1)->notNull()->default('N');
	$columns->text('REPLICATE_PARAMS');
	$columns->int('CREATED_BY');
	$columns->varchar('XML_ID', 50);
	$columns->char('ALLOW_CHANGE_DEADLINE', 1)->notNull()->default('N');
	$columns->char('ALLOW_TIME_TRACKING', 1)->notNull()->default('N');
	$columns->char('TASK_CONTROL', 1)->notNull()->default('N');
	$columns->char('MATCH_WORK_TIME', 1)->notNull()->default('N');
	$columns->char('ADD_IN_REPORT', 1)->notNull()->default('N');
	$columns->int('GROUP_ID');
	$columns->int('PARENT_ID');
	$columns->char('MULTITASK', 1)->notNull()->default('N');
	$columns->char('SITE_ID', 2)->notNull();
	$columns->text('ACCOMPLICES');
	$columns->text('AUDITORS');
	$columns->text('RESPONSIBLES');
	$columns->text('FILES');
	$columns->text('TAGS');
	$columns->text('DEPENDS_ON');
	$columns->int('TPARAM_TYPE');
	$columns->int('TPARAM_REPLICATION_COUNT')->default('0');
	$columns->int('REPLICATE_TYPE');
	$columns->int('STAGE_ID')->notNull()->default('0');
	$columns->char('ZOMBIE', 1)->notNull()->default('N');
	$table->addPrimaryKey('ID');
	$table->addIndex('TASK_ID', ['TASK_ID']);
	$table->addIndex('PARENT_ID', ['PARENT_ID']);
	$table->addIndex('CREATED_BY', ['CREATED_BY']);
	$table->addIndex('RESPONSIBLE_ID', ['RESPONSIBLE_ID']);
	$table->addIndex('IDX_TASKS_STAGE_ID', ['STAGE_ID']);
	$table->addIndex('ix_tasks_template_group_id', ['GROUP_ID']);
});

$migration->table('b_tasks_template_dep')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->int('PARENT_TEMPLATE_ID')->notNull();
	$columns->tinyInt('DIRECT')->default('0');
	$table->addPrimaryKeys(['TEMPLATE_ID', 'PARENT_TEMPLATE_ID']);
	$table->addIndex('IX_TASKS_TEMPLATE_DEP_PARENT', ['PARENT_TEMPLATE_ID', 'TEMPLATE_ID']);
	$table->addIndex('IX_TASKS_TASK_DEP_DIR', ['DIRECT']);
	$table->addIndex(
		'IX_TASKS_TEMPLATE_DEP_PARENT_DIRECT_TEMPLATE',
		['PARENT_TEMPLATE_ID', 'DIRECT', 'TEMPLATE_ID'],
	);
});

$migration->table('b_tasks_viewed')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->timestamp('VIEWED_DATE')->notNull()->defaultCurrentTimestamp();
	$columns->char('IS_REAL_VIEW', 1)->notNull()->default('Y');
	$table->addPrimaryKeys(['TASK_ID', 'USER_ID']);
	$table->addIndex('USER_ID', ['USER_ID']);
	$table->addUniqueIndex('b_tasks_viewed_task_user_viewed_idx', ['TASK_ID', 'USER_ID', 'IS_REAL_VIEW']);
});

$migration->table('b_tasks_interaction_log')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->int('USER_ID')->notNull();
	$columns->int('TASK_ID')->notNull();
	$columns->varchar('EVENT_TYPE', 16)->notNull();
	$columns->varchar('RELATION_KIND', 16);
	$columns->datetime('CREATED_AT')->notNull();
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_TASKS_ILOG_USER_TASK_TYPE', ['USER_ID', 'TASK_ID', 'EVENT_TYPE', 'CREATED_AT']);
	$table->addIndex('IX_TASKS_ILOG_USER_TIME', ['USER_ID', 'CREATED_AT', 'ID']);
	$table->addIndex('IX_TASKS_ILOG_CREATED', ['CREATED_AT']);
});

$migration->table('b_tasks_log')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->datetime('CREATED_DATE')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->int('TASK_ID')->notNull();
	$columns->varchar('FIELD', 50)->notNull();
	$columns->text('FROM_VALUE');
	$columns->text('TO_VALUE');
	$table->addPrimaryKey('ID');
	$table->addIndex('b_tasks_log1', ['TASK_ID', 'CREATED_DATE']);
	$table->addIndex('ix_tasks_log_user_id_field', ['USER_ID', 'FIELD']);
	$table->addIndex('ix_b_tasks_log_created_date', ['CREATED_DATE']);
});

$migration->table('b_tasks_elapsed_time')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->timestamp('CREATED_DATE')->notNull()->defaultCurrentTimestamp();
	$columns->datetime('DATE_START');
	$columns->datetime('DATE_STOP');
	$columns->int('USER_ID')->notNull();
	$columns->int('TASK_ID')->notNull();
	$columns->int('MINUTES')->notNull();
	$columns->int('SECONDS')->notNull()->default('0');
	$columns->int('SOURCE')->notNull()->default('1');
	$columns->text('COMMENT_TEXT');
	$table->addPrimaryKey('ID');
	$table->addIndex('TASK_ID', ['TASK_ID']);
	$table->addIndex('USER_ID', ['USER_ID']);
});

$migration->table('b_tasks_reminder')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('USER_ID')->notNull();
	$columns->int('TASK_ID')->notNull();
	$columns->datetime('REMIND_DATE')->notNull();
	$columns->char('TYPE', 1)->notNull();
	$columns->char('TRANSPORT', 1)->notNull();
	$columns->char('RECEPIENT_TYPE', 1)->default('S');
	$columns->int('BEFORE_DEADLINE');
	$columns->text('RRULE');
	$table->addPrimaryKey('ID');
	$table->addIndex('USER_ID', ['USER_ID', 'TASK_ID']);
	$table->addIndex('IX_TASKS_REMINDER_RD', ['REMIND_DATE']);
	$table->addIndex('IX_TASKS_REMINDER_TASK_OWNER_DATE', ['TASK_ID', 'USER_ID', 'REMIND_DATE', 'ID']);
	$table->addIndex('IX_TASKS_REMINDER_TYPE_DUE', ['TYPE', 'REMIND_DATE', 'ID']);
});

$migration->table('b_tasks_reminder_additional_recipient')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('REMINDER_ID')->notNull();
	$columns->char('ROLE', 1)->notNull();
	$table->addPrimaryKeys(['REMINDER_ID', 'ROLE']);
});

$migration->table('b_tasks_reminder_series')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('REMINDER_ID')->notNull();
	$columns->varchar('TIME_ZONE_ID', 64)->notNull();
	$columns->date('START_LOCAL_DATE')->notNull();
	$columns->char('FREQUENCY', 1)->notNull();
	$columns->bigInt('INTERVAL_VALUE')->notNull();
	$columns->int('WEEK_DAYS_MASK')->notNull()->default(0);
	$columns->smallInt('MONTH_DAY');
	$columns->int('LOCAL_TIME_SECONDS')->notNull();
	$columns->char('END_TYPE', 1)->notNull();
	$columns->date('END_LOCAL_DATE');
	$columns->bigInt('END_COUNT');
	$columns->int('CONSUMED_COUNT')->notNull()->default(0);
	$columns->char('PAUSE_REASON', 1);
	$columns->datetime('NEXT_BASE_SLOT_AT');
	$columns->datetime('NEXT_EXECUTION_AT');
	$columns->int('VERSION')->notNull()->default(0);
	$table->addPrimaryKey('REMINDER_ID');
	$table->addIndex('IX_TASKS_REMINDER_SERIES_DUE', ['NEXT_EXECUTION_AT', 'REMINDER_ID']);
});

$migration->table('b_tasks_reminder_exception')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->int('REMINDER_ID')->notNull();
	$columns->datetime('ORIGINAL_SLOT_AT')->notNull();
	$columns->datetime('EFFECTIVE_AT')->notNull();
	$columns->char('ACTION', 1)->notNull();
	$columns->char('TRANSPORT', 1);
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('UX_TASKS_REMINDER_EXCEPTION_SLOT', ['REMINDER_ID', 'ORIGINAL_SLOT_AT']);
	$table->addIndex(
		'IX_TASKS_REMINDER_EXCEPTION_DUE',
		['REMINDER_ID', 'ACTION', 'EFFECTIVE_AT', 'ORIGINAL_SLOT_AT', 'ID'],
	);
});

$migration->table('b_tasks_reminder_exception_recipient')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('EXCEPTION_ID')->notNull();
	$columns->char('ROLE', 1)->notNull();
	$table->addPrimaryKeys(['EXCEPTION_ID', 'ROLE']);
});

$migration->table('b_tasks_filters')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('NAME', 255);
	$columns->int('PARENT')->notNull();
	$columns->text('SERIALIZED_FILTER');
	$table->addPrimaryKey('ID');
	$table->addIndex('USER_ID', ['USER_ID']);
});

$migration->table('b_tasks_checklist_items')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('TASK_ID')->notNull();
	$columns->int('CREATED_BY')->notNull();
	$columns->int('TOGGLED_BY');
	$columns->datetime('TOGGLED_DATE');
	$columns->text('TITLE');
	$columns->char('IS_COMPLETE', 1)->notNull()->default('N');
	$columns->char('IS_IMPORTANT', 1)->notNull()->default('N');
	$columns->int('SORT_INDEX')->notNull()->default('0');
	$table->addPrimaryKey('ID');
	$table->addIndex('USER_ID', ['TASK_ID']);
});

$migration->table('b_tasks_checklist_items_tree')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('PARENT_ID')->notNull();
	$columns->int('CHILD_ID')->notNull();
	$columns->smallInt('LEVEL')->notNull()->default('0');
	$table->addPrimaryKeys(['PARENT_ID', 'CHILD_ID']);
	$table->addIndex('ix_tasks_checklist_items_tree_child_id_level', ['CHILD_ID', 'LEVEL']);
});

$migration->table('b_tasks_checklist_items_member')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('ITEM_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->char('TYPE', 1)->notNull();
	$table->addUniqueIndex('ITEM_ID', ['ITEM_ID', 'USER_ID', 'TYPE']);
	$table->addIndex('USER_ID_TYPE', ['USER_ID', 'TYPE']);
});

$migration->table('b_tasks_template_chl_item')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->int('SORT')->default('0');
	$columns->text('TITLE')->notNull();
	$columns->tinyInt('CHECKED')->default('0');
	$columns->char('IS_IMPORTANT', 1)->notNull()->default('N');
	$table->addIndex('IX_TASKS_TEMPLATE_CHL_ITEM_TID', ['TEMPLATE_ID']);
});

$migration->table('b_tasks_template_chl_item_tree')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('PARENT_ID')->notNull();
	$columns->int('CHILD_ID')->notNull();
	$columns->smallInt('LEVEL')->notNull()->default('0');
	$table->addPrimaryKeys(['PARENT_ID', 'CHILD_ID']);
	$table->addIndex('ix_tasks_template_chl_item_tree_child_id_level', ['CHILD_ID', 'LEVEL']);
});

$migration->table('b_tasks_template_chl_item_member')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('ITEM_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->char('TYPE', 1)->notNull();
	$table->addUniqueIndex('ITEM_ID', ['ITEM_ID', 'USER_ID', 'TYPE']);
	$table->addIndex('USER_ID_TYPE', ['USER_ID', 'TYPE']);
});

$migration->table('b_tasks_timer')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->int('TIMER_STARTED_AT')->notNull()->default('0');
	$columns->int('TIMER_ACCUMULATOR')->notNull()->default('0');
	$table->addPrimaryKey('USER_ID');
	$table->addIndex('TASK_ID', ['TASK_ID']);
});

$migration->table('b_tasks_columns')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('USER_ID')->notNull();
	$columns->int('CONTEXT_ID')->notNull();
	$columns->varchar('NAME', 255);
	$columns->text('SERIALIZED_COLUMNS');
	$table->addPrimaryKey('ID');
	$table->addIndex('USER_ID', ['USER_ID']);
});

$migration->table('b_tasks_favorite')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$table->addPrimaryKeys(['TASK_ID', 'USER_ID']);
});

$migration->table('b_tasks_msg_throttle')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('TASK_ID')->notNull();
	$columns->int('AUTHOR_ID');
	$columns->char('INFORM_AUTHOR', 1)->default('0');
	$columns->text('STATE_ORIG');
	$columns->text('STATE_LAST');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_tasks_msg_throttle_ti', ['TASK_ID']);
});

$migration->table('b_tasks_sorting')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('TASK_ID')->notNull();
	$columns->decimal('SORT', 18, 7)->notNull();
	$columns->int('USER_ID')->notNull()->default('0');
	$columns->int('GROUP_ID')->notNull()->default('0');
	$columns->int('PREV_TASK_ID')->notNull()->default('0');
	$columns->int('NEXT_TASK_ID')->notNull()->default('0');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_tasks_sorting_tid_uid', ['TASK_ID', 'USER_ID']);
	$table->addIndex('ix_tasks_sorting_tid_gid', ['TASK_ID', 'GROUP_ID']);
	$table->addIndex('ix_tasks_sorting_sort', ['SORT']);
	$table->addIndex('ix_tasks_sorting_perf1', ['USER_ID', 'SORT', 'TASK_ID']);
	$table->addIndex('ix_tasks_sorting_perf2', ['GROUP_ID', 'SORT', 'TASK_ID']);
});

$migration->table('b_tasks_syslog')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->tinyInt('TYPE');
	$columns->datetime('CREATED_DATE');
	$columns->varchar('MESSAGE', 255);
	$columns->int('ENTITY_ID');
	$columns->tinyInt('ENTITY_TYPE');
	$columns->int('PARAM_A');
	$columns->text('ERROR');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_tasks_syslog_etei', ['ENTITY_TYPE', 'ENTITY_ID']);
	$table->addIndex('ix_tasks_syslog_d', ['CREATED_DATE']);
});

$migration->table('b_tasks_task_template_access')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('GROUP_CODE', 50)->notNull();
	$columns->int('ENTITY_ID')->notNull();
	$columns->int('TASK_ID')->notNull();
	$table->addIndex('ix_tasks_task_template_a_get', ['GROUP_CODE', 'ENTITY_ID', 'TASK_ID']);
});

$migration->table('b_tasks_task_parameter')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull();
	$columns->tinyInt('CODE')->notNull();
	$columns->varchar('VALUE', 10);
	$table->addUniqueIndex('ix_tasks_task_parameter_ticv', ['TASK_ID', 'CODE', 'VALUE']);
});

$migration->table('b_tasks_task_dep')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull();
	$columns->int('PARENT_TASK_ID')->notNull();
	$columns->tinyInt('DIRECT')->default('0');
	$table->addUniqueIndex('TASK_ID', ['TASK_ID', 'PARENT_TASK_ID', 'DIRECT']);
	$table->addUniqueIndex('PARENT_TASK_ID', ['PARENT_TASK_ID', 'TASK_ID', 'DIRECT']);
});

$migration->table('b_tasks_stages')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->varchar('TITLE', 255);
	$columns->int('SORT');
	$columns->char('COLOR', 6);
	$columns->varchar('SYSTEM_TYPE', 20);
	$columns->int('ENTITY_ID')->default('0');
	$columns->char('ENTITY_TYPE', 1)->default('G');
	$columns->text('ADDITIONAL_FILTER');
	$columns->text('TO_UPDATE');
	$columns->varchar('TO_UPDATE_ACCESS', 255);
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_tasks_stages_entity_id_entity_type', ['ENTITY_ID', 'ENTITY_TYPE']);
});

$migration->table('b_tasks_task_stage')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('TASK_ID')->notNull();
	$columns->int('STAGE_ID')->notNull();
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('STAGE_TASK', ['STAGE_ID', 'TASK_ID']);
	$table->addIndex('TASK_ID', ['TASK_ID']);
});

$migration->table('b_tasks_projects')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->varchar('ORDER_NEW_TASK', 10)->notNull()->default('desc');
	$table->addPrimaryKey('ID');
});

$migration->table('b_tasks_scorer')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('USER_ID')->notNull()->default('0');
	$columns->int('TASK_ID')->notNull()->default('0');
	$columns->int('GROUP_ID')->notNull()->default('0');
	$columns->varchar('TYPE', 64)->notNull()->default('0');
	$columns->mediumInt('VALUE')->unsigned()->notNull()->default('0');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_tasks_scorer_group', ['GROUP_ID']);
	$table->addIndex('ix_tasks_scorer_utype', ['USER_ID', 'TYPE', 'TASK_ID']);
	$table->addIndex('ix_tasks_scorer_utype2', ['USER_ID', 'TASK_ID', 'TYPE']);
	$table->addIndex('ix_tasks_scorer_type', ['TASK_ID', 'TYPE']);
});

$migration->table('b_tasks_scorer_queue')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->int('USER_ID')->unsigned()->notNull();
	$columns->varchar('TYPE', 32)->notNull()->default('');
	$columns->int('TASK_ID')->unsigned()->notNull();
	$columns->datetime('DATETIME')->notNull()->defaultCurrentTimestamp();
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_tasks_scorer_queue', ['USER_ID', 'TYPE']);
});

$migration->table('b_tasks_effective')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->datetime('DATETIME')->notNull();
	$columns->datetime('DATETIME_REPAIR');
	$columns->int('USER_ID')->notNull();
	$columns->int('GROUP_ID')->notNull()->default('0');
	$columns->tinyInt('EFFECTIVE')->notNull()->default('0');
	$columns->int('TASK_ID')->notNull();
	$columns->varchar('TASK_TITLE', 255);
	$columns->datetime('TASK_DEADLINE');
	$columns->char('USER_TYPE', 1)->notNull();
	$columns->char('IS_VIOLATION', 1)->notNull()->default('N');
	$table->addPrimaryKey('ID');
	$table->addIndex('b_tasks_effective_USER_ID', ['USER_ID']);
	$table->addIndex('ix_tasks_effective_user_id_datetime', ['USER_ID', 'DATETIME']);
	$table->addIndex('ix_tasks_effective_task_id_is_violation_datetime', ['TASK_ID', 'IS_VIOLATION', 'DATETIME']);
	$table->addIndex('ix_tasks_effective_user_id_is_violation_datetime', ['USER_ID', 'IS_VIOLATION', 'DATETIME']);
	$table->addIndex('ix_tasks_effective_group_id_is_violation_datetime', ['GROUP_ID', 'IS_VIOLATION', 'DATETIME']);
	$table->addIndex('ix_tasks_effective_datetime', ['DATETIME']);
});

$migration->table('b_tasks_search_index')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->autoincrement();
	$columns->int('TASK_ID')->notNull();
	$columns->bigInt('MESSAGE_ID')->notNull()->default('0');
	$columns->mediumText('SEARCH_INDEX');
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('TASK_ID', ['TASK_ID', 'MESSAGE_ID']);
	$table->addFulltextIndex('IXF_TASKS_SEARCH_INDEX_SEARCH_INDEX', ['SEARCH_INDEX']);
});

$migration->table('b_tasks_sprint')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('GROUP_ID')->notNull();
	$columns->int('CREATED_BY_ID')->notNull();
	$columns->int('MODIFIED_BY_ID')->notNull();
	$columns->timestamp('START_TIME')->defaultCurrentTimestamp();
	$columns->timestamp('FINISH_TIME')->notNull()->defaultCurrentTimestamp();
	$table->addPrimaryKey('ID');
});

$migration->table('b_tasks_role')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->varchar('NAME', 250)->notNull();
	$table->addPrimaryKey('ID');
});

$migration->table('b_tasks_role_relation')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('ROLE_ID')->unsigned()->notNull();
	$columns->varchar('RELATION', 100)->notNull()->default('');
	$table->addPrimaryKey('ID');
	$table->addIndex('ROLE_ID', ['ROLE_ID']);
	$table->addIndex('RELATION', ['RELATION']);
});

$migration->table('b_tasks_permission')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('ROLE_ID')->unsigned()->notNull();
	$columns->varchar('PERMISSION_ID', 32)->notNull()->default('0');
	$columns->tinyInt('VALUE')->unsigned()->notNull()->default('0');
	$table->addPrimaryKey('ID');
	$table->addIndex('ROLE_ID', ['ROLE_ID']);
	$table->addIndex('PERMISSION_ID', ['PERMISSION_ID']);
});

$migration->table('b_tasks_template_permission')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('TEMPLATE_ID')->unsigned();
	$columns->varchar('ACCESS_CODE', 15);
	$columns->varchar('PERMISSION_ID', 32);
	$columns->tinyInt('VALUE')->unsigned()->default('0');
	$table->addPrimaryKey('ID');
	$table->addIndex('TEMPLATE_ID', ['TEMPLATE_ID']);
	$table->addIndex('ACCESS_CODE', ['ACCESS_CODE']);
	$table->addIndex('PERMISSION_ID', ['PERMISSION_ID']);
});

$migration->table('b_tasks_user_option')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->int('OPTION_CODE')->notNull();
	$table->addUniqueIndex('TASK_USER_OPTION', ['TASK_ID', 'USER_ID', 'OPTION_CODE']);
	$table->addIndex('TASK_USER_OPTION_CODE', ['USER_ID', 'OPTION_CODE']);
});

$migration->table('b_tasks_scrum_entity')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('GROUP_ID')->notNull();
	$columns->varchar('ENTITY_TYPE', 20)->notNull();
	$columns->varchar('NAME', 255);
	$columns->tinyInt('SORT');
	$columns->int('CREATED_BY')->notNull();
	$columns->int('MODIFIED_BY')->notNull();
	$columns->datetime('DATE_START');
	$columns->datetime('DATE_END');
	$columns->varchar('DATE_START_TZ', 50);
	$columns->varchar('DATE_END_TZ', 50);
	$columns->varchar('STATUS', 32);
	$columns->mediumText('INFO');
	$table->addPrimaryKey('ID');
	$table->addIndex('GROUP_ID', ['GROUP_ID']);
	$table->addIndex('ENTITY_TYPE', ['ENTITY_TYPE']);
});

$migration->table('b_tasks_scrum_item')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('ENTITY_ID')->notNull();
	$columns->int('TYPE_ID');
	$columns->int('EPIC_ID');
	$columns->char('ACTIVE', 1)->default('Y');
	$columns->varchar('NAME', 255);
	$columns->text('DESCRIPTION');
	$columns->tinyInt('SORT');
	$columns->float('SORT_FLOAT');
	$columns->int('CREATED_BY')->notNull();
	$columns->int('MODIFIED_BY')->notNull();
	$columns->varchar('STORY_POINTS', 255);
	$columns->int('SOURCE_ID');
	$columns->mediumText('INFO');
	$table->addPrimaryKey('ID');
	$table->addIndex('ENTITY_ID', ['ENTITY_ID']);
	$table->addIndex('TYPE_ID', ['TYPE_ID']);
	$table->addIndex('EPIC_ID', ['EPIC_ID']);
	$table->addIndex('SOURCE_ID', ['SOURCE_ID']);
});

$migration->table('b_tasks_scrum_type')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('ENTITY_ID')->notNull();
	$columns->varchar('NAME', 255)->notNull();
	$columns->tinyInt('SORT');
	$columns->char('DOD_REQUIRED', 1);
	$table->addPrimaryKey('ID');
	$table->addIndex('ENTITY_ID', ['ENTITY_ID']);
});

$migration->table('b_tasks_scrum_type_checklist_items')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('ENTITY_ID')->notNull();
	$columns->int('CREATED_BY')->notNull();
	$columns->int('TOGGLED_BY');
	$columns->datetime('TOGGLED_DATE');
	$columns->varchar('TITLE', 255);
	$columns->char('IS_COMPLETE', 1)->notNull()->default('N');
	$columns->char('IS_IMPORTANT', 1)->notNull()->default('N');
	$columns->int('SORT_INDEX')->notNull()->default('0');
	$table->addPrimaryKey('ID');
	$table->addIndex('USER_ID', ['ENTITY_ID']);
});

$migration->table('b_tasks_scrum_type_checklist_tree')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('PARENT_ID')->notNull();
	$columns->int('CHILD_ID')->notNull();
	$columns->smallInt('LEVEL')->notNull()->default('0');
	$table->addPrimaryKeys(['PARENT_ID', 'CHILD_ID']);
});

$migration->table('b_tasks_scrum_item_checklist_items')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('ITEM_ID')->notNull();
	$columns->int('CREATED_BY')->notNull();
	$columns->int('TOGGLED_BY');
	$columns->datetime('TOGGLED_DATE');
	$columns->varchar('TITLE', 255);
	$columns->char('IS_COMPLETE', 1)->notNull()->default('N');
	$columns->char('IS_IMPORTANT', 1)->notNull()->default('N');
	$columns->int('SORT_INDEX')->notNull()->default('0');
	$table->addPrimaryKey('ID');
	$table->addIndex('USER_ID', ['ITEM_ID']);
});

$migration->table('b_tasks_scrum_item_checklist_tree')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('PARENT_ID')->notNull();
	$columns->int('CHILD_ID')->notNull();
	$columns->smallInt('LEVEL')->notNull()->default('0');
	$table->addPrimaryKeys(['PARENT_ID', 'CHILD_ID']);
});

$migration->table('b_tasks_scorer_event')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->varchar('HID', 64)->notNull();
	$columns->varchar('TYPE', 64)->notNull();
	$columns->mediumText('DATA')->notNull();
	$columns->mediumText('TASK_DATA');
	$columns->datetime('CREATED')->notNull()->defaultCurrentTimestamp();
	$columns->datetime('PROCESSED')->notNull();
	$table->addPrimaryKey('ID');
	$table->addIndex('HID', ['HID']);
	$table->addIndex('PROCESSED', ['PROCESSED']);
});

$migration->table('b_tasks_project_last_activity')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('PROJECT_ID')->notNull();
	$columns->datetime('ACTIVITY_DATE')->notNull()->defaultCurrentTimestamp();
	$table->addPrimaryKey('PROJECT_ID');
});

$migration->table('b_tasks_project_user_option')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('PROJECT_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->int('OPTION_CODE')->notNull();
	$table->addUniqueIndex('PROJECT_USER_OPTION', ['PROJECT_ID', 'USER_ID', 'OPTION_CODE']);
	$table->addIndex('IX_TASKS_PROJECT_USER_OPTION_USER_ID_OPTION_CODE', ['USER_ID', 'OPTION_CODE']);
});

$migration->table('b_tasks_result')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->unsigned()->notNull();
	$columns->int('COMMENT_ID')->unsigned()->notNull();
	$columns->mediumText('TEXT')->notNull();
	$columns->int('CREATED_BY')->unsigned()->notNull();
	$columns->datetime('CREATED_AT')->notNull();
	$columns->datetime('UPDATED_AT')->notNull();
	$columns->tinyInt('STATUS')->unsigned()->notNull()->default('0');
	$table->addIndex('IX_TASKS_RESULT_TASK_ID', ['TASK_ID']);
	$table->addIndex('IX_TASKS_RESULT_COMMENT_ID', ['COMMENT_ID']);
	$table->addIndex('ix_b_tasks_result_created_at', ['CREATED_AT']);
});

$migration->table('b_tasks_scrum_epic')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('GROUP_ID')->notNull();
	$columns->varchar('NAME', 255);
	$columns->text('DESCRIPTION');
	$columns->int('CREATED_BY')->notNull();
	$columns->int('MODIFIED_BY');
	$columns->varchar('COLOR', 18);
	$table->addIndex('B_TASKS_SCRUM_EPIC_GROUP_ID', ['GROUP_ID']);
});

$migration->table('b_tasks_scrum_chat')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('CHAT_ID')->notNull();
	$columns->int('GROUP_ID')->notNull();
	$table->addIndex('IX_TASKS_SCRUM_CHAT_GROUP_ID', ['GROUP_ID']);
});

$migration->table('b_tasks_scrum_type_participants')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TYPE_ID')->notNull();
	$columns->varchar('CODE', 24)->notNull();
	$table->addIndex('IX_TASKS_SCRUM_TYPE_PARTICIPANTS_TYPE_ID', ['TYPE_ID']);
});

$migration->table('b_tasks_marketing')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('USER_ID')->unsigned()->notNull()->default('0');
	$columns->varchar('EVENT', 255)->notNull();
	$columns->int('DATE_CREATED')->unsigned()->notNull();
	$columns->int('DATE_SHEDULED')->unsigned()->notNull()->default('0');
	$columns->int('DATE_EXECUTED')->unsigned()->notNull()->default('0');
	$columns->mediumText('PARAMS');
	$table->addPrimaryKey('ID');
	$table->addIndex('EVENT', ['EVENT', 'USER_ID']);
	$table->addIndex('DATE_EXECUTED', ['DATE_EXECUTED', 'DATE_SHEDULED']);
});

$migration->table('b_tasks_template_member')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('TEMPLATE_ID')->notNull()->default('0');
	$columns->int('USER_ID')->notNull()->default('0');
	$columns->char('TYPE', 1)->notNull()->default('');
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('TEMPLATE_MEMBER', ['TEMPLATE_ID', 'USER_ID', 'TYPE']);
	$table->addIndex('TEMPLATE_USER_TYPE', ['USER_ID', 'TYPE']);
	$table->addIndex('ix_tasks_template_member_template_type_id', ['TEMPLATE_ID', 'TYPE', 'ID']);
});

$migration->table('b_tasks_template_tag')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('NAME', 255)->notNull();
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('TEMPLATE_TAG', ['TEMPLATE_ID', 'USER_ID', 'NAME']);
	$table->addIndex('TEMPLATE_TAG_NAME', ['NAME']);
	$table->addIndex('TEMPLATE_TAG_USER', ['USER_ID']);
});

$migration->table('b_tasks_template_dependence')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->int('DEPENDS_ON_ID')->notNull();
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('TEMPLATE_DEPENDENCE', ['TEMPLATE_ID', 'DEPENDS_ON_ID']);
	$table->addIndex('TEMPLATE_DEPENDS_ON_ID', ['DEPENDS_ON_ID']);
});

$migration->table('b_tasks_label')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('USER_ID')->default('0');
	$columns->varchar('NAME', 255)->notNull();
	$columns->int('GROUP_ID')->default('0');
	$table->addPrimaryKey('ID');
	$table->addIndex('TASKS_TAGS_NAME', ['NAME']);
	$table->addUniqueIndex('TASKS_TAG_USER_NAME_GROUP', ['USER_ID', 'GROUP_ID', 'NAME']);
});

$migration->table('b_tasks_task_tag')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('TAG_ID')->notNull();
	$columns->int('TASK_ID')->notNull();
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('TASKS_TASK_TAG', ['TAG_ID', 'TASK_ID']);
	$table->addIndex('ix_b_tasks_task_tag_task_id', ['TASK_ID']);
});

$migration->table('b_tasks_viewed_group')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('GROUP_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->int('TYPE_ID')->notNull();
	$columns->char('MEMBER_TYPE', 1)->notNull()->default('');
	$columns->timestamp('VIEWED_DATE')->notNull()->defaultCurrentTimestamp();
	$table->addPrimaryKeys(['GROUP_ID', 'USER_ID', 'MEMBER_TYPE', 'TYPE_ID']);
});

$migration->table('b_tasks_scenario')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->unsigned()->notNull();
	$columns->varchar('SCENARIO', 8)->notNull()->default('default');
	$table->addIndex('task_scenario_index', ['TASK_ID', 'SCENARIO']);
});

$migration->table('b_tasks_template_scenario')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->unsigned()->notNull();
	$columns->varchar('SCENARIO', 8)->notNull()->default('default');
	$table->addPrimaryKey('TEMPLATE_ID');
	$table->addIndex('idx_scenario', ['SCENARIO']);
});

$migration->table('b_tasks_regular_parameters')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->unsigned()->notNull()->autoincrement();
	$columns->int('TASK_ID')->notNull();
	$columns->text('REGULAR_PARAMETERS')->notNull();
	$columns->datetime('START_TIME');
	$columns->date('START_DAY');
	$columns->char('NOTIFICATION_SENT', 1)->notNull()->default('N');
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('idx_b_tasks_regular_parameters_task_id', ['TASK_ID']);
	$table->addIndex('idx_b_tasks_regular_parameters_start_day_notification_sent', ['START_DAY', 'NOTIFICATION_SENT']);
});

$migration->table('b_tasks_custom_sort')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('TASK_ID')->notNull();
	$columns->decimal('SORT', 18, 7)->notNull();
	$columns->int('USER_ID')->notNull()->default('0');
	$columns->int('GROUP_ID')->notNull()->default('0');
	$columns->int('PREV_TASK_ID')->notNull()->default('0');
	$columns->int('NEXT_TASK_ID')->notNull()->default('0');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_tasks_custom_sort_user_id_sort_task_id', ['USER_ID', 'SORT', 'TASK_ID']);
	$table->addIndex('ix_tasks_custom_sort_group_id_sort_task_id', ['GROUP_ID', 'SORT', 'TASK_ID']);
	$table->addIndex('ix_b_tasks_custom_sort_task_id_group_id', ['TASK_ID', 'GROUP_ID']);
	$table->addUniqueIndex('ix_b_tasks_custom_sort_task_id_user_id_group_id', ['TASK_ID', 'USER_ID', 'GROUP_ID']);
});

$migration->table('b_tasks_flow')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('OWNER_ID')->notNull();
	$columns->int('CREATOR_ID')->notNull();
	$columns->int('GROUP_ID')->notNull();
	$columns->int('TEMPLATE_ID')->notNull()->default('0');
	$columns->int('EFFICIENCY')->notNull()->default('100');
	$columns->tinyInt('ACTIVE')->notNull()->default('0');
	$columns->int('PLANNED_COMPLETION_TIME')->notNull()->default('0');
	$columns->datetime('ACTIVITY')->notNull()->defaultCurrentTimestamp();
	$columns->varchar('NAME', 255)->notNull();
	$columns->text('DESCRIPTION');
	$columns->varchar('DISTRIBUTION_TYPE', 16)->notNull()->default('');
	$columns->tinyInt('DEMO')->notNull()->default('0');
	$table->addIndex('idx_b_tasks_flow_group_id', ['GROUP_ID']);
	$table->addIndex('idx_b_tasks_flow_activity', ['ACTIVITY']);
	$table->addIndex('idx_b_tasks_flow_creator', ['CREATOR_ID']);
	$table->addIndex('idx_b_tasks_flow_owner', ['OWNER_ID']);
	$table->addIndex('idx_b_tasks_flow_efficiency', ['EFFICIENCY']);
	$table->addUniqueIndex('idx_b_tasks_flow_name', ['NAME']);
});

$migration->table('b_tasks_flow_task')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('FLOW_ID')->notNull();
	$columns->int('TASK_ID')->notNull();
	$table->addIndex('idx_b_tasks_flow_task_flow_id_task_id', ['FLOW_ID', 'TASK_ID']);
	$table->addUniqueIndex('idx_b_tasks_flow_task_task_id', ['TASK_ID']);
});

$migration->table('b_tasks_flow_option')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('FLOW_ID')->notNull();
	$columns->varchar('NAME', 255)->notNull();
	$columns->varchar('VALUE', 255)->notNull();
	$table->addUniqueIndex('idx_b_tasks_flow_option_name_value', ['FLOW_ID', 'NAME']);
});

$migration->table('b_tasks_flow_responsible_queue')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('FLOW_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->int('NEXT_USER_ID')->notNull();
	$columns->tinyInt('SORT')->notNull()->default('0');
	$table->addUniqueIndex('idx_b_tasks_flow_responsible_queue_flow_id_user_id', ['FLOW_ID', 'USER_ID']);
	$table->addIndex('idx_b_tasks_flow_responsible_queue_flow_id_sort', ['FLOW_ID', 'SORT']);
});

$migration->table('b_tasks_flow_notification')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('FLOW_ID')->notNull();
	$columns->int('INTEGRATION_ID')->notNull()->default('0');
	$columns->varchar('STATUS', 50)->notNull()->default('SYNC');
	$columns->text('DATA')->notNull();
	$columns->datetime('UPDATED_AT')->notNull()->defaultCurrentTimestamp();
	$table->addIndex('b_tasks_flow_notification_flow', ['FLOW_ID']);
});

$migration->table('b_tasks_flow_search_index')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('FLOW_ID')->notNull();
	$columns->mediumText('SEARCH_INDEX');
	$table->addUniqueIndex('ux_b_tasks_flow_search_index_flow_id', ['FLOW_ID']);
	$table->addFulltextIndex('IXF_TASKS_FLOW_SEARCH_INDEX_SEARCH_INDEX', ['SEARCH_INDEX']);
});

$migration->table('b_tasks_flow_member')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('FLOW_ID')->notNull();
	$columns->varchar('ACCESS_CODE', 100)->notNull();
	$columns->int('ENTITY_ID')->notNull();
	$columns->varchar('ENTITY_TYPE', 100)->notNull();
	$columns->char('ROLE', 2)->notNull();
	$table->addUniqueIndex('ix_flow_access', ['FLOW_ID', 'ACCESS_CODE', 'ROLE']);
	$table->addIndex('ix_access', ['ACCESS_CODE']);
	$table->addIndex('ix_role', ['ROLE']);
	$table->addIndex('ix_entity', ['ENTITY_ID', 'ENTITY_TYPE']);
});

$migration->table('b_tasks_flow_auto_created_robot')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('FLOW_ID')->notNull();
	$columns->int('STAGE_ID')->notNull();
	$columns->int('BIZ_PROC_TEMPLATE_ID')->notNull();
	$columns->varchar('STAGE_TYPE', 255)->notNull();
	$columns->varchar('ROBOT', 255)->notNull();
	$table->addUniqueIndex('ix_flow_robot', ['FLOW_ID', 'ROBOT']);
});

$migration->table('b_tasks_flow_user_option')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('FLOW_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('NAME', 255)->notNull();
	$columns->varchar('VALUE', 255)->notNull();
	$table->addUniqueIndex('ix_b_task_flow_user_option_name_value', ['FLOW_ID', 'USER_ID', 'NAME']);
});

$migration->table('b_tasks_flow_copilot_advice')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('FLOW_ID')->notNull();
	$columns->text('ADVICE');
	$columns->datetime('UPDATED_DATE');
	$table->addPrimaryKey('FLOW_ID');
});

$migration->table('b_tasks_flow_copilot_collected_data')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('FLOW_ID')->notNull();
	$columns->text('DATA');
	$columns->varchar('STATUS', 255);
	$table->addPrimaryKey('FLOW_ID');
	$table->addIndex('b_tasks_flow_copilot_collected_data_status_idx', ['STATUS']);
});

$migration->table('b_tasks_onboarding_queue')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('TYPE', 150)->notNull();
	$columns->datetime('NEXT_EXECUTION')->notNull();
	$columns->datetime('CREATED_DATE')->defaultCurrentTimestamp();
	$columns->varchar('CODE', 150)->notNull();
	$columns->datetime('PROCESSED_DATE');
	$columns->tinyInt('IS_PROCESSED')->default('0');
	$table->addIndex('ix_b_tasks_onboarding_queue_execution_processed', ['NEXT_EXECUTION', 'IS_PROCESSED']);
	$table->addIndex('ix_b_tasks_onboarding_queue_user_id_task_id_type', ['USER_ID', 'TASK_ID', 'TYPE']);
	$table->addIndex('ix_b_tasks_onboarding_queue_type', ['TYPE']);
	$table->addIndex('ix_b_tasks_onboarding_queue_task_id', ['TASK_ID']);
});

$migration->table('b_tasks_onboarding_queue_job_count')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('CODE', 150)->notNull();
	$columns->int('JOB_COUNT')->default('0');
	$table->addUniqueIndex('ix_b_tasks_onboarding_queue_job_count_code', ['CODE']);
});

$migration->table('b_tasks_deadline_user_option')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('USER_ID')->notNull();
	$columns->int('DEFAULT_DEADLINE')->default('0');
	$columns->tinyInt('IS_EXACT_DEADLINE_TIME')->default('0');
	$columns->varchar('SKIP_NOTIFICATION_PERIOD', 16)->notNull()->default('');
	$columns->datetime('SKIP_NOTIFICATION_START_DATE');
	$columns->tinyInt('CAN_CHANGE_DEADLINE')->notNull()->default('1');
	$columns->datetime('MAX_DEADLINE_CHANGE_DATE');
	$columns->int('MAX_DEADLINE_CHANGES');
	$columns->tinyInt('REQUIRE_DEADLINE_CHANGE_REASON')->notNull()->default('0');
	$table->addUniqueIndex('ix_b_tasks_deadline_user_option_user_id', ['USER_ID']);
});

$migration->table('b_tasks_task_chat')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->unsigned()->notNull();
	$columns->int('CHAT_ID')->unsigned()->notNull();
	$table->addPrimaryKeys(['TASK_ID', 'CHAT_ID']);
	$table->addIndex('task_chat_index', ['TASK_ID', 'CHAT_ID']);
	$table->addIndex('task_chat_chat_index', ['CHAT_ID', 'TASK_ID']);
});

$migration->table('b_tasks_checklist_user_option')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('USER_ID')->notNull();
	$columns->int('ITEM_ID')->notNull();
	$columns->int('OPTION_CODE')->notNull();
	$table->addUniqueIndex('b_tasks_checklist_user_option_value', ['USER_ID', 'ITEM_ID', 'OPTION_CODE']);
	$table->addIndex('b_tasks_checklist_user_option_code', ['USER_ID', 'OPTION_CODE']);
});

$migration->table('b_tasks_deadline_change_log')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->datetime('NEW_DEADLINE');
	$columns->text('REASON');
	$columns->datetime('CHANGED_AT')->defaultCurrentTimestamp();
	$table->addIndex('task_deadline_change_log', ['TASK_ID', 'USER_ID']);
});

$migration->table('b_tasks_result_message')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('RESULT_ID')->unsigned()->notNull();
	$columns->int('MESSAGE_ID')->unsigned()->notNull();
	$table->addPrimaryKeys(['RESULT_ID', 'MESSAGE_ID']);
	$table->addIndex('ix_b_tasks_result_message_message_id', ['MESSAGE_ID']);
});

$migration->table('b_tasks_template_parameter')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->int('CODE')->notNull();
	$columns->varchar('VALUE', 10);
	$table->addUniqueIndex('ix_tasks_template_parameter_unique', ['TEMPLATE_ID', 'CODE', 'VALUE']);
});

$migration->table('b_tasks_task_access_request')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->datetime('CREATED_DATE')->defaultCurrentTimestamp();
	$table->addPrimaryKeys(['TASK_ID', 'USER_ID']);
	$table->addIndex('ix_b_tasks_task_access_request_created_date', ['CREATED_DATE']);
});

$migration->table('b_tasks_viewed_absence')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('VIEWED_BY')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->int('ABSENCE_ID')->notNull();
	$columns->datetime('ABSENCE_END')->notNull();
	$table->addUniqueIndex('ix_tasks_viewed_absence_unique', ['VIEWED_BY', 'USER_ID', 'ABSENCE_ID']);
	$table->addIndex('ix_tasks_viewed_absence_end', ['ABSENCE_END']);
});

$migration->table('b_tasks_checklist_revision')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ENTITY_ID')->notNull();
	$columns->varchar('ENTITY_TYPE', 50)->notNull();
	$columns->int('REVISION')->notNull()->default('0');
	$table->addPrimaryKeys(['ENTITY_ID', 'ENTITY_TYPE']);
});

$migration->table('b_tasks_checklist_task_link')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('ITEM_ID')->notNull();
	$columns->int('TASK_ID')->notNull();
	$columns->int('SOURCE_TASK_ID')->notNull();
	$columns->int('CREATED_BY')->notNull();
	$columns->datetime('CREATED_AT')->notNull()->defaultCurrentTimestamp();
	$table->addUniqueIndex('ux_tasks_checklist_task_link_item', ['ITEM_ID']);
	$table->addUniqueIndex('ux_tasks_checklist_task_link_task', ['TASK_ID']);
	$table->addIndex('ix_tasks_checklist_task_link_source', ['SOURCE_TASK_ID']);
});

$migration->table('b_tasks_expired_soon_trigger_schedule')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TASK_ID')->notNull();
	$columns->int('TEMPLATE_ID')->notNull();
	$columns->varchar('TRIGGER_NAME', 128)->notNull();
	$columns->datetime('FIRE_AT')->notNull();
	$table->addUniqueIndex('ux_tasks_expired_soon_trigger_schedule_node', ['TASK_ID', 'TEMPLATE_ID', 'TRIGGER_NAME']);
	$table->addIndex('ix_tasks_expired_soon_trigger_schedule_fire_at', ['FIRE_AT', 'ID']);
	$table->addIndex('ix_tasks_expired_soon_trigger_schedule_node_batch', ['TEMPLATE_ID', 'TRIGGER_NAME', 'ID']);
});

$migration->table('b_tasks_recyclebin_member')->create(
	function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
		$columns = $table->addColumn();
		$columns->int('RECYCLEBIN_ID')->notNull();
		$columns->int('TASK_ID')->notNull();
		$columns->int('USER_ID')->notNull();
		$table->addPrimaryKeys(['RECYCLEBIN_ID', 'USER_ID']);
		$table->addIndex('IX_TASKS_RECYCLEBIN_MEMBER_USER_RB_TASK', ['USER_ID', 'RECYCLEBIN_ID', 'TASK_ID']);
	}
);

$migration->table('b_tasks_recyclebin_member_pending')->create(
	function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
		$columns = $table->addColumn();
		$columns->int('RECYCLEBIN_ID')->notNull();
		$table->addPrimaryKey('RECYCLEBIN_ID');
	}
);
