<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

\Bitrix\Main\Loader::includeModule('ui');

/** @var \CMain $APPLICATION */
/** @var array $arResult */
?>

<div class="biconnector-external-dataset-top">
	<div class="biconnector-external-dataset-title-box">
		<?php
		$pageTitle = (string)$APPLICATION->GetTitle();
		if ($pageTitle === '')
		{
			// A section that sets its title only after the panel is drawn (the statistics) is named by its item.
			foreach ($arResult['MENU_ITEMS'] ?? [] as $menuItem)
			{
				if (!empty($menuItem['IS_ACTIVE']))
				{
					$pageTitle = (string)($menuItem['TEXT'] ?? '');
					break;
				}
			}
		}
		if ($pageTitle !== ''):
		?>
			<h1 class="biconnector-workspace-sr-only"><?= htmlspecialcharsbx($pageTitle) ?></h1>
		<?php endif; ?>
		<h2 class="biconnector-external-dataset-title"><?= \Bitrix\Main\Localization\Loc::getMessage('BICONNECTOR_CONTROL_PANEL_TITLE') ?></h2>
	</div>
</div>

<?php

$APPLICATION->IncludeComponent(
	'bitrix:main.interface.buttons',
	'',
	[
		'ID' => 'biconnector_dataset_menu',
		'ITEMS' => $arResult['MENU_ITEMS'],
		'THEME' => defined('AIR_SITE_TEMPLATE') ? 'air' : null,
	],
);
