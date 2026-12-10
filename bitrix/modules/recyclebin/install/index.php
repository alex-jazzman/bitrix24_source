<?php

use Bitrix\Main\Localization\Loc;

Loc::loadMessages(__FILE__);

/**
 * Class recyclebin
 */
class recyclebin extends CModule
{
	public $MODULE_ID = 'recyclebin';
	public $MODULE_VERSION;
	public $MODULE_VERSION_DATE;
	public $MODULE_NAME;
	public $MODULE_DESCRIPTION;

	protected const INSTALL_PATH_FROM = '/bitrix/modules/recyclebin/install/';
	protected const INSTALL_PATH_TO = '/bitrix/';

	/**
	 * recyclebin constructor.
	 */
	function __construct()
	{
		$arModuleVersion = array();
		include __DIR__.'/version.php';

		$this->MODULE_VERSION = $arModuleVersion['VERSION'];
		$this->MODULE_VERSION_DATE = $arModuleVersion['VERSION_DATE'];

		$this->MODULE_NAME = Loc::getMessage('RECYCLEBIN_MODULE_NAME');
	}

	/**
	 * Install
	 */
	function DoInstall()
	{
		$this->InstallDB();
		$this->InstallFiles();

		return true;
	}

	/**
	 * Install module into system
	 */
	function InstallDB()
	{
		global $APPLICATION;

		$migrationResult = $this->installMigrations();

		if (!$migrationResult->isSuccess())
		{
			$APPLICATION->ResetException();
			$APPLICATION->ThrowException(implode('', $migrationResult->getErrorMessages()));

			return false;
		}

		$this->InstallUserFields();

		RegisterModule($this->MODULE_ID);

		$this->enableDataCompression();

		return true;
	}

	/**
	 * Turns compression of b_recyclebin_data on unless tasks of an older version, which reads DATA itself, is
	 * installed: the updater of tasks turns it on with its new version. The choice an earlier install left
	 * in the option is kept.
	 */
	private function enableDataCompression(): void
	{
		if (
			\Bitrix\Main\Config\Option::get($this->MODULE_ID, 'data_compression') === ''
			&& \Bitrix\Main\Loader::includeModule($this->MODULE_ID)
			&& \Bitrix\Recyclebin\Update\DataCompressionStepper::canStart()
		)
		{
			// the stepper moves the legacy rows of a table an uninstall has kept
			\Bitrix\Recyclebin\Update\DataCompressionStepper::start();
		}
	}

	private function installUserFields()
	{
		$oUserTypeEntity = new CUserTypeEntity();
		$aUserFields = array(
			'ENTITY_ID'     => 'RECYCLEBIN_DISK',
			'FIELD_NAME'    => 'UF_RECYCLEBIN_FILES',
			'USER_TYPE_ID'  => 'disk_file',
			'XML_ID'        => 'XML_ID_RECYCLEBIN_FILES',
			'SORT'          => 500,
			'MULTIPLE'      => 'Y',
			'MANDATORY'     => 'N',
			'SHOW_FILTER'   => 'S',
			'SHOW_IN_LIST'  => '',
			'EDIT_IN_LIST'  => '',
			'IS_SEARCHABLE' => 'N'
		);
		$oUserTypeEntity->Add($aUserFields);
	}

	public function installFiles($arParams = []): bool
	{
		CopyDirFiles($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/recyclebin/install/admin', $_SERVER['DOCUMENT_ROOT'] . '/bitrix/admin', true, true);
		CopyDirFiles($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/recyclebin/install/components/bitrix', $_SERVER['DOCUMENT_ROOT'] . '/bitrix/components/bitrix', true, true);
		CopyDirFiles($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/recyclebin/install/js', $_SERVER['DOCUMENT_ROOT'] . '/bitrix/js', true, true);
		CopyDirFiles($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/recyclebin/install/images', $_SERVER['DOCUMENT_ROOT'] . '/bitrix/images', true, true);

		return true;
	}

	/**
	 * Remove module from system
	 */
	function DoUninstall()
	{
		global $APPLICATION, $step;

		$step = intval($step);
		if($step < 2)
		{
			$APPLICATION->IncludeAdminFile(GetMessage("RECYCLEBIN_UNINSTALL_TITLE"), $_SERVER["DOCUMENT_ROOT"] . self::INSTALL_PATH_FROM . "unstep1.php");
		}
		elseif($step == 2)
		{
			$GLOBALS["CACHE_MANAGER"]->CleanAll();
			$this->UnInstallDB(array(
				"savedata" => $_REQUEST["savedata"],
			));
			$this->UnInstallFiles();
			$APPLICATION->IncludeAdminFile(GetMessage("RECYCLEBIN_UNINSTALL_TITLE"), $_SERVER["DOCUMENT_ROOT"] . self::INSTALL_PATH_FROM . "unstep2.php");
		}
	}

	/**
	 * Uninstall module from system
	 *
	 * @param array $arParams
	 *
	 * @return bool
	 */
	function UnInstallDB($arParams = array())
	{
		global $APPLICATION, $USER_FIELD_MANAGER;

		$dropTables = !array_key_exists("savedata", $arParams) || $arParams["savedata"] != "Y";

		$migrationResult = $this->uninstallMigrations($dropTables);

		if (!$migrationResult->isSuccess())
		{
			$APPLICATION->ResetException();
			$APPLICATION->ThrowException(implode('', $migrationResult->getErrorMessages()));

			return false;
		}

		$userFields = $USER_FIELD_MANAGER->GetUserFields('RECYCLEBIN_DISK');
		$oUserTypeEntity = new CUserTypeEntity();
		$oUserTypeEntity->Delete($userFields['UF_RECYCLEBIN_FILES']['ID']);

		UnRegisterModule($this->MODULE_ID);

		$GLOBALS["CACHE_MANAGER"]->CleanAll();

		return true;
	}

	public function uninstallFiles(): bool
	{
		$root = $_SERVER['DOCUMENT_ROOT'];
		$pathFrom = $root . self::INSTALL_PATH_FROM;
		$pathTo = $root . self::INSTALL_PATH_TO;

		DeleteDirFiles($pathFrom . 'admin', $pathTo . 'admin');
		DeleteDirFiles($pathFrom . 'components', $pathTo . 'bitrix');
		DeleteDirFiles($pathFrom . 'images', $pathTo . 'images/recyclebin');
		DeleteDirFiles($pathFrom . 'js', $pathTo . 'js/recyclebin');

		return true;
	}
}
