<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\UI\Typography\Headline;
use Bitrix\UI\Typography\Text;

/** @var array $arResult */

$useAirDesign = (bool)($arResult['viewData']['useAirDesign'] ?? false);
?>
<?php if ($useAirDesign): ?>
<?php \Bitrix\Main\UI\Extension::load(['ui.system.typography']); ?>
<div class="bizproc__workflow-info_error --air">
	<div class="bp-workflow-info__title">
		<?= Headline::render(
			size: 'lg',
			wrap: 'truncate',
			className: 'bp-workflow-info__title-text',
			content: (string)($arResult['pageTitle'] ?? ''),
		) ?>
	</div>
	<?php if (!empty($arResult['errors'])): ?>
		<div class="bizproc__workflow-info_error-wrapper">
			<div class="bizproc__workflow-info_error-inner">
				<?php foreach ($arResult['errors'] as $error): ?>
					<?= Text::render(
						tag: 'p',
						className: 'bizproc__workflow-info_error-text',
						content: (string)$error,
					) ?>
				<?php endforeach ?>
				<div class="bizproc__workflow-info_error-img"></div>
			</div>
		</div>
	<?php endif ?>
</div>
<?php else: ?>

<div class="bizproc__workflow-info_error">
	<div class="bp-workflow-info__title">
		<span class="bp-workflow-info__title-inner"><?= htmlspecialcharsbx($arResult['pageTitle'] ?? '') ?></span>
	</div>
	<?php if (!empty($arResult['errors'])): ?>
		<div class="bizproc__workflow-info_error-wrapper">
			<div class="bizproc__workflow-info_error-inner">
				<?php foreach ($arResult['errors'] as $error): ?>
					<p class="bizproc__workflow-info_error-text"><?= htmlspecialcharsbx($error) ?></p>
				<?php endforeach ?>
				<div class="bizproc__workflow-info_error-img"></div>
			</div>
		</div>
	<?php endif ?>
</div>
<?php endif; ?>
