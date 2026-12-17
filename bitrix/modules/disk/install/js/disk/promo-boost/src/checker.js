export class Checker
{
	static isServiceAvailable(_code: string): boolean
	{
		return false;
	}

	/**
	 * @returns {boolean}
	 */
	static isSessionBoostAvailable(): boolean
	{
		return false;
	}

	/**
	 * @deprecated
	 * @returns {false}
	 */
	static shouldShowPromoSessionBoost(): boolean
	{
		return false;
	}
}
