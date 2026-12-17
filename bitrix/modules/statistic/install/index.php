<?php
IncludeModuleLangFile(__FILE__);

if (class_exists('statistic'))
{
	return;
}
class statistic extends CModule
{
	public $MODULE_ID = 'statistic';
	public $MODULE_VERSION;
	public $MODULE_VERSION_DATE;
	public $MODULE_NAME;
	public $MODULE_DESCRIPTION;
	public $MODULE_CSS;
	public $MODULE_GROUP_RIGHTS = 'Y';

	public $errors;

	private ?\Bitrix\Main\DB\Connection $migrationConnection = null;

	public function __construct()
	{
		/** @var array{VERSION: string, VERSION_DATE: string} $arModuleVersion */
		$arModuleVersion = [];

		include __DIR__ . '/version.php';

		$this->MODULE_VERSION = $arModuleVersion['VERSION'];
		$this->MODULE_VERSION_DATE = $arModuleVersion['VERSION_DATE'];

		$this->MODULE_NAME = GetMessage('STAT_MODULE_NAME');
		$this->MODULE_DESCRIPTION = GetMessage('STAT_MODULE_DESCRIPTION');
		$this->MODULE_CSS = '/bitrix/modules/statistic/statistic.css';
	}

	protected function configureMigrationContext(\Bitrix\Main\UpdateSystem\Migration\Context $context): void
	{
		if ($this->migrationConnection !== null)
		{
			$context->setConnection($this->migrationConnection);
		}
	}

	public function InstallDB($arParams = [])
	{
		/** @var CMain $APPLICATION */
		global $APPLICATION;

		$node_id = $arParams['DATABASE'] <> '' ? intval($arParams['DATABASE']) : false;

		if ($node_id !== false)
		{
			$DB = $GLOBALS['DB']->GetDBNodeConnection($node_id);
		}
		else
		{
			$DB = $GLOBALS['DB'];
		}

		$this->migrationConnection = $node_id !== false ? $DB->getConnection() : null;

		$this->errors = false;
		$arAllErrors = [];

		// check if module was deinstalled without table save
		$DATE_INSTALL_TABLES = '';
		$no_tables = 'N';
		if (!$DB->Query("SELECT count('x') FROM b_stat_day WHERE 1=0", true))
		{
			// last installation date have to be current
			$DATE_INSTALL_TABLES = date('d.m.Y H:i:s', time());
			$no_tables = 'Y';
		}

		$migrationResult = $this->installMigrations();
		if (!$migrationResult->isSuccess())
		{
			$this->errors = $migrationResult->getErrorMessages();
			$APPLICATION->ThrowException(implode('<br>', $this->errors));
			return false;
		}

		RegisterModule('statistic');

		if ($DATE_INSTALL_TABLES <> '')
		{
			COption::SetOptionString('main', 'INSTALL_STATISTIC_TABLES', $DATE_INSTALL_TABLES, 'Date of installation of statistics module tables');
		}

		if ($node_id !== false)
		{
			COption::SetOptionString('statistic', 'dbnode_id', $node_id);
			if (CModule::IncludeModule('cluster'))
			{
				CClusterDBNode::SetOnline($node_id);
			}
		}
		else
		{
			COption::SetOptionString('statistic', 'dbnode_id', 'N');
		}
		COption::SetOptionString('statistic', 'dbnode_status', 'ok');

		// init counters
		if (array_key_exists('allow_initial', $arParams) && ($arParams['allow_initial'] == 'Y'))
		{
			$strSql = 'SELECT ID FROM b_stat_day';
			$e = $DB->Query($strSql, false);
			if (!($er = $e->Fetch()))
			{
				if (intval($arParams['START_HITS']) > 0 || intval($arParams['START_HOSTS']) > 0 || intval($arParams['START_GUESTS']) > 0)
				{
					$arFields = [
						'DATE_STAT' => $DB->CurrentDateFunction(),
						'HITS' => intval($arParams['START_HITS']),
						'C_HOSTS' => intval($arParams['START_HOSTS']),
						'GUESTS' => intval($arParams['START_GUESTS']),
						'NEW_GUESTS' => intval($arParams['START_GUESTS']),
					];
					$DB->Insert('b_stat_day', $arFields);
				}
			}
		}

		if ($no_tables == 'Y')
		{
			$arAllErrors[] = $DB->RunSQLBatch($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/db/' . mb_strtolower($DB->type) . '/searchers.sql');
			$arAllErrors[] = $DB->RunSQLBatch($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/db/' . mb_strtolower($DB->type) . '/browsers.sql');
			$arAllErrors[] = $DB->RunSQLBatch($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/db/' . mb_strtolower($DB->type) . '/adv.sql');
		}

		// ip-to-country
		require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/ip_tools.php';
		i2c_load_countries();
		if (!array_key_exists('CREATE_I2C_INDEX', $arParams) || ($arParams['CREATE_I2C_INDEX'] == 'Y'))
		{
			i2c_create_db($total_reindex, $reindex_success, $step_reindex, $int_prev);
		}

		$fname = $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/db/' . mb_strtolower($DB->type) . '/optimize.sql';
		if (file_exists($fname))
		{
			$arAllErrors[] = $DB->RunSQLBatch($fname);
		}

		$this->errors = [];
		foreach ($arAllErrors as $ar)
		{
			if (is_array($ar))
			{
				foreach ($ar as $strError)
				{
					$this->errors[] = $strError;
				}
			}
		}
		if (count($this->errors) < 1)
		{
			$this->errors = false;
		}

		if ($this->errors !== false)
		{
			$APPLICATION->ThrowException(implode('<br>', $this->errors));
			return false;
		}

		return true;
	}

	public function UnInstallDB($arParams = [])
	{
		/** @var CMain $APPLICATION */
		global $APPLICATION;

		$DB = CDatabase::GetModuleConnection('statistic', true);

		$this->errors = false;
		$this->migrationConnection = is_object($DB) ? $DB->getConnection() : null;

		$dropTables = is_object($DB)
			&& (!array_key_exists('savedata', $arParams) || $arParams['savedata'] != 'Y');

		$migrationResult = $this->uninstallMigrations($dropTables);
		if (!$migrationResult->isSuccess())
		{
			$this->errors = $migrationResult->getErrorMessages();
		}

		if ($dropTables)
		{
			COption::RemoveOption('main', 'INSTALL_STATISTIC_TABLES');

			$db_res = $GLOBALS['DB']->Query("SELECT ID FROM b_file WHERE MODULE_ID = 'statistic'");
			while ($arRes = $db_res->Fetch())
			{
				CFile::Delete($arRes['ID']);
			}
		}

		UnRegisterModule('statistic');

		COption::SetOptionString('statistic', 'dbnode_id', 'N');
		COption::SetOptionString('statistic', 'dbnode_status', 'ok');

		if ($this->errors !== false)
		{
			$APPLICATION->ThrowException(implode('<br>', $this->errors));
			return false;
		}

		return true;
	}

	public function InstallEvents()
	{
		global $DB;
		$sIn = "'STATISTIC_DAILY_REPORT', 'STATISTIC_ACTIVITY_EXCEEDING'";
		$rs = $DB->Query('SELECT count(*) C FROM b_event_type WHERE EVENT_NAME IN (' . $sIn . ') ');
		$ar = $rs->Fetch();
		if ($ar['C'] <= 0)
		{
			include $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/events/set_events.php';
		}
		return true;
	}

	public function UnInstallEvents()
	{
		global $DB;
		$sIn = "'STATISTIC_DAILY_REPORT', 'STATISTIC_ACTIVITY_EXCEEDING'";
		$DB->Query('DELETE FROM b_event_message WHERE EVENT_NAME IN (' . $sIn . ') ');
		$DB->Query('DELETE FROM b_event_type WHERE EVENT_NAME IN (' . $sIn . ') ');
		return true;
	}

	public function InstallFiles()
	{
		CopyDirFiles($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/public/bitrix', $_SERVER['DOCUMENT_ROOT'] . '/bitrix', true, true);//all from bitrix
		CopyDirFiles($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/components/bitrix', $_SERVER['DOCUMENT_ROOT'] . '/bitrix/components/bitrix', true, true);
		CopyDirFiles($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/gadgets/bitrix', $_SERVER['DOCUMENT_ROOT'] . '/bitrix/gadgets/bitrix', true, true);
		return true;
	}

	public function UnInstallFiles()
	{
		DeleteDirFiles($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/public/bitrix/admin', $_SERVER['DOCUMENT_ROOT'] . '/bitrix/admin');
		DeleteDirFiles($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/public/bitrix/themes/.default/', $_SERVER['DOCUMENT_ROOT'] . '/bitrix/themes/.default');//css
		DeleteDirFilesEx('/bitrix/themes/.default/icons/statistic/');//icons
		DeleteDirFilesEx('/bitrix/images/statistic/');//images
		return true;
	}

	public function DoInstall()
	{
		/** @var CMain $APPLICATION */
		global $APPLICATION, $step;
		$STAT_RIGHT = $APPLICATION->GetGroupRight('statistic');
		$step = intval($step);

		if ($STAT_RIGHT < 'W')
		{
			return;
		}

		if (!CBXFeatures::IsFeatureEditable('Analytics'))
		{
			$this->errors = [GetMessage('MAIN_FEATURE_ERROR_EDITABLE')];
			$GLOBALS['errors'] = $this->errors;
			$APPLICATION->ThrowException(implode('<br>', $this->errors));
			$APPLICATION->IncludeAdminFile(GetMessage('STAT_INSTALL_TITLE'), $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/step2.php');
		}
		elseif ($step < 2)
		{
			$APPLICATION->IncludeAdminFile(GetMessage('STAT_INSTALL_TITLE'), $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/step1.php');
		}
		elseif ($step == 2)
		{
			$db_install_ok = $this->InstallDB([
				'allow_initial' => $_REQUEST['allow_initial'],
				'START_HITS' => $_REQUEST['START_HITS'],
				'START_HOSTS' => $_REQUEST['START_HOSTS'],
				'START_GUESTS' => $_REQUEST['START_GUESTS'],
				'CREATE_I2C_INDEX' => $_REQUEST['CREATE_I2C_INDEX'],
				'DATABASE' => $_REQUEST['DATABASE'],
			]);
			if ($db_install_ok)
			{
				$this->InstallEvents();
				$this->InstallFiles();
				CBXFeatures::SetFeatureEnabled('Analytics', true);
			}
			$GLOBALS['errors'] = $this->errors;
			$APPLICATION->IncludeAdminFile(GetMessage('STAT_INSTALL_TITLE'), $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/step2.php');
		}
	}

	public function DoUninstall()
	{
		/** @var CMain $APPLICATION */
		global $APPLICATION, $step;
		$STAT_RIGHT = $APPLICATION->GetGroupRight('statistic');
		if ($STAT_RIGHT >= 'W')
		{
			$step = intval($step);
			if ($step < 2)
			{
				$APPLICATION->IncludeAdminFile(GetMessage('STAT_UNINSTALL_TITLE'), $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/unstep1.php');
			}
			elseif ($step == 2)
			{
				$this->UnInstallDB([
					'savedata' => $_REQUEST['savedata'],
				]);
				//message types and templates
				if ($_REQUEST['save_templates'] != 'Y')
				{
					$this->UnInstallEvents();
				}
				$this->UnInstallFiles();
				CBXFeatures::SetFeatureEnabled('Analytics', false);
				$GLOBALS['errors'] = $this->errors;
				$APPLICATION->IncludeAdminFile(GetMessage('STAT_UNINSTALL_TITLE'), $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/install/unstep2.php');
			}
		}
	}

	public function GetModuleRightList()
	{
		$arr = [
			'reference_id' => ['D','M','R','W'],
			'reference' => [
				'[D] ' . GetMessage('STAT_DENIED'),
				'[M] ' . GetMessage('STAT_VIEW_WITHOUT_MONEY'),
				'[R] ' . GetMessage('STAT_VIEW'),
				'[W] ' . GetMessage('STAT_ADMIN')
			]
		];
		return $arr;
	}

	public static function OnGetTableList()
	{
		return [
			'MODULE' => new statistic,
			'TABLES' => [
				'b_stat_adv_searcher' => 'ID',
				'b_stat_adv' => 'ID',
				'b_stat_adv_event' => 'ID',
				'b_stat_adv_guest' => 'ID',
				'b_stat_adv_page' => 'ID',
				'b_stat_day' => 'ID',
				'b_stat_day_site' => 'ID',
				'b_stat_event' => 'ID',
				'b_stat_event_day' => 'ID',
				'b_stat_event_list' => 'ID',
				'b_stat_guest' => 'ID',
				'b_stat_hit' => 'ID',
				'b_stat_searcher_hit' => 'ID',
				'b_stat_phrase_list' => 'ID',
				'b_stat_referer' => 'ID',
				'b_stat_referer_list' => 'ID',
				'b_stat_searcher' => 'ID',
				'b_stat_searcher_params' => 'ID',
				'b_stat_session' => 'ID',
				'b_stat_page' => 'ID',
				'b_stop_list' => 'ID',
				'b_stat_browser' => 'ID',
				'b_stat_adv_day' => 'ID',
				'b_stat_adv_event_day' => 'ID',
				'b_stat_searcher_day' => 'ID',
				'b_stat_country' => 'ID',
				'b_stat_city' => 'ID',
				'b_stat_city_day' => 'ID',
				'b_stat_city_ip' => 'START_IP',
				'b_stat_session_data' => 'ID',
				'b_stat_country_day' => 'ID',
				'b_stat_path' => 'ID',
				'b_stat_path_adv' => 'ID',
				'b_stat_path_cache' => 'ID',
				'b_stat_page_adv' => 'ID',
				'b_stat_ddl' => 'ID',
			],
		];
	}
}
