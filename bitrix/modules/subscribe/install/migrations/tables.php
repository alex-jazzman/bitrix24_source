<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();

$migration->table('b_list_rubric')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->char('LID', 2)->notNull();
	$columns->varchar('CODE', 100);
	$columns->varchar('NAME', 100);
	$columns->text('DESCRIPTION');
	$columns->int('SORT')->notNull()->default('100');
	$columns->char('ACTIVE', 1)->notNull()->default('Y');
	$columns->char('AUTO', 1)->notNull()->default('N');
	$columns->varchar('DAYS_OF_MONTH', 100);
	$columns->varchar('DAYS_OF_WEEK', 15);
	$columns->varchar('TIMES_OF_DAY', 255);
	$columns->varchar('TEMPLATE', 100);
	$columns->datetime('LAST_EXECUTED');
	$columns->char('VISIBLE', 1)->notNull()->default('Y');
	$columns->varchar('FROM_FIELD', 255);
});

$migration->table('b_subscription')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->datetime('DATE_INSERT')->notNull();
	$columns->datetime('DATE_UPDATE');
	$columns->int('USER_ID');
	$columns->char('ACTIVE', 1)->notNull()->default('Y');
	$columns->varchar('EMAIL', 255)->notNull();
	$columns->varchar('FORMAT', 4)->notNull()->default('text');
	$columns->varchar('CONFIRM_CODE', 8);
	$columns->char('CONFIRMED', 1)->notNull()->default('N');
	$columns->datetime('DATE_CONFIRM')->notNull();
	$table->addUniqueIndex('UK_SUBSCRIPTION_EMAIL', ['EMAIL', 'USER_ID']);
	$table->addIndex('IX_DATE_CONFIRM', ['CONFIRMED', 'DATE_CONFIRM']);
});

$migration->table('b_subscription_rubric')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('SUBSCRIPTION_ID')->notNull();
	$columns->int('LIST_RUBRIC_ID')->notNull();
	$table->addPrimaryKeys(['SUBSCRIPTION_ID', 'LIST_RUBRIC_ID']);
});

$migration->table('b_posting')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->datetime('TIMESTAMP_X')->notNull();
	$columns->char('STATUS', 1)->notNull()->default('D');
	$columns->char('VERSION', 1);
	$columns->datetime('DATE_SENT');
	$columns->mediumText('SENT_BCC');
	$columns->varchar('FROM_FIELD', 255)->notNull();
	$columns->varchar('TO_FIELD', 255);
	$columns->mediumText('BCC_FIELD');
	$columns->varchar('EMAIL_FILTER', 255);
	$columns->varchar('SUBJECT', 255)->notNull();
	$columns->varchar('BODY_TYPE', 4)->notNull()->default('text');
	$columns->mediumText('BODY')->notNull();
	$columns->char('DIRECT_SEND', 1)->notNull()->default('N');
	$columns->varchar('CHARSET', 50);
	$columns->varchar('MSG_CHARSET', 255);
	$columns->varchar('SUBSCR_FORMAT', 4);
	$columns->mediumText('ERROR_EMAIL');
	$columns->datetime('AUTO_SEND_TIME');
	$columns->mediumText('BCC_TO_SEND');
});

$migration->table('b_posting_email')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$table->addId();
	$columns = $table->addColumn();
	$columns->int('POSTING_ID')->notNull();
	$columns->char('STATUS', 1)->notNull();
	$columns->varchar('EMAIL', 255)->notNull();
	$columns->int('SUBSCRIPTION_ID');
	$columns->int('USER_ID');
	$table->addIndex('ix_posting_email_status', ['POSTING_ID', 'STATUS']);
	$table->addIndex('ix_posting_email_email', ['POSTING_ID', 'EMAIL']);
});

$migration->table('b_posting_rubric')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('POSTING_ID')->notNull();
	$columns->int('LIST_RUBRIC_ID')->notNull();
	$table->addUniqueIndex('UK_POSTING_POSTING_RUBRIC', ['POSTING_ID', 'LIST_RUBRIC_ID']);
});

$migration->table('b_posting_group')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('POSTING_ID')->notNull();
	$columns->int('GROUP_ID')->notNull();
	$table->addUniqueIndex('UK_POSTING_POSTING_GROUP', ['POSTING_ID', 'GROUP_ID']);
});

$migration->table('b_posting_file')->create(function (\Bitrix\Main\UpdateSystem\Migration\CreateTableBuilder $table) {
	$columns = $table->addColumn();
	$columns->int('POSTING_ID')->notNull();
	$columns->int('FILE_ID')->notNull();
	$table->addUniqueIndex('UK_POSTING_POSTING_FILE', ['POSTING_ID', 'FILE_ID']);
});
