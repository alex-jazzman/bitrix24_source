<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

$migration->table('b_controller_group')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement(2);
	$columns->timestamp('TIMESTAMP_X')->notNull();
	$columns->varchar('NAME', 255)->notNull();
	$columns->int('UPDATE_PERIOD')->notNull()->default('-1');
	$columns->char('DISABLE_DEACTIVATED', 1)->notNull()->default('N');
	$columns->text('DESCRIPTION');
	$columns->int('MODIFIED_BY');
	$columns->datetime('DATE_CREATE')->notNull();
	$columns->int('CREATED_BY');
	$columns->text('INSTALL_INFO');
	$columns->text('UNINSTALL_INFO');
	$columns->text('INSTALL_PHP');
	$columns->text('UNINSTALL_PHP');
	$columns->int('TRIAL_PERIOD');
	$columns->int('COUNTER_UPDATE_PERIOD');
	$columns->char('CHECK_COUNTER_FREE_SPACE', 1);
	$columns->char('CHECK_COUNTER_SITES', 1);
	$columns->char('CHECK_COUNTER_USERS', 1);
	$columns->char('CHECK_COUNTER_LAST_AUTH', 1);
	$table->addPrimaryKey('ID');
});

$migration->table('b_controller_member')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->varchar('MEMBER_ID', 32)->notNull();
	$columns->varchar('SECRET_ID', 32)->notNull();
	$columns->varchar('NAME', 255)->notNull();
	$columns->varchar('URL', 255)->notNull();
	$columns->varchar('HOSTNAME', 255);
	$columns->varchar('EMAIL', 255);
	$columns->varchar('CONTACT_PERSON', 255);
	$columns->int('CONTROLLER_GROUP_ID')->notNull();
	$columns->char('DISCONNECTED', 1)->notNull()->default('N');
	$columns->char('SHARED_KERNEL', 1)->notNull()->default('N');
	$columns->char('ACTIVE', 1)->notNull()->default('Y');
	$columns->datetime('DATE_ACTIVE_FROM');
	$columns->datetime('DATE_ACTIVE_TO');
	$columns->char('SITE_ACTIVE', 1)->notNull()->default('Y');
	$columns->timestamp('TIMESTAMP_X')->notNull();
	$columns->int('MODIFIED_BY');
	$columns->datetime('DATE_CREATE')->notNull();
	$columns->int('CREATED_BY');
	$columns->datetime('IN_GROUP_FROM');
	$columns->text('NOTES');
	$columns->double('COUNTER_FREE_SPACE', 18, 2);
	$columns->int('COUNTER_SITES');
	$columns->int('COUNTER_USERS');
	$columns->datetime('COUNTER_LAST_AUTH');
	$columns->datetime('COUNTERS_UPDATED');
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('ux_cntr_memberid', ['MEMBER_ID']);
	$table->addIndex('ix_active_group', ['ACTIVE', 'CONTROLLER_GROUP_ID']);
	$table->addIndex('ix_contr_mem_name', ['NAME']);
	$table->addIndex('ix_counter_last_auth', ['COUNTER_LAST_AUTH']);
	$table->addIndex('ix_contr_mem_url', ['URL']);
	$table->addIndex('ix_member_counters', ['COUNTERS_UPDATED']);
});

$migration->table('b_controller_member_log')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('CONTROLLER_MEMBER_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->datetime('CREATED_DATE')->notNull();
	$columns->varchar('FIELD', 50)->notNull();
	$columns->text('FROM_VALUE');
	$columns->text('TO_VALUE');
	$columns->text('NOTES');
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_b_controller_member_log', ['CONTROLLER_MEMBER_ID', 'FIELD', 'CREATED_DATE']);
});

$migration->table('b_controller_task')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->timestamp('TIMESTAMP_X')->notNull();
	$columns->datetime('DATE_CREATE')->notNull();
	$columns->varchar('TASK_ID', 50)->notNull();
	$columns->int('CONTROLLER_MEMBER_ID')->notNull();
	$columns->datetime('DATE_EXECUTE');
	$columns->text('INIT_EXECUTE');
	$columns->mediumText('INIT_EXECUTE_PARAMS');
	$columns->int('INIT_CRC')->notNull()->default('0');
	$columns->int('UPDATE_PERIOD')->notNull()->default('0');
	$columns->text('RESULT_EXECUTE');
	$columns->char('STATUS', 1)->notNull()->default('N');
	$columns->int('INDEX_SALT')->notNull()->default('0');
	$columns->int('RETRY_COUNT')->notNull()->default('0');
	$columns->int('RETRY_TIMEOUT')->notNull()->default('0');
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_contr_task_exec', ['DATE_EXECUTE']);
	$table->addUniqueIndex('UX_contr_task', ['CONTROLLER_MEMBER_ID', 'TASK_ID', 'DATE_EXECUTE', 'INIT_CRC', 'INDEX_SALT']);
	$table->addIndex('ix_b_controller_task_1', ['STATUS']);
});

$migration->table('b_controller_command')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->varchar('MEMBER_ID', 32)->notNull();
	$columns->varchar('COMMAND_ID', 32)->notNull();
	$columns->datetime('DATE_INSERT')->notNull();
	$columns->text('COMMAND')->notNull();
	$columns->datetime('DATE_EXEC');
	$columns->int('TASK_ID');
	$columns->mediumText('ADD_PARAMS');
	$table->addPrimaryKey('ID');
	$table->addUniqueIndex('b_contr_comm_ux', ['MEMBER_ID', 'COMMAND_ID']);
});

$migration->table('b_controller_log')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->bigInt('ID')->notNull()->autoincrement();
	$columns->timestamp('TIMESTAMP_X')->notNull();
	$columns->int('CONTROLLER_MEMBER_ID')->notNull();
	$columns->varchar('NAME', 255)->notNull();
	$columns->longText('DESCRIPTION');
	$columns->int('TASK_ID');
	$columns->int('USER_ID');
	$columns->char('STATUS', 1)->notNull()->default('Y');
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_contr_log_member', ['CONTROLLER_MEMBER_ID']);
	$table->addIndex('IX_contr_log_task', ['TASK_ID']);
});

$migration->table('b_controller_counter')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->timestamp('TIMESTAMP_X')->notNull();
	$columns->char('COUNTER_TYPE', 1)->notNull()->default('F');
	$columns->char('COUNTER_FORMAT', 1);
	$columns->varchar('NAME', 255)->notNull();
	$columns->varchar('COMMAND_SOURCE', 4)->notNull()->default('text');
	$columns->text('COMMAND');
	$columns->varchar('COMMAND_FILE', 255);
	$table->addPrimaryKey('ID');
});

$migration->table('b_controller_counter_group')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('CONTROLLER_GROUP_ID')->notNull();
	$columns->int('CONTROLLER_COUNTER_ID')->notNull();
	$table->addUniqueIndex('ux_b_controller_counter_group_1', ['CONTROLLER_GROUP_ID', 'CONTROLLER_COUNTER_ID']);
	$table->addUniqueIndex('ux_b_controller_counter_group_2', ['CONTROLLER_COUNTER_ID', 'CONTROLLER_GROUP_ID']);
});

$migration->table('b_controller_counter_history')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('COUNTER_ID');
	$columns->timestamp('TIMESTAMP_X')->notNull();
	$columns->int('USER_ID');
	$columns->varchar('NAME', 255)->notNull();
	$columns->text('COMMAND_FROM')->notNull();
	$columns->text('COMMAND_TO')->notNull();
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_counter_id', ['COUNTER_ID']);
});

$migration->table('b_controller_counter_value')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('CONTROLLER_MEMBER_ID')->notNull();
	$columns->int('CONTROLLER_COUNTER_ID')->notNull();
	$columns->int('VALUE_INT');
	$columns->double('VALUE_FLOAT');
	$columns->datetime('VALUE_DATE');
	$columns->varchar('VALUE_STRING', 255);
	$table->addPrimaryKeys(['CONTROLLER_MEMBER_ID', 'CONTROLLER_COUNTER_ID']);
	$table->addUniqueIndex('ux_b_controller_counter_value', ['CONTROLLER_COUNTER_ID', 'CONTROLLER_MEMBER_ID']);
});

$migration->table('b_controller_group_map')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->int('CONTROLLER_GROUP_ID');
	$columns->varchar('REMOTE_GROUP_CODE', 30);
	$columns->varchar('LOCAL_GROUP_CODE', 30);
	$table->addPrimaryKey('ID');
});

$migration->table('b_controller_auth_log')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->timestamp('TIMESTAMP_X')->notNull();
	$columns->int('FROM_CONTROLLER_MEMBER_ID');
	$columns->int('TO_CONTROLLER_MEMBER_ID');
	$columns->varchar('TYPE', 50);
	$columns->char('STATUS', 1)->notNull()->default('Y');
	$columns->int('USER_ID');
	$columns->varchar('USER_NAME', 255);
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_b_controller_auth_log_0', ['TIMESTAMP_X']);
	$table->addIndex('ix_b_controller_auth_log_1', ['FROM_CONTROLLER_MEMBER_ID']);
	$table->addIndex('ix_b_controller_auth_log_2', ['TO_CONTROLLER_MEMBER_ID']);
});

$migration->table('b_controller_auth_grant')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('ID')->notNull()->autoincrement();
	$columns->timestamp('TIMESTAMP_X')->notNull();
	$columns->int('GRANTED_BY')->notNull();
	$columns->int('CONTROLLER_MEMBER_ID')->notNull();
	$columns->int('GRANTEE_USER_ID');
	$columns->int('GRANTEE_GROUP_ID');
	$columns->char('ACTIVE', 1)->notNull()->default('Y');
	$columns->varchar('SCOPE', 20)->notNull();
	$columns->datetime('DATE_START');
	$columns->datetime('DATE_END');
	$columns->varchar('NOTE', 255);
	$table->addPrimaryKey('ID');
	$table->addIndex('ix_b_controller_auth_grant_0', ['CONTROLLER_MEMBER_ID']);
});
