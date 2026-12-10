<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

use Bitrix\Landing\Block;

class StorePaymentBlock extends \Bitrix\Landing\LandingBlock
{
	/**
	 * Returns the markup printed instead of the payment component in edit mode.
	 * @return string
	 */
	public function getEditStub(): string
	{
		return '<div class="g-min-height-200 g-flex-centered"></div>';
	}

	/**
	 * Stops the request right after the payment component. The component restarts the output buffer
	 * of the page and prints the form of the payment system alone, so nothing of the page may be
	 * printed after it.
	 * @param mixed $componentResult Return of the component.
	 * @return void
	 */
	public function finishRequest($componentResult): void
	{
		die();
	}

	/**
	 * Method, which executes just before block.
	 *
	 * @param Block $block Block instance.
	 * @return bool
	 */
	public function beforeView(Block $block): bool
	{
		if ($this->getEditMode())
		{
			return false;
		}

		return true;
	}
}
