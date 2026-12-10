<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Security\Random;
use Bitrix\Main\Web\Json;
use Bitrix\Main\Localization\Loc;

/**
 * @var RichTextUfComponent $component
 * @var array $arResult
 */

$component = $this->getComponent();
$inputName = $arResult['editorConfig']['inputName'];
$wrapId = 'ui-field-rich-text-' . Random::getString(8);
Loc::loadMessages(dirname(__DIR__, 2) . '/.default.php');
?>
<span id="<?= $wrapId ?>" class="ui-field-rich-text-wrap fields rich_text field-wrap">
	<?php foreach ($arResult['editorValues'] as $valueIndex => $value): ?>
		<?php
		$hideSource = !empty($arResult['blockedValues'][$valueIndex])
			|| isset($arResult['editorConfigs'][$valueIndex]['file'])
			|| !empty($arResult['editorConfigs'][$valueIndex]['protectDiskValue']);
		?>
		<span class="ui-field-rich-text-item fields rich_text field-item">
			<textarea
				name="<?= $inputName ?>"
				class="<?= !empty($arResult['blockedValues'][$valueIndex])
					? 'ui-field-rich-text__blocked-input'
					: 'ui-field-rich-text__input' ?>"
				<?= $hideSource ? 'style="display: none;"' : '' ?>
				data-config="<?= htmlspecialcharsbx(Json::encode($arResult['editorConfigs'][$valueIndex])) ?>"
				<?php if (($arResult['editorConfigs'][$valueIndex]['file']['mode'] ?? null) === 'upload'): ?>
					data-file-button-label="<?= htmlspecialcharsbx(Loc::getMessage('UI_FIELD_RICH_TEXT_ATTACH_FILE')) ?>"
					data-file-drop-label="<?= htmlspecialcharsbx(Loc::getMessage('UI_FIELD_RICH_TEXT_DROP_FILES')) ?>"
					data-disk-error-label="<?= htmlspecialcharsbx(Loc::getMessage('UI_FIELD_RICH_TEXT_DISK_SELECTION_ERROR')) ?>"
				<?php endif; ?>
				<?= !empty($arResult['blockedValues'][$valueIndex]) ? 'disabled' : '' ?>
			><?= $value ?></textarea>
			<?php if (empty($arResult['blockedValues'][$valueIndex])): ?>
				<span class="ui-field-rich-text__editor" data-role="rich-text-container" style="flex: 1 1 auto; min-width: 0;"></span>
			<?php endif; ?>
		</span>
	<?php endforeach; ?>
	<?php
	if (
		($arResult['userField']['MULTIPLE'] ?? 'N') === 'Y'
		&& ($arResult['additionalParameters']['SHOW_BUTTON'] ?? 'Y') !== 'N'
	)
	{
		print $component->getHtmlBuilder()->getCloneButton($arResult['fieldName']);
	}
	?>
	<script>
		(function() {
			'use strict';
			BX.ready(function() {
				var control = BX.Reflection.getClass('BX.UI.UserField.RichTextControl');
				var wrap = document.getElementById('<?= CUtil::JSEscape($wrapId) ?>');
				if (control && wrap)
				{
					control.initWrap(wrap);
				}
			});
		})();
	</script>
</span>
