<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Landing;
use Bitrix\Main\Loader;
use Bitrix\Crm;
use Bitrix\Main\ModuleManager;

class StoreV3Menu3 extends \Bitrix\Landing\LandingBlock
{
	protected $crmIncluded;

	protected $userAuthorized = false;

	protected $userId;

	protected $userName = '';

	/**
	 * Method, which will be called once time.
	 * @param array Params array.
	 * @return void
	 */
	public function init(array $params = [])
	{
		$this->crmIncluded = Loader::includeModule('crm');
		$this->params = Landing\Hook\Page\Settings::getDataForSite(
			$params['site_id']
		);
		$this->params['SITE_ID'] = $params['site_id'];
		$this->params['LANDING_ID'] = $params['landing_id'];
		$this->params['EDIT_MODE'] = Landing\Landing::getEditMode();

		$this->params['SHOW_CART'] = false;
		$this->params['IS_ORDER_PAGE'] = false;
		$this->params['PATH_TO_BASKET'] = '#system_order';
		if (ModuleManager::isModuleInstalled('sale'))
		{
			$syspages = Landing\Syspage::get($params['site_id']);
			$this->params['PATH_TO_BASKET'] = static::getBasketPath($syspages);
			if (isset($syspages['order']) || isset($syspages['cart']))
			{
				$this->params['SHOW_CART'] = true;
				if (!$this->params['EDIT_MODE'])
				{
					$mainLid = (int)\LandingPubComponent::getMainInstance()['LANDING_ID'];
					$orderLandingId = (int)($syspages['order']['LANDING_ID'] ?? 0);
					$cartLandingId = (int)($syspages['cart']['LANDING_ID'] ?? 0);
					if (
						$mainLid === $orderLandingId
						|| $mainLid === $cartLandingId
					)
					{
						$this->params['IS_ORDER_PAGE'] = true;
					}
				}
			}
		}
	}

	/**
	 * Returns true when the basket line of the block can be shown.
	 * @return bool
	 */
	public function showCart(): bool
	{
		return (bool)$this->get('SHOW_CART');
	}

	/**
	 * Returns true when the floating basket line of the block can be shown: an order page has none.
	 * @return bool
	 */
	public function showCartOutsideOrder(): bool
	{
		return $this->showCart() && !$this->get('IS_ORDER_PAGE');
	}

	/**
	 * Basket link leads to the cart page when the site has one, otherwise to the order page.
	 * @param array $syspages System pages of the site.
	 * @return string
	 */
	protected static function getBasketPath(array $syspages): string
	{
		return isset($syspages['cart']) ? '#system_cart' : '#system_order';
	}

	public function getUserInformation(): ?array
	{
		if (!$this->userAuthorized)
		{
			return null;
		}

		return [
			'USER_NAME' => $this->userName,
			'LAST_ORDER_URL' => $this->getLastOrderUrl(),
		];
	}

	protected function initCurrentUser(): void
	{
		global $USER;

		if (isset($USER) && $USER instanceof \CUser && $USER->IsAuthorized())
		{
			$this->userAuthorized = true;
			$this->userId = (int)$USER->GetID();
			$this->userName = $USER->GetFormattedName();
		}
	}

	protected function getLastOrderUrl(): string
	{
		$orderId = $this->getLastOrderId();
		if ($orderId === null)
		{
			return '#system_order';
		}
		return '';
	}

	protected function getLastOrderId(): ?int
	{
		$result = null;
		if ($this->crmIncluded && $this->userAuthorized)
		{
			$iterator = Crm\Order\TradeBindingCollection::getList([
				'select' => [
					'ORDER_ID',
				],
				'filter' => [
					'=TRADING_PLATFORM.CODE' => 'landing_' . $this->params['SITE_ID'],
					'=ORDER.USER_ID' => $this->userId,
				],
				'order' => ['ORDER_ID' => 'DESC'],
				'limit' => 1,
			]);
			$row = $iterator->fetch();
			if (!empty($row))
			{
				$result = (int)$row['ORDER_ID'];
			}
		}

		return $result;
	}
}
