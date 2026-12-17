<?php
use Bitrix\Main\Localization\Loc;
use Bitrix\Main;
use Bitrix\Crm;
use Bitrix\UI\Form\EntityEditorConfigScope;
use Bitrix\UI\Form\EntityEditorConfiguration;

Loc::loadMessages(__FILE__);

if (class_exists('sign'))
{
	return;
}

class sign extends CModule
{
	private const FRESH_INSTALL_IN_PROGRESS_OPTION = 'SIGN_FRESH_INSTALL_IN_PROGRESS';

	public $MODULE_ID = 'sign';
	public $MODULE_GROUP_RIGHTS = 'N';
	public $MODULE_VERSION;
	public $MODULE_VERSION_DATE;
	public $MODULE_NAME;
	public $MODULE_DESCRIPTION;

	public $installDirs = [
		'components' => 'bitrix',
		'js' => 'sign',
	];
	private bool $moduleDataExistedBeforeInstall = false;

	/**
	 * Constructor.
	 */
	public function __construct()
	{
		$arModuleVersion = [];

		include(__DIR__ . '/version.php');

		if (is_array($arModuleVersion) && array_key_exists('VERSION', $arModuleVersion))
		{
			$this->MODULE_VERSION = $arModuleVersion['VERSION'];
			$this->MODULE_VERSION_DATE = $arModuleVersion['VERSION_DATE'];
		}

		$this->MODULE_NAME = Loc::getMessage('SIGN_CORE_MODULE_NAME');
		$this->MODULE_DESCRIPTION = Loc::getMessage('SIGN_CORE_MODULE_DESCRIPTION');
	}

	private function getDocumentRoot(): string
	{
		$context =
			\Bitrix\Main\Application::getInstance()
				->getContext()
		;

		return $context ? $context->getServer()
			->getDocumentRoot() : $_SERVER['DOCUMENT_ROOT'];
	}

	/**
	 * Calls all install methods.
	 * @returm void
	 */
	public function doInstall()
	{
		global $DB, $APPLICATION;

		$this->installFiles();
		$this->installDB();

		$APPLICATION->includeAdminFile(
			Loc::getMessage('SIGN_CORE_INSTALL_TITLE'),
			$this->getDocumentRoot() . '/bitrix/modules/sign/install/step1.php'
		);
	}

	/**
	 * Calls all uninstall methods, include several steps.
	 * @returm void
	 */
	public function doUninstall()
	{
		global $APPLICATION;

		$step = isset($_GET['step']) ? intval($_GET['step']) : 1;

		if (Main\ModuleManager::isModuleInstalled('signmobile'))
		{
			$APPLICATION->throwException(Loc::getMessage('SIGN_MODULE_UNINSTALL_ERROR_SIGNMOBILE'));
		}

		if ($step < 2)
		{
			$APPLICATION->includeAdminFile(
				Loc::getMessage('SIGN_CORE_UNINSTALL_TITLE'),
				$this->getDocumentRoot() . '/bitrix/modules/sign/install/unstep1.php'
			);
		}
		elseif ($step === 2)
		{
			$params = [];
			if (isset($_GET['savedata']))
			{
				$params['savedata'] = $_GET['savedata'] == 'Y';
			}
			$uninstalled = $this->uninstallDB($params);
			if ($uninstalled)
			{
				$this->uninstallFiles();
			}

			$stepFile = $uninstalled ? 'unstep2.php' : 'unstep1.php';
			$APPLICATION->includeAdminFile(
				Loc::getMessage('SIGN_CORE_UNINSTALL_TITLE'),
				$this->getDocumentRoot() . '/bitrix/modules/sign/install/' . $stepFile
			);
		}
	}

	/**
	 * Installs DB, events, etc.
	 * @return bool
	 */
	public function installDB()
	{
		global $APPLICATION;

		$moduleTableExisted = Main\Application::getConnection()->isTableExists('b_sign_blank');
		$freshInstallInProgress = Main\Config\Option::getRealValue(
			$this->MODULE_ID,
			self::FRESH_INSTALL_IN_PROGRESS_OPTION,
			'',
		) === 'Y';
		$this->moduleDataExistedBeforeInstall = $moduleTableExisted && !$freshInstallInProgress;
		try
		{
			if (!$moduleTableExisted)
			{
				Main\Config\Option::set($this->MODULE_ID, self::FRESH_INSTALL_IN_PROGRESS_OPTION, 'Y');
			}

			$migrationResult = $this->installMigrations();
			if (!$migrationResult->isSuccess())
			{
				$APPLICATION->throwException(implode('', $migrationResult->getErrorMessages()));

				return false;
			}

			// module
			registerModule($this->MODULE_ID);
			if ($this->moduleDataExistedBeforeInstall)
			{
				try
				{
					if (!Main\Loader::includeModule($this->MODULE_ID))
					{
						throw new Main\LoaderException("Required module `{$this->MODULE_ID}` was not found");
					}

					\Bitrix\Sign\Agent\Feature\StateMigrationAgent::run();
				}
				catch (\Throwable $exception)
				{
					Main\ModuleManager::delete($this->MODULE_ID);
					throw $exception;
				}
			}
			else
			{
				Main\Config\Option::delete($this->MODULE_ID, [
					'name' => self::FRESH_INSTALL_IN_PROGRESS_OPTION,
					'site_id' => '',
				]);
			}

			return true;
		}
		finally
		{
			$this->moduleDataExistedBeforeInstall = false;
		}
	}

	protected function hasModuleDataBeforeInstall(): bool
	{
		return $this->moduleDataExistedBeforeInstall;
	}

	/**
	 * Installs files.
	 * @return bool
	 */
	public function installFiles()
	{
		// needed to read in bxlink
		CopyDirFiles($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/sign/install/js", $_SERVER["DOCUMENT_ROOT"]."/bitrix/js", true, true);
		CopyDirFiles($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/sign/install/components", $_SERVER["DOCUMENT_ROOT"]."/bitrix/components", true, true);
		CopyDirFiles($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/sign/install/activities", $_SERVER["DOCUMENT_ROOT"]."/bitrix/activities", true, true);

		return true;
	}

	/**
	 * Uninstalls DB, events, etc.
	 * @param array $arParams Some params.
	 * @return bool
	 */
	public function uninstallDB(array $arParams = [])
	{
		global $APPLICATION;

		if (!Main\Loader::includeModule($this->MODULE_ID))
		{
			$APPLICATION->throwException(Loc::getMessage('SIGN_MODULE_UNINSTALL_ERROR'));

			return false;
		}

		$dropTables = isset($arParams['savedata']) && !$arParams['savedata'];

		$migrationResult = $this->uninstallMigrations($dropTables);
		if (!$migrationResult->isSuccess())
		{
			$APPLICATION->throwException(implode('', $migrationResult->getErrorMessages()));
			return false;
		}

		if (empty($arParams['savedata']))
		{
			$this->uninstallUserLegalFields();
		}
		if ($dropTables)
		{
			\Bitrix\Sign\Config\FeatureStateLifecycle::clear();
		}
		else
		{
			\Bitrix\Sign\Config\FeatureStateLifecycle::preserve();
		}

		// module
		unregisterModule($this->MODULE_ID);

		return true;
	}

	/**
	 * Uninstalls files.
	 * @return bool
	 */
	public function uninstallFiles()
	{
		foreach ($this->installDirs as $dir => $subdir)
		{
			if ($dir != 'components' && $dir != 'activities')
			{
				deleteDirFilesEx('/bitrix/' . $dir . '/' . $subdir);
			}
		}

		return true;
	}

	private function uninstallUserLegalFields(): void
	{
		global $USER_FIELD_MANAGER;
		$userTypeEntity = new \CUserTypeEntity();
		foreach ($USER_FIELD_MANAGER->getUserFields('USER_LEGAL') as $property)
		{
			$res = \CUserTypeEntity::GetList(
				[],
				[
					'ENTITY_ID' => 'USER_LEGAL',
					'FIELD_NAME' => $property['FIELD_NAME']
				]
			);

			$fieldData = $res->Fetch();
			if (isset($fieldData['ID']))
			{
				$userTypeEntity->Delete($fieldData['ID']);
			}
		}
	}

}
