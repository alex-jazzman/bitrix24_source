<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

$migration->table('b_voximplant_phone')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('PHONE_NUMBER', 20)->notNull();
	$columns->varchar('PHONE_MNEMONIC', 20);
	$table->addIndex('IX_VI_PH_1', ['USER_ID', 'PHONE_NUMBER']);
	$table->addIndex('IX_VI_PH_3', ['PHONE_NUMBER']);
	$table->addUniqueIndex('UX_VI_PH_2', ['USER_ID', 'PHONE_MNEMONIC']);
});

$migration->table('b_voximplant_statistic')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('ACCOUNT_ID');
	$columns->int('APPLICATION_ID');
	$columns->varchar('APPLICATION_NAME', 80);
	$columns->int('PORTAL_USER_ID');
	$columns->varchar('PORTAL_NUMBER', 50);
	$columns->varchar('PHONE_NUMBER', 20)->notNull();
	$columns->varchar('INCOMING', 50)->notNull()->default('1');
	// Unsigned only for parity with the live schema: the column carries the session id of the provider,
	// and a signed type here would differ from every portal already installed.
	$columns->bigInt('SESSION_ID')->unsigned();
	$columns->varchar('CALL_ID', 255)->notNull();
	$columns->varchar('EXTERNAL_CALL_ID', 64);
	$columns->varchar('CALL_CATEGORY', 20)->default('external');
	$columns->varchar('CALL_LOG', 2000);
	$columns->varchar('CALL_DIRECTION', 255);
	$columns->int('CALL_DURATION')->notNull()->default('0');
	$columns->datetime('CALL_START_DATE')->notNull();
	$columns->int('CALL_STATUS')->default('0');
	$columns->varchar('CALL_FAILED_CODE', 255);
	$columns->varchar('CALL_FAILED_REASON', 255);
	$columns->int('CALL_RECORD_ID');
	$columns->varchar('CALL_RECORD_URL', 2000);
	$columns->int('CALL_WEBDAV_ID');
	$columns->smallInt('CALL_VOTE')->default('0');
	$columns->double('COST', 11, 4)->default('0');
	$columns->varchar('COST_CURRENCY', 50);
	$columns->varchar('CRM_ENTITY_TYPE', 50);
	$columns->int('CRM_ENTITY_ID');
	$columns->int('CRM_ACTIVITY_ID');
	$columns->int('REST_APP_ID');
	$columns->varchar('REST_APP_NAME', 255);
	$columns->char('TRANSCRIPT_PENDING', 1);
	$columns->int('TRANSCRIPT_ID');
	$columns->int('REDIAL_ATTEMPT');
	$columns->text('COMMENT');
	$columns->int('RECORD_DURATION');
	$table->addIndex('IX_VI_ST_2', ['CALL_START_DATE']);
	$table->addIndex('IX_VI_ST_3', ['CALL_FAILED_CODE']);
	$table->addIndex('IX_VI_ST_4', ['CALL_CATEGORY']);
	$table->addIndex('IX_VI_ST_5', ['CALL_VOTE']);
	$table->addIndex('IX_VI_ST_6', ['CALL_ID']);
	$table->addIndex('IX_VI_ST_7', ['CALL_START_DATE', 'CALL_CATEGORY', 'CALL_DURATION', 'COST']);
	$table->addIndex('IX_VI_ST_8', ['EXTERNAL_CALL_ID']);
	$table->addIndex('IX_VI_ST_9', ['PORTAL_USER_ID', 'CALL_START_DATE']);
	$table->addIndex('IX_VI_ST_10', ['CRM_ACTIVITY_ID']);
	$table->addIndex('IX_VI_ST_11', ['CALL_RECORD_ID']);
	$table->addIndex('IX_VI_ST_12', ['CALL_WEBDAV_ID']);
	$table->addIndex('IX_VI_ST_13', ['CRM_ENTITY_ID', 'CRM_ENTITY_TYPE']);
	$table->addIndex('IX_VI_ST_14', ['SESSION_ID']);
	$table->addFulltextIndex('IXF_VI_ST_1', ['COMMENT']);
});

$migration->table('b_voximplant_statistic_index')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('STATISTIC_ID')->notNull()->autoincrement();
	$columns->mediumText('CONTENT');
	$table->addPrimaryKey('STATISTIC_ID');
	$table->addFulltextIndex('IXF_VI_STATS_1', ['CONTENT']);
});

$migration->table('b_voximplant_statistic_missed')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	// ID repeats the id of the statistic row rather than counting on its own, so no autoincrement here.
	$columns->int('ID')->notNull();
	$columns->datetime('CALL_START_DATE')->notNull();
	$columns->varchar('PHONE_NUMBER', 20)->notNull();
	$columns->int('PORTAL_USER_ID');
	$columns->int('CALLBACK_ID');
	$columns->datetime('CALLBACK_CALL_START_DATE');
	$table->addPrimaryKey('ID');
	$table->addIndex('IX_VI_ST_1', ['PHONE_NUMBER']);
	$table->addIndex('IX_VI_ST_2', ['CALLBACK_ID']);
});

$migration->table('b_voximplant_call')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('CONFIG_ID');
	$columns->int('USER_ID');
	$columns->int('PORTAL_USER_ID');
	$columns->varchar('CALL_ID', 255)->notNull();
	$columns->varchar('EXTERNAL_CALL_ID', 64);
	// Unsigned only for parity with the live schema, as in b_voximplant_statistic.
	$columns->bigInt('SESSION_ID')->unsigned();
	$columns->varchar('INCOMING', 50);
	$columns->varchar('CALLER_ID', 255);
	$columns->varchar('STATUS', 50);
	$columns->char('CRM', 1)->notNull()->default('Y');
	$columns->int('CRM_ACTIVITY_ID');
	$columns->int('CRM_CALL_LIST');
	$columns->text('CRM_BINDINGS');
	$columns->varchar('ACCESS_URL', 255);
	$columns->datetime('DATE_CREATE');
	$columns->int('REST_APP_ID');
	$columns->int('EXTERNAL_LINE_ID');
	$columns->varchar('PORTAL_NUMBER', 255);
	$columns->varchar('STAGE', 50);
	$columns->int('IVR_ACTION_ID');
	$columns->int('QUEUE_ID');
	$columns->text('QUEUE_HISTORY');
	$columns->text('CALLBACK_PARAMETERS');
	$columns->text('COMMENT');
	$columns->char('WORKTIME_SKIPPED', 1)->notNull()->default('N');
	$columns->text('SIP_HEADERS');
	$columns->varchar('GATHERED_DIGITS', 15);
	$columns->varchar('PARENT_CALL_ID', 255);
	$columns->datetime('LAST_PING');
	$columns->text('EXECUTION_GRAPH');
	$table->addIndex('IX_VI_I_1', ['CALL_ID']);
	$table->addIndex('IX_VI_I_2', ['DATE_CREATE', 'STATUS']);
	$table->addIndex('IX_VI_I_3', ['SESSION_ID']);
	$table->addIndex('IX_VI_I_4', ['PARENT_CALL_ID']);
	$table->addIndex('IX_VI_I_5', ['EXTERNAL_CALL_ID']);
	$table->addIndex('IX_VI_I_6', ['STATUS', 'LAST_PING']);
});

$migration->table('b_voximplant_call_user')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->varchar('CALL_ID', 255)->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('ROLE', 50);
	$columns->varchar('STATUS', 50);
	$columns->varchar('DEVICE', 50);
	$columns->datetime('INSERTED');
	$table->addPrimaryKeys(['CALL_ID', 'USER_ID']);
	// PostgreSQL ignores the prefix length and indexes the whole column, which is what its own set does today.
	$table->addIndex('IX_VI_CALL_USER_2', [
		new \Bitrix\Main\DB\Ddl\IndexColumn('CALL_ID', 100),
		'USER_ID',
		'ROLE',
		'STATUS',
	]);
});

$migration->table('b_voximplant_call_crm_entity')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->varchar('CALL_ID', 255)->notNull();
	$columns->varchar('ENTITY_TYPE', 50)->notNull();
	$columns->int('ENTITY_ID')->notNull();
	$columns->char('IS_PRIMARY', 1)->notNull()->default('N');
	$columns->char('IS_CREATED', 1)->notNull()->default('N');
	$table->addPrimaryKeys(['CALL_ID', 'ENTITY_TYPE', 'ENTITY_ID']);
	$table->addIndex('IX_VI_CALL_CRM_1', ['ENTITY_ID', 'ENTITY_TYPE']);
});

$migration->table('b_voximplant_callhistory_ack')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('CALL_ID', 255)->notNull();
	$columns->datetime('APPLIED_AT')->notNull();
	$table->addUniqueIndex('UX_VCHA_CALL_ID', ['CALL_ID']);
});

$migration->table('b_voximplant_sip')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('APP_ID', 128);
	$columns->int('CONFIG_ID')->notNull();
	$columns->varchar('TYPE', 255)->default('office');
	$columns->int('REG_ID')->default('0');
	$columns->varchar('SERVER', 255);
	$columns->varchar('LOGIN', 255);
	$columns->varchar('PASSWORD', 255);
	$columns->varchar('INCOMING_SERVER', 255);
	$columns->varchar('INCOMING_LOGIN', 255);
	$columns->varchar('INCOMING_PASSWORD', 255);
	$columns->varchar('AUTH_USER', 255);
	$columns->varchar('OUTBOUND_PROXY', 255);
	$columns->char('DETECT_LINE_NUMBER', 1)->notNull()->default('N');
	$columns->varchar('LINE_DETECT_HEADER_ORDER', 32)->notNull()->default('diversion;to');
	$columns->int('REGISTRATION_STATUS_CODE');
	$columns->text('REGISTRATION_ERROR_MESSAGE');
	$table->addIndex('IX_VI_SIP_1', ['CONFIG_ID']);
	$table->addIndex('IX_VI_SIP_2', ['APP_ID']);
});

$migration->table('b_voximplant_external_line')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('TYPE', 16)->notNull()->default('rest-app');
	$columns->varchar('NUMBER', 50)->notNull();
	$columns->varchar('NORMALIZED_NUMBER', 50)->notNull();
	$columns->varchar('NAME', 255);
	$columns->int('REST_APP_ID');
	$columns->int('SIP_ID');
	$columns->char('IS_MANUAL', 1)->notNull()->default('N');
	$columns->char('CRM_AUTO_CREATE', 1)->notNull()->default('Y');
	$columns->datetime('DATE_CREATE');
	$columns->datetime('DATE_LAST_USED');
	$table->addUniqueIndex('IX_VI_EXTERNAL_LINE_1', ['REST_APP_ID', 'NUMBER']);
	$table->addUniqueIndex('IX_VI_EXTERNAL_LINE_2', ['SIP_ID', 'NORMALIZED_NUMBER', 'TYPE']);
	$table->addIndex('IX_VI_EXTERNAL_LINE_3', ['TYPE', 'REST_APP_ID', 'DATE_LAST_USED']);
});

$migration->table('b_voximplant_number')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('NUMBER', 50)->notNull();
	$columns->varchar('NAME', 255);
	$columns->varchar('COUNTRY_CODE', 50);
	$columns->char('VERIFIED', 1)->default('Y');
	$columns->datetime('DATE_CREATE');
	$columns->int('SUBSCRIPTION_ID');
	$columns->int('CONFIG_ID');
	$columns->char('TO_DELETE', 1)->default('N');
	$columns->datetime('DATE_DELETE');
	$table->addUniqueIndex('IX_VI_NUMBER_1', ['NUMBER']);
	$table->addIndex('IX_VI_NUMBER_2', ['CONFIG_ID']);
	$table->addIndex('IX_VI_NUMBER_3', ['TO_DELETE', 'DATE_DELETE']);
});

$migration->table('b_voximplant_caller_id')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('NUMBER', 50)->notNull();
	$columns->char('VERIFIED', 1)->default('N');
	$columns->datetime('DATE_CREATE');
	$columns->date('VERIFIED_UNTIL');
	$columns->int('CONFIG_ID');
	$table->addUniqueIndex('IX_VI_CALLER_ID_1', ['NUMBER']);
	$table->addIndex('IX_VI_CALLER_ID_2', ['CONFIG_ID']);
});

$migration->table('b_voximplant_config')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('PORTAL_MODE', 50);
	$columns->varchar('SEARCH_ID', 255);
	$columns->varchar('PHONE_NAME', 255);
	$columns->varchar('PHONE_COUNTRY_CODE', 50);
	$columns->char('PHONE_VERIFIED', 1)->default('Y');
	$columns->char('CRM', 1)->notNull()->default('Y');
	$columns->varchar('CRM_RULE', 50);
	$columns->varchar('CRM_CREATE', 50)->default('none');
	$columns->varchar('CRM_CREATE_CALL_TYPE', 30)->default('all');
	$columns->varchar('CRM_SOURCE', 50)->default('CALL');
	$columns->char('CRM_FORWARD', 1)->notNull()->default('Y');
	$columns->char('CRM_TRANSFER_CHANGE', 1)->default('N');
	$columns->char('IVR', 1)->notNull()->default('N');
	$columns->int('QUEUE_ID');
	$columns->int('IVR_ID');
	$columns->char('DIRECT_CODE', 1)->notNull()->default('Y');
	$columns->varchar('DIRECT_CODE_RULE', 50);
	$columns->varchar('DTMF_TYPE', 20);
	$columns->char('RECORDING', 1)->notNull()->default('Y');
	$columns->char('RECORDING_NOTICE', 1)->default('N');
	$columns->smallInt('RECORDING_TIME')->default('0');
	$columns->char('RECORDING_STEREO', 1)->default('N');
	$columns->char('VOTE', 1)->default('N');
	$columns->varchar('FORWARD_LINE', 255)->default('default');
	$columns->char('TIMEMAN', 1)->notNull()->default('N');
	$columns->char('VOICEMAIL', 1)->notNull()->default('Y');
	$columns->char('MELODY_LANG', 2)->notNull()->default('EN');
	$columns->int('MELODY_WELCOME');
	$columns->char('MELODY_WELCOME_ENABLE', 1)->notNull()->default('Y');
	$columns->int('MELODY_VOICEMAIL');
	$columns->int('MELODY_WAIT');
	$columns->int('MELODY_ENQUEUE');
	$columns->int('MELODY_HOLD');
	$columns->int('MELODY_RECORDING');
	$columns->int('MELODY_VOTE');
	$columns->int('MELODY_VOTE_END');
	$columns->char('WORKTIME_ENABLE', 1)->default('N');
	$columns->varchar('WORKTIME_FROM', 5);
	$columns->varchar('WORKTIME_TO', 5);
	$columns->varchar('WORKTIME_TIMEZONE', 50);
	$columns->varchar('WORKTIME_HOLIDAYS', 2000);
	$columns->varchar('WORKTIME_DAYOFF', 20);
	$columns->varchar('WORKTIME_DAYOFF_RULE', 50)->default('voicemail');
	$columns->varchar('WORKTIME_DAYOFF_NUMBER', 20);
	$columns->int('WORKTIME_DAYOFF_MELODY');
	$columns->int('WAIT_CRM')->notNull()->default('30');
	$columns->int('WAIT_DIRECT')->notNull()->default('30');
	$columns->char('USE_SIP_TO', 1)->default('N');
	$columns->char('TRANSCRIBE', 1)->default('N');
	$columns->char('TRANSCRIBE_LANG', 15);
	$columns->varchar('TRANSCRIBE_PROVIDER', 25);
	$columns->char('CALLBACK_REDIAL', 1)->default('N');
	$columns->int('CALLBACK_REDIAL_ATTEMPTS');
	$columns->int('CALLBACK_REDIAL_PERIOD');
	$columns->char('LINE_PREFIX', 10);
	$columns->char('CAN_BE_SELECTED', 1)->default('N');
	$columns->varchar('BACKUP_NUMBER', 255);
	$columns->varchar('BACKUP_LINE', 255);
	$columns->char('REDIRECT_WITH_CLIENT_NUMBER', 1)->default('N');
	$table->addIndex('IX_VI_PC_1', ['SEARCH_ID']);
	$table->addIndex('IX_VI_PC_2', ['PORTAL_MODE']);
});

$migration->table('b_voximplant_line_access')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('CONFIG_ID');
	$columns->varchar('LINE_SEARCH_ID', 255);
	$columns->varchar('ACCESS_CODE', 100)->notNull();
});

$migration->table('b_voximplant_queue')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('NAME', 255);
	$columns->varchar('TYPE', 50)->default('evenly');
	$columns->smallInt('WAIT_TIME')->default('0');
	$columns->varchar('NO_ANSWER_RULE', 50)->default('voicemail');
	$columns->int('NEXT_QUEUE_ID');
	$columns->varchar('FORWARD_NUMBER', 20);
	$columns->varchar('PHONE_NUMBER', 20);
	$columns->char('ALLOW_INTERCEPT', 1)->notNull()->default('N');
});

$migration->table('b_voximplant_queue_user')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('QUEUE_ID')->notNull();
	$columns->int('USER_ID')->notNull();
	$columns->varchar('STATUS', 50);
	$columns->datetime('LAST_ACTIVITY_DATE');
	$table->addIndex('IX_VI_PQ_1', ['USER_ID']);
});

$migration->table('b_voximplant_blacklist')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('PHONE_NUMBER', 20);
	$columns->varchar('NUMBER_STRIPPED', 20);
	$columns->varchar('NUMBER_E164', 20);
	$columns->datetime('INSERTED');
	$table->addIndex('IX_VI_BL_1', ['PHONE_NUMBER']);
	$table->addIndex('IX_VI_BL_2', ['NUMBER_E164']);
	$table->addIndex('IX_VI_BL_3', ['NUMBER_STRIPPED']);
});

$migration->table('b_voximplant_role')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('NAME', 255)->notNull();
});

$migration->table('b_voximplant_role_permission')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('ROLE_ID')->notNull();
	$columns->varchar('ENTITY', 50)->notNull();
	$columns->varchar('ACTION', 50)->notNull();
	$columns->char('PERMISSION', 1);
	$table->addIndex('IX_VOX_PERM_ROLE_ID', ['ROLE_ID']);
});

$migration->table('b_voximplant_role_access')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('ROLE_ID')->notNull();
	$columns->varchar('ACCESS_CODE', 100)->notNull();
	$table->addIndex('IX_VOX_ACCESS_ROLE_ID', ['ROLE_ID']);
});

$migration->table('b_voximplant_ivr')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('NAME', 255)->notNull();
	$columns->int('FIRST_ITEM_ID');
});

$migration->table('b_voximplant_ivr_item')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->varchar('CODE', 50);
	$columns->int('IVR_ID');
	$columns->varchar('NAME', 255);
	$columns->varchar('TYPE', 10)->notNull()->default('message');
	$columns->varchar('URL', 2000);
	$columns->text('MESSAGE');
	$columns->int('FILE_ID');
	$columns->int('TIMEOUT')->notNull()->default('15');
	$columns->varchar('TIMEOUT_ACTION', 255)->notNull()->default('exit');
	$columns->varchar('TTS_VOICE', 50);
	$columns->varchar('TTS_SPEED', 20);
	$columns->varchar('TTS_VOLUME', 20);
	$table->addUniqueIndex('ux_voximplant_ivr_item', ['IVR_ID', 'CODE']);
});

$migration->table('b_voximplant_ivr_action')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('ITEM_ID')->notNull();
	$columns->char('DIGIT', 1);
	$columns->varchar('ACTION', 255)->notNull();
	$columns->text('PARAMETERS');
	$columns->text('LEAD_FIELDS');
});

$migration->table('b_voximplant_transcript')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	// Unsigned only for parity with the live schema, as in b_voximplant_statistic.
	$columns->bigInt('SESSION_ID')->unsigned();
	$columns->varchar('CALL_ID', 255);
	$columns->varchar('URL', 255);
	$columns->text('CONTENT');
	$columns->double('COST', 11, 4)->default('0');
	$columns->varchar('COST_CURRENCY', 50);
	$table->addIndex('IX_VOX_TRANS_1', ['SESSION_ID']);
	$table->addIndex('IX_VOX_TRANS_2', ['CALL_ID']);
});

$migration->table('b_voximplant_transcript_line')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('TRANSCRIPT_ID')->notNull();
	$columns->varchar('SIDE', 10)->notNull();
	$columns->int('START_TIME')->notNull();
	$columns->int('STOP_TIME')->notNull();
	$columns->text('MESSAGE');
	$table->addIndex('IX_VOX_TRANS_LINE_1', ['TRANSCRIPT_ID']);
	$table->addFulltextIndex('IXF_VI_TRANSCRIPT_LINE_1', ['MESSAGE']);
});
