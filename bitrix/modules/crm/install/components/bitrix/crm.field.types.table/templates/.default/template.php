<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\UI\Extension;
use Bitrix\UI\Buttons\AirButtonStyle;
use Bitrix\UI\Buttons\Button;
use Bitrix\UI\Buttons\Icon;
use Bitrix\UI\Buttons\Size;

Extension::load([
	'ui.design-tokens',
	'ui.design-tokens.air',
	'ui.icon-set.outline',
	'ui.buttons',
]);

$ownerIcons = [
	'CRM_LEAD' => 'o-lead',
	'CRM_CONTACT' => 'o-contact',
	'CRM_COMPANY' => 'o-company',
	'CRM_DEAL' => 'o-my-deals',
	'CRM_QUOTE' => 'o-quote',
	'ORDER' => 'o-shop-order',
];
?>
<div class="crm-field-types --ui-context-content-light">
	<table class="crm-field-types__table" data-testid="crm-field-types-table">
		<tbody>
		<?php foreach ($arResult['rows'] as $row): ?>
			<?php $entityTestId = strtolower(str_replace('_', '-', $row['entityId'])); ?>
			<tr class="crm-field-types__row" data-testid="crm-field-types-row-<?= htmlspecialcharsbx($entityTestId) ?>">
				<th class="crm-field-types__owner" scope="row">
					<div class="crm-field-types__owner-content">
						<span class="crm-field-types__icon-box" aria-hidden="true">
							<span class="ui-icon-set --<?= $ownerIcons[$row['entityId']] ?> crm-field-types__icon"></span>
						</span>
						<div class="crm-field-types__text">
							<a class="crm-field-types__name" href="<?= htmlspecialcharsbx($row['listUrl']) ?>">
								<?= htmlspecialcharsbx($row['name']) ?>
							</a>
							<?php if ($row['description'] !== ''): ?>
								<p class="crm-field-types__description"><?= htmlspecialcharsbx($row['description']) ?></p>
							<?php endif; ?>
						</div>
					</div>
				</th>
				<td class="crm-field-types__actions">
					<div class="crm-field-types__action-group">
						<?= (new Button([
							'air' => true,
							'text' => Loc::getMessage('CRM_FIELDS_LIST_FIELD'),
							'link' => $row['listUrl'],
							'style' => AirButtonStyle::OUTLINE_ACCENT_2,
							'size' => Size::SMALL,
							'dataset' => ['testid' => 'crm-field-types-list-link-' . $entityTestId],
						]))->setColor(null)->render() ?>
						<?php if ($row['addUrl'] !== null): ?>
							<?= (new Button([
								'air' => true,
								'text' => Loc::getMessage('CRM_FIELDS_ADD_FIELD'),
								'link' => $row['addUrl'],
								'icon' => Icon::ADD_M,
								'style' => AirButtonStyle::TINTED,
								'size' => Size::SMALL,
								'dataset' => ['testid' => 'crm-field-types-add-link-' . $entityTestId],
							]))->setColor(null)->render() ?>
						<?php endif; ?>
					</div>
				</td>
			</tr>
		<?php endforeach; ?>
		</tbody>
	</table>
</div>
