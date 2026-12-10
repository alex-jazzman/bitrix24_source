<?php

use Bitrix\Main\HttpContext;
use Bitrix\Main\Localization\Loc;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

class StoreSalesCenterOrderDetails extends \Bitrix\Landing\LandingBlock
{
	public function init(array $params = [])
	{
		$request = HttpContext::getCurrent()->getRequest();
		$this->params['ORDER_ID'] = $request->get('orderId')
			? (int)$request->get('orderId')
			: null;
		$this->params['PAYMENT_ID'] = $request->get('paymentId')
			? (int)$request->get('paymentId')
			: null;

		// todo: need get order hash, or it in the component
	}

	/**
	 * Returns the markup printed instead of the component in edit mode: the details of the order of
	 * a customer are built for the published page only.
	 * @return string
	 */
	public function getEditStub(): string
	{
		Loc::loadMessages(__DIR__ . '/block.php');

		return '<div class="g-min-height-200 g-flex-centered">'
			. '<div class="g-landing-alert">'
			. Loc::getMessage('LANDING_BLOCK_STORE_SALESCENTER_ORDER_DETAIL_ALERT')
			. '</div>'
			. '</div>'
		;
	}
}