<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/**
 * @var StoreSalesCenterOrderDetails $classBlock
 */
?>
<section class="landing-block u-block-border-none">
	<div class="container g-font-size-13">
		<?php
		$APPLICATION->IncludeComponent(
			'bitrix:salescenter.order.details',
			'.default',
			[
				'ID' => $classBlock->get('ORDER_ID'),
				'PAYMENT_ID' => $classBlock->get('PAYMENT_ID'),
				'TEMPLATE_MODE' => 'lightmode',
				'ACTIVE_DATE_FORMAT' => 'd F Y',
				'ALLOW_SELECT_PAYMENT_PAY_SYSTEM' => 'Y',
				'SHOW_HEADER' => 'Y',
			],
			false
		);
		?>
	</div>
</section>
