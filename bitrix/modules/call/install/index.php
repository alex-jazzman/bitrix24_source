<?php

if (class_exists('call'))
{
	return;
}

use Bitrix\Main\Localization\Loc;
use Bitrix\Call\EventHandler;
use Bitrix\Call\Integration;

class call extends \CModule
{
	public $MODULE_ID = 'call';

	private const EVENTS = [
		'call' => [
			'onCallAiTask' => [[Integration\AI\EventService::class, 'onCallAiTaskStart']],
			'onCallAiOutcome' => [[Integration\AI\EventService::class, 'onCallAiTaskComplete']],
			'onCallAiFailed' => [[Integration\AI\EventService::class, 'onCallAiTaskFailed']],
			'onCallFinished' => [
				[Integration\AI\EventService::class, 'onCallFinished'],
				[EventHandler::class, 'onCallFinished'],
			],
		],
		'im' => [
			'OnChatUserDelete' => [[EventHandler::class, 'onChatUserLeave']],
			'OnChatUserAdd' => [[EventHandler::class, 'onChatUserAdd']],
			'OnAfterChatDelete' => [[EventHandler::class, 'onAfterChatDelete']],
			'OnCallUserStateChange' => [[EventHandler::class, 'onCallUserStateChange']],
			'OnChangeUserRoles' => [[EventHandler::class, 'onChangeUserRoles']],
		],
		'mobileapp' => [
			// The application-wide data container: the only road by which the portal option reaches screens
			// outside the calls component, the call log among them.
			'onBuildEnvVariable' => [
				[Integration\Mobileapp\EventHandler\OnBuildEnvVariable::class, 'handle'],
			],
		],
		'pull' => [
			'onGetMobileCounterTypes' => [[\Bitrix\Call\Counter::class, 'onGetMobileCounterTypes']],
			'onGetMobileCounter' => [[\Bitrix\Call\Counter::class, 'onGetMobileCounter']],
		],
		'ai' => [
			'onQueueJobExecute' => [[Integration\AI\CallAIService::class, 'onQueueTaskExecute']],
			'onQueueJobFail' => [[Integration\AI\CallAIService::class, 'onQueueTaskFail']],
			'onTuningLoad' => [[Integration\AI\CallAISettings::class, 'onTuningLoad']],
		],
		'voximplant' => [
			'OnAfterStatisticAdd' => [[Integration\Voximplant\EventHandler::class, 'onAfterStatisticAdd']],
			'onConferenceFinished' => [[\Bitrix\Call\Call::class, 'onVoximplantConferenceFinished']]
		],
		'bitrix24' => [
			'onDomainChange' => [[EventHandler::class, 'onPortalDomainChange']],
		],
		'rest' => [
			'onRestCheckAuth' => [[\Bitrix\Call\Rest\Auth::class, 'onRestCheckAuth']],
			'OnRestServiceBuildDescription' => [[\Bitrix\Call\Rest\Handler::class, 'onRestServiceBuildDescription']],
		],
		'main' => [
			'OnAfterSetOption_~controller_group_name' => [[EventHandler::class, 'onControllerGroupNameChange']],
		],
	];

	/**
	 * The steppers of the im -> call migration by the cursor each one keeps, with the last step of the cursor as
	 * \Bitrix\Call\Update\MigrationState counts it. Spelled out rather than asked of MigrationState: the classes
	 * of the module do not load in the installer, and ::class loads nothing.
	 */
	private const IM_CALL_MIGRATION_STEPPERS = [
		'call_db_migrated' => [\Bitrix\Call\Update\ImCallMigration::class, 5],
		'userlogs_call_db_migrated' => [\Bitrix\Call\Update\UserlogCallMigration::class, 1],
	];

	public function __construct()
	{
		$arModuleVersion = [];

		include(__DIR__.'/version.php');

		if (is_array($arModuleVersion) && array_key_exists('VERSION', $arModuleVersion))
		{
			$this->MODULE_VERSION = $arModuleVersion['VERSION'];
			$this->MODULE_VERSION_DATE = $arModuleVersion['VERSION_DATE'];
		}

		$this->MODULE_NAME = Loc::getMessage('CALL_MODULE_NAME');
		$this->MODULE_DESCRIPTION = Loc::getMessage('CALL_MODULE_DESCRIPTION');
	}

	public function doInstall()
	{
		global $APPLICATION;
		$this->installFiles();
		$this->installDB();

		$APPLICATION->includeAdminFile(
			Loc::getMessage('CALL_INSTALL_TITLE'),
			$_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/call/install/step1.php'
		);
	}

	public function installDB()
	{
		global $APPLICATION;

		// Asked before the declarations run: a table of calls that is there already was kept by an uninstall of an
		// earlier install, and with it the im -> call migration of that install, over or not.
		$tablesKeptByEarlierInstall = \Bitrix\Main\Application::getConnection()->isTableExists('b_call_session');

		// The schema steps go ahead of the declarations: on PostgreSQL create() over a kept table still renders each
		// declared index the table lacks, and the index of the side of the journal and the owner index of the search
		// table name the columns only these steps add. A failed step fails the install as a failed declaration does:
		// the code of this version reads the column of the side on every event of the journal and in every list of
		// it, and writes the owner into every row of the search table.
		$schemaResult = $this->installJournalSchema();
		if (!$schemaResult->isSuccess())
		{
			$APPLICATION->throwException(implode('', $schemaResult->getErrorMessages()));

			return false;
		}

		$searchSchemaResult = $this->installSearchSchema();
		if (!$searchSchemaResult->isSuccess())
		{
			$APPLICATION->throwException(implode('', $searchSchemaResult->getErrorMessages()));

			return false;
		}

		// Intentional: install now fails on fulltext index errors too. The legacy install_ft.sql
		// batch swallowed them; the only newly fatal case is a storage engine without FULLTEXT,
		// which is already below the platform minimum.
		$migrationResult = $this->installMigrations();
		if (!$migrationResult->isSuccess())
		{
			$APPLICATION->throwException(implode('', $migrationResult->getErrorMessages()));
			return false;
		}

		\Bitrix\Main\ModuleManager::registerModule('call');

		$this->installImCallMigration($tablesKeptByEarlierInstall);

		$this->installJournalDirectionPass();
		$this->installSearchOwnerPass();

		if (\Bitrix\Main\ORM\Fields\CryptoField::cryptoAvailable())
		{
			\Bitrix\Main\ORM\Data\DataManager::enableCrypto('PASSWORD', 'b_call_conference');
		}

		$this->installEventHandlers();
		$this->installAgents();
		$this->installTemplateRules();

		return true;
	}

	/**
	 * Settles the im -> call migration for this install. A fresh install has nothing to migrate. An install over
	 * the tables an uninstall kept finds the data and the cursors of the earlier install, while the uninstall took
	 * the agents of the steppers away: the stepper of a cursor short of its last step is attached again and
	 * resumes from that cursor. Without b_im_call, the source of both steppers, there is nothing to migrate either,
	 * and a cursor short of its last step is raised to it, as update 26.1000.0 does: a stepper bound there would
	 * fail on the missing table.
	 *
	 * A cursor the portal holds is otherwise left alone: set to the end here, it would drop a migration stopped
	 * halfway for good, and the pass of the journal would take it for over.
	 *
	 * @param bool $tablesKeptByEarlierInstall whether the table of calls was there before this install
	 * @param bool|null $legacyCallsExist whether the portal holds b_im_call; the database is asked unless an
	 *     answer is handed in
	 */
	public function installImCallMigration(bool $tablesKeptByEarlierInstall, ?bool $legacyCallsExist = null): void
	{
		if (!$tablesKeptByEarlierInstall)
		{
			// Each cursor set to its last step or above: a fresh install has nothing to migrate, and this keeps
			// both steppers idle if either one ever gets bound to a new portal.
			\Bitrix\Main\Config\Option::set('call', 'call_db_migrated', 6);
			\Bitrix\Main\Config\Option::set('call', 'userlogs_call_db_migrated', 1);

			return;
		}

		foreach (self::IM_CALL_MIGRATION_STEPPERS as $cursor => [$stepper, $lastStep])
		{
			if ((int)\Bitrix\Main\Config\Option::get('call', $cursor, 0) >= $lastStep)
			{
				continue;
			}

			$legacyCallsExist ??= \Bitrix\Main\Application::getConnection()->isTableExists('b_im_call');
			if ($legacyCallsExist)
			{
				// The delay Migration\Stepper gives a stepper attached on a module install.
				\Bitrix\Main\Update\Stepper::bindClass($stepper, 'call', 60);
			}
			else
			{
				\Bitrix\Main\Config\Option::set('call', $cursor, $lastStep);
			}
		}
	}

	/**
	 * Attaches the pass that gives a side to the journal rows collected before the journal kept one, unless
	 * its option says the journal is filled. A fresh install has declared it filled in
	 * install/migrations/tables.php by now. A reinstall over the tables an uninstall kept finds the pending
	 * state of the earlier install instead, while the uninstall took the agent of the pass away.
	 *
	 * The option and its state are spelled out as in tables.php: the module is registered here but not
	 * included, so its classes do not load, and ::class loads nothing. Binding a pass that is bound already
	 * adds no second agent, and a pass stopped halfway resumes from the state it saved.
	 */
	public function installJournalDirectionPass(): void
	{
		if (\Bitrix\Main\Config\Option::get('call', 'call_userlog_direction_filled') === 'Y')
		{
			return;
		}

		// The delay Migration\Stepper gives a pass attached on a module install.
		\Bitrix\Main\Update\Stepper::bindClass(
			\Bitrix\Call\Update\CallUserLogDirectionBackfill::class,
			'call',
			60
		);
	}

	/**
	 * Attaches the pass that gives an owner to the rows of the search table indexed before the table kept one,
	 * unless its option says the table is filled. A fresh install has declared it filled in
	 * install/migrations/tables.php by now; a reinstall over the table an uninstall kept finds the state the earlier
	 * install left, while the uninstall took the agent of the pass away. Spelled out and bound the way
	 * installJournalDirectionPass() is, for the same reasons.
	 */
	public function installSearchOwnerPass(): void
	{
		if (\Bitrix\Main\Config\Option::get('call', 'call_userlog_index_owner_filled') === 'Y')
		{
			return;
		}

		// The delay Migration\Stepper gives a pass attached on a module install.
		\Bitrix\Main\Update\Stepper::bindClass(
			\Bitrix\Call\Update\CallUserLogOwnerBackfill::class,
			'call',
			60
		);
	}

	/**
	 * Brings a journal an uninstall kept to the schema of update 26.1100.0: create() in
	 * install/migrations/tables.php does not look into a table that is there already. The step declares what that
	 * update declares for the journal and nothing else of it: the column of the side, the index of the side
	 * IX_CALL_USERLOG_DIRECTION_USER_TIME, the index of the status in the order of the journal
	 * IX_CALL_USERLOG_STATUS_USER_TIME, and the drop of IX_USER_STATUS, whose place the latter takes, under the name
	 * the dialect gave it.
	 *
	 * It runs whenever the journal is there, the column or not: an earlier build of the update left the journal with
	 * the column and without the indexes. The platform leaves out what the journal already holds - the column by its
	 * name, an index by its columns under any name - and skips the drop of an index that is gone, so a journal with
	 * the whole schema gets no statement. Both indexes in the order of earlier builds, led by the user, were never
	 * released and are left as the update leaves them.
	 *
	 * Only the column is asked about again afterwards: the code of this version reads it on every event of the
	 * journal. Without an index the code is right, only slower, so an index the journal did not take leaves the
	 * step successful, and on MySQL the site checker builds it from tables.php.
	 *
	 * It runs before the declarations: on PostgreSQL create() over a kept journal renders no column but each declared
	 * index the journal lacks, and IX_CALL_USERLOG_DIRECTION_USER_TIME would name a column the journal does not have
	 * yet. A fresh install has no journal to bring, and the declarations create it with the whole schema.
	 *
	 * It runs before the pass is attached {@see installJournalDirectionPass()}, so that the pass does not wait for the
	 * column; the pass keeps that wait all the same {@see \Bitrix\Call\Update\CallUserLogDirectionBackfill}.
	 *
	 * @param \Bitrix\Main\UpdateSystem\Migration|null $migration the migration to alter the journal with; one that
	 *     alters the live schema is built unless it is handed in {@see self::tableAlteringMigration()}
	 */
	public function installJournalSchema(?\Bitrix\Main\UpdateSystem\Migration $migration = null): \Bitrix\Main\Result
	{
		$result = new \Bitrix\Main\Result();

		$migration ??= $this->tableAlteringMigration();
		$schema = $migration->context();
		if (!$schema->tableExists('b_call_userlog'))
		{
			return $result;
		}

		// The name update 25.1400.0 and the normalisation of tables.php gave the old index on PostgreSQL.
		$oldStatusIndex = $schema->isPostgreSql() ? 'ix_b_call_userlog_user_status' : 'IX_USER_STATUS';
		try
		{
			$migration->table('b_call_userlog')->alter(
				static function (
					\Bitrix\Main\UpdateSystem\Migration\AlterTableBuilder $table,
				) use ($oldStatusIndex): void {
					$table->addColumn()->varchar('DIRECTION', 16);
					$table->addIndex(
						'IX_CALL_USERLOG_DIRECTION_USER_TIME',
						['DIRECTION', 'USER_ID', 'STATUS_TIME', 'ID'],
					);
					$table->addIndex(
						'IX_CALL_USERLOG_STATUS_USER_TIME',
						['STATUS', 'USER_ID', 'STATUS_TIME', 'ID'],
					);
					$table->dropIndex($oldStatusIndex, ['USER_ID', 'STATUS']);
				},
			);
		}
		catch (\Bitrix\Main\UpdateSystem\Migration\Exception $exception)
		{
			return $result->addError(new \Bitrix\Main\Error($exception->getMessage(), $exception->getCode()));
		}

		// Asked again rather than taken for done: where the updater of the kernel is loaded, the platform hands a
		// failed query to it instead of throwing {@see \Bitrix\Main\UpdateSystem\Migration\Table::executeQuery()}.
		if (!$schema->columnExists('b_call_userlog', 'DIRECTION'))
		{
			$result->addError(new \Bitrix\Main\Error('The column DIRECTION could not be added to b_call_userlog'));
		}

		return $result;
	}

	/**
	 * Brings the tables the search of the journal reads, kept by an uninstall, to the schema of update 26.1100.0:
	 * create() in install/migrations/tables.php does not look into a table that is there already. The step declares
	 * what that update declares for the search and nothing else of it: the owner of a row of b_call_userlog_index -
	 * the column USER_ID and IX_CALL_USERLOG_INDEX_USER (USER_ID, USERLOG_ID) - and IX_CALL_USER_USER_CALL
	 * (USER_ID, CALL_ID), the mirror of the primary key of b_call_user, by which the search by a participant finds
	 * the calls of people.
	 *
	 * The platform leaves out a column the table already has by its name and an index by its columns under any name,
	 * so tables with the whole schema get no statement. A query the database refuses fails the step, and so does an
	 * owner column the search table did not take: the write path of the index names the owner of every row, and a
	 * table without the column would refuse each of them. An index a table did not take does not - the code of this
	 * version is right without it, only slower, and on MySQL the site checker builds it from tables.php.
	 *
	 * It runs before the declarations, right after the step of the journal and for the same reason: on PostgreSQL
	 * create() over a kept table renders no column but each declared index the table lacks, and
	 * IX_CALL_USERLOG_INDEX_USER would name a column the table does not have yet. A fresh install has no table to
	 * bring, and the declarations create both with the whole schema.
	 *
	 * @param \Bitrix\Main\UpdateSystem\Migration|null $migration the migration to alter the tables with; one that
	 *     alters the live schema is built unless it is handed in {@see self::tableAlteringMigration()}
	 */
	public function installSearchSchema(?\Bitrix\Main\UpdateSystem\Migration $migration = null): \Bitrix\Main\Result
	{
		$result = new \Bitrix\Main\Result();

		$migration ??= $this->tableAlteringMigration();
		$schema = $migration->context();
		$searchTableKept = $schema->tableExists('b_call_userlog_index');
		try
		{
			if ($searchTableKept)
			{
				$migration->table('b_call_userlog_index')->alter(
					static function (\Bitrix\Main\UpdateSystem\Migration\AlterTableBuilder $table): void {
						$table->addColumn()->int('USER_ID');
						$table->addIndex('IX_CALL_USERLOG_INDEX_USER', ['USER_ID', 'USERLOG_ID']);
					},
				);
			}
			if ($schema->tableExists('b_call_user'))
			{
				$migration->table('b_call_user')->alter(
					static function (\Bitrix\Main\UpdateSystem\Migration\AlterTableBuilder $table): void {
						$table->addIndex('IX_CALL_USER_USER_CALL', ['USER_ID', 'CALL_ID']);
					},
				);
			}
		}
		catch (\Bitrix\Main\UpdateSystem\Migration\Exception $exception)
		{
			return $result->addError(new \Bitrix\Main\Error($exception->getMessage(), $exception->getCode()));
		}

		// Asked again rather than taken for done, as the step of the journal asks about its column.
		if ($searchTableKept && !$schema->columnExists('b_call_userlog_index', 'USER_ID'))
		{
			$result->addError(
				new \Bitrix\Main\Error('The column USER_ID could not be added to b_call_userlog_index'),
			);
		}

		return $result;
	}

	/**
	 * A migration that alters the tables the portal holds, which the one of installMigrations() does not do: its
	 * mode, ModuleInstall, only builds tables and leaves Table::alter() a no-op. DdlOnly runs the DDL of a
	 * declaration and leaves the options, agents and events of the module alone. The registry of migrations keys it
	 * apart from the ModuleInstall one of the same installer, which it would otherwise hand back.
	 */
	private function tableAlteringMigration(): \Bitrix\Main\UpdateSystem\Migration
	{
		$config = new \Bitrix\Main\UpdateSystem\Migration\Config(
			$this->MODULE_ID,
			getLocalPath('modules/' . $this->MODULE_ID) . '/install/index.php',
			false,
			false,
		);
		$config->setDatabaseUpdateMode(\Bitrix\Main\UpdateSystem\Migration\DatabaseUpdateMode::DdlOnly);

		try
		{
			\Bitrix\Main\UpdateSystem\Migration\ConfigFactory::setDefaultConfig($config);
			$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();
		}
		finally
		{
			\Bitrix\Main\UpdateSystem\Migration\ConfigFactory::clearDefaultConfig();
		}
		$this->configureMigrationContext($migration->context());

		return $migration;
	}

	public function installFiles()
	{
		\CopyDirFiles($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/call/install/js', $_SERVER['DOCUMENT_ROOT'].'/bitrix/js', true, true);
		\CopyDirFiles($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/call/install/components', $_SERVER['DOCUMENT_ROOT'].'/bitrix/components', true, true);
		\CopyDirFiles($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/call/install/images', $_SERVER['DOCUMENT_ROOT'].'/bitrix/images', true, true);
		\CopyDirFiles($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/call/install/templates', $_SERVER['DOCUMENT_ROOT'].'/bitrix/templates', true, true);
		\CopyDirFiles($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/call/install/activities', $_SERVER['DOCUMENT_ROOT'].'/bitrix/activities', true, true);

		if (
			!\Bitrix\Main\ModuleManager::isModuleInstalled('bitrix24')
			&& \Bitrix\Main\ModuleManager::isModuleInstalled('intranet')
		)
		{
			$defaultSiteId = \CSite::GetDefSite();
			if ($defaultSiteId)
			{
				$site = \Bitrix\Main\SiteTable::getRow(["filter" => ["=LID" => $defaultSiteId]]);
				$docRoot = $site["DOC_ROOT"];
				if (!empty($docRoot))
				{
					$docRoot = \Bitrix\Main\IO\Path::normalize($docRoot);
				}
				else
				{
					$docRoot = $_SERVER['DOCUMENT_ROOT'];
				}
				if (!is_link($docRoot . "/urlrewrite.php"))
				{
					\Bitrix\Main\UrlRewriter::add(
						$defaultSiteId,
						[
							'CONDITION' => '#^/call/detail/([0-9]+)#',
							'RULE' => "callId=\$1",
							'PATH' => '/call/index.php',
							'ID' => 'bitrix:call',
						]
					);
					\Bitrix\Main\UrlRewriter::add(
						$defaultSiteId,
						[
							"CONDITION" => "#^/video/([\\.\\-0-9a-zA-Z]+)(/?)([^/]*)#",
							"RULE" => "alias=\$1&videoconf",
							"PATH" => "/conference/videoconf.php",
							"ID" => "bitrix:conference",
						]
					);
				}
			}
			if (\Bitrix\Main\Loader::includeModule('extranet'))
			{
				$extranetSiteId = \CExtranet::GetExtranetSiteID();
				if ($extranetSiteId)
				{
					$extranetSite = \Bitrix\Main\SiteTable::getRow(["filter" => ["=LID" => $extranetSiteId]]);
					$extranetDocRoot = $extranetSite["DOC_ROOT"];
					if (!empty($extranetDocRoot))
					{
						$extranetDocRoot = \Bitrix\Main\IO\Path::normalize($extranetDocRoot);
					}
					else
					{
						$extranetDocRoot = $_SERVER['DOCUMENT_ROOT'];
					}
					if (!is_link($extranetDocRoot . "/urlrewrite.php"))
					{
						\Bitrix\Main\UrlRewriter::add(
							$extranetSiteId,
							[
								"CONDITION" => "#^/extranet/video/([\\.\\-0-9a-zA-Z]+)(/?)([^/]*)#",
								"RULE" => "alias=\$1&videoconf",
								"PATH" => "/conference/videoconf.php",
								"ID" => "bitrix:conference.extranet",
							]
						);
						\Bitrix\Main\UrlRewriter::add(
							$extranetSiteId,
							[
								'CONDITION' => '#^/extranet/call/detail/([0-9]+)#',
								'RULE' => "callId=\$1",
								'PATH' => '/extranet/call/index.php',
								'ID' => 'bitrix:call.extranet',
							]
						);
					}
				}
			}
		}

		/** @global \CMain */
		global $APPLICATION;
		$APPLICATION->setFileAccessPermission('/video/', ["*" => "R"]);
		$APPLICATION->setFileAccessPermission('/conference/videoconf.php', ["*" => "R"]);

		return true;
	}

	public function installTemplateRules(): void
	{
		$defaultSiteId = \CSite::GetDefSite();
		if ($defaultSiteId)
		{
			$callAppFound = false;
			$arCallTemplate = [
				'SORT' => 50,
				'CONDITION' => 'preg_match("#^/video/([\.\-0-9a-zA-Z]+)(/?)([^/]*)#", $GLOBALS[\'APPLICATION\']->GetCurPage(0))',
				'TEMPLATE' => 'call_app'
			];

			$callExtranetAppFound = false;
			$arCallExtranetTemplate = [
				'SORT' => 55,
				'CONDITION' => 'preg_match("#^/extranet/video/([\.\-0-9a-zA-Z]+)(/?)([^/]*)#", $GLOBALS[\'APPLICATION\']->GetCurPage(0))',
				'TEMPLATE' => 'call_app'
			];

			$callDesktopAppFound = false;
			$arCallTemplateForDesktop = [
				'SORT' => 60,
				'CONDITION' => 'preg_match("#^/desktop_app/router.php\?alias=([\.\-0-9a-zA-Z]+)&videoconf#", $GLOBALS[\'APPLICATION\']->GetCurPage(0))',
				'TEMPLATE' => 'call_app'
			];

			$conferenceFound = false;
			$conferenceTemplate = [
				'SORT' => 60,
				'CONDITION' => 'preg_match("#^/conference/videoconf.php\?alias=([\.\-0-9a-zA-Z]+)&videoconf#", $GLOBALS[\'APPLICATION\']->GetCurPage(0))',
				'TEMPLATE' => 'call_app'
			];

			$checkDubles = [];
			$arFields = ['TEMPLATE' => []];
			$dbTemplates = \CSite::GetTemplateList($defaultSiteId);
			while ($template = $dbTemplates->Fetch())
			{
				$checkCondition = $template['TEMPLATE']. ', '. $template['CONDITION'];

				if ($checkCondition == $arCallTemplate['TEMPLATE'].', '.$arCallTemplate['CONDITION'])
				{
					$callAppFound = true;
					$template = $arCallTemplate;
				}
				elseif ($checkCondition == $arCallExtranetTemplate['TEMPLATE'].', '.$arCallExtranetTemplate['CONDITION'])
				{
					$callExtranetAppFound = true;
					$template = $arCallExtranetTemplate;
				}
				elseif ($checkCondition == $arCallTemplateForDesktop['TEMPLATE'].', '.$arCallTemplateForDesktop['CONDITION'])
				{
					$callDesktopAppFound = true;
					$template = $arCallTemplateForDesktop;
				}
				elseif ($checkCondition == $conferenceTemplate['TEMPLATE'].', '.$conferenceTemplate['CONDITION'])
				{
					$conferenceFound = true;
					$template = $conferenceTemplate;
				}
				if (!in_array($checkCondition, $checkDubles))
				{
					$checkDubles[] = $checkCondition;
					$arFields['TEMPLATE'][] = [
						'SORT' => $template['SORT'],
						'CONDITION' => $template['CONDITION'],
						'TEMPLATE' => $template['TEMPLATE'],
					];
				}
			}
			if (!$callDesktopAppFound)
			{
				$arFields['TEMPLATE'][] = $arCallTemplateForDesktop;
			}
			if (!$callAppFound)
			{
				$arFields['TEMPLATE'][] = $arCallTemplate;
			}
			if (!$callExtranetAppFound)
			{
				$arFields['TEMPLATE'][] = $arCallExtranetTemplate;
			}
			if (!$conferenceFound)
			{
				$arFields['TEMPLATE'][] = $conferenceTemplate;
			}

			$obSite = new \CSite;
			$arFields['LID'] = $defaultSiteId;
			$obSite->Update($defaultSiteId, $arFields);
		}
	}

	public function doUninstall()
	{
		global $APPLICATION;

		$step = (int)($_REQUEST['step'] ?? 1);
		$saveData = ($_REQUEST['savedata'] ?? 'N') == 'Y';
		if ($step < 2)
		{
			$APPLICATION->includeAdminFile(
				Loc::getMessage('CALL_UNINSTALL_TITLE'),
				$_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/call/install/unstep1.php'
			);
		}
		elseif ($step == 2)
		{
			$this->unInstallDB($saveData);
			$this->unInstallFiles();

			$APPLICATION->includeAdminFile(
				Loc::getMessage('CALL_UNINSTALL_TITLE'),
				$_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/call/install/unstep2.php'
			);
		}
	}

	public function unInstallDB(bool $saveData = true)
	{
		global $APPLICATION;

		if (\Bitrix\Main\Loader::includeModule('call'))
		{
			if (\Bitrix\Call\Settings::isNewCallsEnabled())
			{
				\Bitrix\Call\JwtCall::unregisterPortal();
			}

			if (\Bitrix\Main\Loader::includeModule('imbot'))
			{
				\Bitrix\Call\Integration\Im\CallFollowupBot::unRegister();
			}
		}

		$dropTables = !$saveData;
		$migrationResult = $this->uninstallMigrations($dropTables);
		if (!$migrationResult->isSuccess())
		{
			$APPLICATION->throwException(implode('', $migrationResult->getErrorMessages()));
			return false;
		}

		$this->unInstallEventHandlers();
		$this->unInstallAgents();

		\CAdminNotify::DeleteByTag('call_registration');/** @see \Bitrix\Call\NotifyService::ADMIN_NOTIFICATION_TAG */

		\Bitrix\Main\ModuleManager::unRegisterModule('call');

		return true;
	}

	/**
	 * Uninstall files.
	 */
	public function uninstallFiles()
	{
		$dir = new \Bitrix\Main\IO\File($_SERVER['DOCUMENT_ROOT'].'/bitrix/js/call');
		if (is_link($dir->getPath()))
		{
			$dir->delete();
		}
		else
		{
			\DeleteDirFilesEx('/bitrix/js/call/');
		}
		$dir = new \Bitrix\Main\IO\File($_SERVER['DOCUMENT_ROOT'].'/bitrix/images/call');
		if (is_link($dir->getPath()))
		{
			$dir->delete();
		}
		else
		{
			\DeleteDirFilesEx('/bitrix/images/call/');
		}
	}

	public function installEventHandlers(): void
	{
		$eventManager = \Bitrix\Main\EventManager::getInstance();
		foreach (self::EVENTS as $module => $events)
		{
			foreach ($events as $eventCode => $handlers)
			{
				foreach ($handlers as $callback)
				{
					[$class, $method] = $callback;
					$eventManager->registerEventHandler($module, $eventCode, 'call', $class, $method);
				}
			}
		}
	}

	public function unInstallEventHandlers(): void
	{
		$connection = \Bitrix\Main\Application::getConnection();
		$eventManager = \Bitrix\Main\EventManager::getInstance();
		$res = $connection->query("SELECT * FROM b_module_to_module WHERE FROM_MODULE_ID='call' OR TO_MODULE_ID='call'");
		while ($row = $res->fetch())
		{
			$eventManager->unRegisterEventHandler(
				$row['FROM_MODULE_ID'],
				$row['MESSAGE_ID'],
				$row['TO_MODULE_ID'],
				$row['TO_CLASS'],
				$row['TO_METHOD']
			);
		}
	}

	public function installAgents(): void
	{
		/** @see \Bitrix\Call\Integration\AI\CallAIService::finishTasks */
		\CAgent::AddAgent(
			'Bitrix\Call\Integration\AI\CallAIService::finishTasks();',
			'call',
			'N',
			86400,
			'',
			'Y',
			\ConvertTimeStamp(time()+\CTimeZone::GetOffset() + rand(4320, 86400), 'FULL')
		);

		/** @see \Bitrix\Call\Recent::finishOldCallsAgent */
		\CAgent::AddAgent(
			'Bitrix\Call\Recent::finishOldCallsAgent();',
			'call',
			'N',
			3600,
			'',
			'Y',
			\ConvertTimeStamp(time()+\CTimeZone::GetOffset() + rand(4320, 86400), 'FULL')
		);

		/** @see \Bitrix\Call\JwtCall::registerPortalAgent */
		\CAgent::AddAgent(
			'Bitrix\Call\JwtCall::registerPortalAgent();',
			'call',
			'N',
			300,
			'',
			'Y',
			\ConvertTimeStamp(time()+\CTimeZone::GetOffset() + rand(100, 500), 'FULL')
		);

		/** @see \Bitrix\Call\Conference::removeTemporaryAliases */
		\CAgent::AddAgent(
			'Bitrix\Call\Conference::removeTemporaryAliases();',
			'call',
			"N",
			86400
		);

		/** @see \Bitrix\Call\Integration\Im\CallFollowupBot::delayRegister */
		\CAgent::AddAgent(
			'Bitrix\Call\Integration\Im\CallFollowupBot::delayRegister();',
			'call',
			'N',
			100,
			'',
			'Y',
			\ConvertTimeStamp(time() + \CTimeZone::GetOffset() + \rand(600, 900), 'FULL')
		);

		/** @see \Bitrix\Call\Agent\Userlog\CallUserLogCleaner::run */
		\CAgent::AddAgent(
			'Bitrix\Call\Agent\Userlog\CallUserLogCleaner::run();',
			'call',
			'N',
			86400,
			'',
			'Y',
			\ConvertTimeStamp(time() + \CTimeZone::GetOffset() + \rand(4320, 86400), 'FULL')
		);
	}

	public function unInstallAgents(): void
	{
		\CAgent::RemoveModuleAgents('call');
	}
}
