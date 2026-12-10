<?php

/** @var $this CBitrixComponentTemplate */
/** @var array $arResult */

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}
Loc::loadLanguageFile(__DIR__ . '/template.php');

Extension::load([
	'ui.design-tokens',
	'ui.fonts.opensans',
	'ui.a11y',
]);

$containerId = 'pull-loading-' . $this->randString();
$retryTarget = $arResult['PULL_RETRY_URL'] ?? null;
if (!is_string($retryTarget) || preg_match('#^/(?!/)[^\\\\\x00-\x1F\x7F]*$#D', $retryTarget) !== 1)
{
	$retryTarget = null;
}
$retryPost = is_array($arResult['PULL_RETRY_POST'] ?? null) ? $arResult['PULL_RETRY_POST'] : null;
$retryDelay = max(1, min(60, (int)($arResult['PULL_RETRY_DELAY'] ?? 0)));
?>
<div data-id="<?= htmlspecialcharsbx($containerId) ?>-wrapper">
	<div class="disk-fe-office-header">
		<div class="disk-fe-office-header-left">
			<div class="disk-fe-office-header-mode">
				<span class="disk-fe-office-header-mode-text">
					<?= htmlspecialcharsbx((string)Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_HEADER_MODE_VIEW')) ?>
				</span>
			</div>
		</div>
	</div>
	<div data-id="<?= htmlspecialcharsbx($containerId) ?>" style="height: calc(100vh - 70px)">
		<div
			class="disk-fe-vo-saving"
			data-id="<?= htmlspecialcharsbx($containerId) ?>-base"
			data-testid="disk-vibeoffice-pull-loading"
		>
			<h1 class="disk-fe-vo-saving-title">
				<?= htmlspecialcharsbx((string)Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_SAVING_TITLE')) ?>
			</h1>
			<div class="disk-fe-vo-saving-desc" role="status">
				<?= htmlspecialcharsbx((string)Loc::getMessage('DISK_FILE_EDITOR_VIBEOFFICE_PULL_LOADING_DESCR')) ?>
			</div>
			<?php if ($retryTarget !== null && $retryPost !== null): ?>
				<form method="post" action="<?= htmlspecialcharsbx($retryTarget) ?>" hidden
					data-id="<?= htmlspecialcharsbx($containerId) ?>-retry">
					<?php foreach ($retryPost as $name => $value): ?>
						<input type="hidden" name="<?= htmlspecialcharsbx((string)$name) ?>"
							value="<?= htmlspecialcharsbx((string)$value) ?>">
					<?php endforeach; ?>
				</form>
			<?php endif; ?>
		</div>
	</div>
</div>
<?php if ($retryTarget !== null): ?>
	<script>
		(() => {
			const retryTarget = <?= Json::encode($retryTarget) ?>;
			const retryForm = document.querySelector('[data-id="<?= \CUtil::JSEscape($containerId) ?>-retry"]');
			setTimeout(() => {
				if (retryForm instanceof HTMLFormElement)
				{
					retryForm.submit();
				}
				else
				{
					location.replace(retryTarget);
				}
			}, <?= $retryDelay * 1000 ?>);
		})();
	</script>
<?php endif; ?>
<script>
	BX.ready(() => {
		const baseId = '<?= \CUtil::JSEscape($containerId) ?>-base';
		const node = document.querySelector(`[data-id="${baseId}"] .disk-fe-vo-saving-desc`);
		const text = node?.textContent.trim();
		if (text)
		{
			BX.UI?.Accessibility?.LiveAnnouncer?.announce(text);
		}
	});
</script>
