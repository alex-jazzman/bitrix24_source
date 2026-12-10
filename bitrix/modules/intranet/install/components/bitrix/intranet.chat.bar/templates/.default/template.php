<?php

use Bitrix\Im\V2\Application;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

\Bitrix\Main\UI\Extension::load('im.v2.application.quick-access');

$application = new Application();
?>
<div class="im-chat-recent-list" id="bx-im-external-recent-list"></div>
<script><?=$application->getTemplate(Application::QUICK_ACCESS_APP_NAME)?></script>
<div
	id="im-chat-menu"
	class="im-chat-menu --ui-context-edge-dark"
	data-menu-id="<?= htmlspecialcharsbx($arResult['MENU_ID']) ?>"
	data-menu-mode="<?= $arResult['IS_COLLABORATION_MENU'] ? 'collaboration' : 'chat' ?>"
>
	<?php if ($arResult['EXISTING_MENU_ID'] === ''): ?>
		<?php if (isset($arResult['MENU_CLIENT_CONFIG'])): ?>
			<script>
				BX.message(<?= CUtil::PhpToJSObject($arResult['MENU_CLIENT_CONFIG']) ?>);
			</script>
		<?php endif ?>
		<?php
		$APPLICATION->includeComponent(
			'bitrix:main.interface.buttons',
			'',
			[
				'ID' => $arResult['MENU_ID'],
				'ITEMS' => $arResult['MENU_ITEMS'],
				'THEME' => 'air',
			],
		);
		?>
	<?php endif ?>
</div>
