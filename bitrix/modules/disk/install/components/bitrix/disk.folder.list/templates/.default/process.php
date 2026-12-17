<?

use Bitrix\Main\ModuleManager;
use Bitrix\Main\Update\Stepper;

if(!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true){die();};

if (!empty($arResult['IS_TRASH_MODE']))
{
	// the trash can watches its cleaner itself: main keeps the index steppers only
	echo '<div id="disk-folder-list-place-for-stepper">' . \Bitrix\Disk\Ui\Stepper::getHtml(false) . '</div>';
	echo \Bitrix\Disk\Ui\Stepper::getTrashCanHtml($arResult['TRASHCAN_CLEANER_BOOTSTRAP']['cleaner'] ?? null);
}
else
{
	echo '<div id="disk-folder-list-place-for-stepper">' . \Bitrix\Disk\Ui\Stepper::getHtml() . '</div>';
}
