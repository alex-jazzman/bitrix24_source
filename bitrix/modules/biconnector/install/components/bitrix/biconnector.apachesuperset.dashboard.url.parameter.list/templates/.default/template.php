<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * @var array $arResult
 * @var CMain $APPLICATION
 */

use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\UI\Toolbar\Facade\Toolbar;
use Bitrix\UI\Buttons;

if (!empty($arResult['ERROR_MESSAGES']))
{
	$APPLICATION->IncludeComponent(
		'bitrix:ui.info.error',
		'',
		[
			'TITLE' => $arResult['ERROR_MESSAGES'][0],
		]
	);

	return;
}

Loader::includeModule('ui');
Extension::load([
	'ui.layout-form',
]);

Toolbar::deleteFavoriteStar();
$APPLICATION->setTitle($arResult['TITLE']);

$articleCode = 22658454;
Toolbar::addButton(
	new Buttons\Button(
		[
			'color' => Buttons\Color::LIGHT_BORDER,
			'size'  => Buttons\Size::MEDIUM,
			'click' => new Buttons\JsCode(
				"top.BX.Helper.show('redirect=detail&code={$articleCode}');"
			),
			'dataset' => [
				'toolbar-collapsed-icon' => Buttons\Icon::INFO,
			],
			'text' => Loc::getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_URL_PARAM_LIST_HELP'),
		]
	)
);
?>

<div class="dashboard-url-param-container">
	<table class="biconnector-url-list-table">
		<caption class="biconnector-url-list-caption">
			<?= htmlspecialcharsbx(Loc::getMessage('BICONNECTOR_APACHE_SUPERSET_DASHBOARD_URL_PARAM_LIST_CAPTION_ARIA')) ?>
		</caption>
		<thead>
			<tr class="biconnector-url-list-header">
				<?php
				foreach ($arResult['COLUMNS'] as $value)
				{
					?>
					<th scope="col" class="biconnector-url-list-cell">
						<div class="biconnector-url-list-text">
							<div class="ui-ctl-label-text"><?= htmlspecialcharsbx($value['title']) ?></div>
						</div>
					</th>
					<?php
				}
				?>
			</tr>
		</thead>
		<?php
		foreach ($arResult['SECTIONS'] as $section)
		{
			?>
			<tbody>
				<tr class="biconnector-url-list-scope-name">
					<th scope="rowgroup" colspan="<?= count($arResult['COLUMNS']) ?>" class="biconnector-url-list-cell">
						<div class="biconnector-url-list-text">
							<div class="ui-ctl-label-text"><?= htmlspecialcharsbx($section['title']) ?></div>
						</div>
					</th>
				</tr>
				<?php
				foreach ($section['rows'] as $row)
				{
					?>
					<tr class="biconnector-url-list-row">
						<?php
						foreach ($row as $columnValue)
						{
							?>
							<td class="biconnector-url-list-cell">
								<div class="biconnector-url-list-text">
									<div class="ui-ctl-label-text"><?= htmlspecialcharsbx($columnValue) ?></div>
								</div>
							</td>
							<?php
						}
						?>
					</tr>
					<?php
				}
				?>
			</tbody>
			<?php
		}
		?>
	</table>
</div>
