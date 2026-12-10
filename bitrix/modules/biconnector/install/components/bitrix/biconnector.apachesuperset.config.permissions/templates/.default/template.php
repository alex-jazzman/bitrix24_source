<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Web\Json;
use Bitrix\UI\Buttons;

/**
 * @var array $arResult
 * @var array $arParams
 * @var CMain $APPLICATION
 */

Bitrix\Main\UI\Extension::load([
	'ui.accessrights.v2',
	'ui.dialogs.messagebox',
	'ui.buttons',
	'ui.icon-set.api.vue',
	'ui.icon-set.actions',
	'ui.icons.disk',
	'biconnector.apache-superset-analytics',
	'biconnector.dashboard-group',
	'biconnector.table-group',
	'biconnector.table-access-popup',
]);


$bodyClass = $APPLICATION->GetPageProperty('BodyClass');
$APPLICATION->SetPageProperty('BodyClass', ($bodyClass ? $bodyClass . ' ' : '') . 'no-all-paddings no-background');

Loc::loadMessages(__FILE__);

\Bitrix\UI\Toolbar\Facade\Toolbar::deleteFavoriteStar();

if ($arResult['SHOW_LEFT_MENU'] ?? false)
{
	// The left menu already carries the title of the screen.
	\Bitrix\UI\Toolbar\Facade\Toolbar::hideTitle();

	$readOnlyLockLabel = htmlspecialcharsbx(Loc::getMessage('BI_ACCESS_RIGHTS_SECTION_MENU_READ_ONLY_ARIA'));

	$menuItems = [];
	foreach ($arResult['LEFT_MENU'] as $menuItem)
	{
		$code = $menuItem['CODE'];
		$item = [
			'NAME' => $menuItem['NAME'],
			'ATTRIBUTES' => [
				'onclick' => 'accessRightsApp.scrollToSection(\'' . \CUtil::JSEscape($code) . '\');',
				'data-menu-id' => $code,
				'title' => htmlspecialcharsbx($menuItem['NAME']),
			],
			'CAN_BE_ACTIVE' => false,
			'CHILDREN' => [],
		];

		if ($menuItem['IS_READ_ONLY'] ?? false)
		{
			$item['NAME_HTML'] = htmlspecialcharsbx($menuItem['NAME'])
				. '<span class="ui-icon-set --lock bi-access-rights-section-menu-lock" role="img" aria-label="'
				. $readOnlyLockLabel
				. '"></span>'
			;
		}

		$menuItems[] = $item;
	}

	$APPLICATION->IncludeComponent(
		'bitrix:ui.sidepanel.wrappermenu',
		'',
		[
			'TITLE' => Loc::getMessage('BI_ACCESS_RIGHTS_SECTION_MENU_TITLE'),
			'ITEMS' => $menuItems,
			'AUTO_HIDE_SUBMENU' => true,
		],
	);
}

?>

<div id="bx-biconnector-role-section">
	<div id="bx-biconnector-role-main"></div>
</div>
<div id="bx-biconnector-role-main2"></div>
<?php

$APPLICATION->IncludeComponent('bitrix:ui.button.panel', '', [
	'HIDE' => true,
	'BUTTONS' => [
		[
			'TYPE' => 'save',
			'ONCLICK' => 'accessRightsApp.sendActionRequest().catch(() => {})',
		],
		[
			'TYPE' => 'custom',
			'LAYOUT' => (new Buttons\Button())
				->setColor(Buttons\Color::LINK)
				->setText(Loc::getMessage('BI_ACCESS_RIGHTS_BUTTON_CANCEL'))
				->bindEvent('click', new Buttons\JsCode('accessRightsApp.fireEventReset()'))
				->render()
			,
		],
	],
]);

?>

<script>
	const accessRights = <?= Json::encode($arResult['ACCESS_RIGHTS']) ?>;
	const userGroups = <?= Json::encode($arResult['USER_GROUPS']) ?>;
	const accessRightsApp = new BX.UI.AccessRights.V2.App({
		renderTo: document.getElementById('bx-biconnector-role-main'),
		component: 'bitrix:biconnector.apachesuperset.config.permissions',
		actionSave: 'savePermissions',
		actionDelete: 'deleteRole',
		analytics: {},
		searchContainerSelector: '#uiToolbarContainer',
		isSaveAccessRightsList: true,
		additionalSaveParams: {
			sourceRightsToken: <?= Json::encode($arResult['SOURCE_RIGHTS_TOKEN']) ?>,
			rowRulesShown: <?= Json::encode(($arResult['ROW_RULES_SHOWN'] ?? false) ? 'Y' : 'N') ?>,
		},
		isSaveErrorHandled: (response) => {
			const error = response?.errors?.find(({ code }) => code === 'BICONNECTOR_SOURCE_MANAGE_LOSS');
			if (!error)
			{
				return false;
			}

			const roles = (error.customData?.roles ?? []).map((name) => BX.Loc.getMessage(
				'BICONNECTOR_PERMISSIONS_SOURCE_MANAGE_LOSS_ROLE_NAME',
				{ '#ROLE_NAME#': BX.Text.encode(name) },
			));
			let confirmCode = 'BICONNECTOR_PERMISSIONS_SOURCE_MANAGE_LOSS_TITLE';
			if (roles.length > 0)
			{
				confirmCode = roles.length > 1
					? 'BICONNECTOR_PERMISSIONS_SOURCE_MANAGE_LOSS_CONFIRM_ROLES'
					: 'BICONNECTOR_PERMISSIONS_SOURCE_MANAGE_LOSS_CONFIRM_ROLE'
				;
			}
			BX.UI.Dialogs.MessageBox.confirm(
				BX.Loc.getMessage(confirmCode, { '#ROLES#': roles.join(', ') }),
				BX.Loc.getMessage('BICONNECTOR_PERMISSIONS_SOURCE_MANAGE_LOSS_TITLE'),
				(messageBox) => {
					BX.ajax.runComponentAction(
						'bitrix:biconnector.apachesuperset.config.permissions',
						'confirmSourceManageLoss',
						{
							mode: 'ajax',
							data: { token: <?= Json::encode($arResult['SOURCE_RIGHTS_TOKEN']) ?> },
						},
					)
						.then(() => {
							messageBox.close();
							accessRightsApp.sendActionRequest().catch(() => {});
						})
						.catch((confirmResponse) => {
							messageBox.close();
							BX.UI.Dialogs.MessageBox.alert(
								confirmResponse?.errors?.[0]?.message
									?? BX.Loc.getMessage('BICONNECTOR_PERMISSIONS_SOURCE_MANAGE_LOSS_ERROR'),
							);
						})
					;
				},
				BX.Loc.getMessage('BICONNECTOR_PERMISSIONS_SOURCE_MANAGE_LOSS_OK'),
			);

			return true;
		},
		isUserGroupManagementDisabled: <?= Json::encode(!($arResult['CAN_MANAGE_ROLES'] ?? false)) ?>,
		userGroups,
		accessRights,
	});

	accessRightsApp.draw();

	const biPermissionSectionData = {
		newGroupPermissions: <?= Json::encode($arResult['NEW_GROUP_PERMISSIONS']) ?>,
		dashboardGroups: <?= Json::encode($arResult['DASHBOARD_GROUPS']) ?>,
		dashboards: <?= Json::encode($arResult['DASHBOARDS']) ?>,
		newTableGroupPermissions: <?= Json::encode($arResult['NEW_TABLE_GROUP_PERMISSIONS']) ?>,
		newTableRowPermission: <?= Json::encode($arResult['NEW_TABLE_ROW_PERMISSION']) ?>,
		tableGroups: <?= Json::encode($arResult['TABLE_GROUPS']) ?>,
		tables: <?= Json::encode($arResult['TABLES']) ?>,
		user: <?= Json::encode($arResult['USER_DATA']) ?>,
		canManageRowRules: <?= Json::encode((bool)($arResult['CAN_MANAGE_ROW_RULES'] ?? false)) ?>,
	};

	BX.ready(function() {
		const searchContainer = document.querySelector('.ui-access-rights-v2-search');
		if (searchContainer)
		{
			BX.removeClass(searchContainer, 'ui-ctl-w100');
			BX.addClass(searchContainer, 'ui-ctl-w50');
		}

		BX.message(<?= Json::encode(Loc::loadLanguageFile(__FILE__)) ?>);
		BX.BIConnector.Permissions.init({
			...biPermissionSectionData,
			accessRights,
			userGroups,
			appGuid: accessRightsApp.getGuid(),
		});
	});
</script>
