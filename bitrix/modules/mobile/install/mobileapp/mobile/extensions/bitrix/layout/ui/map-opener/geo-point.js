/**
 * @module layout/ui/map-opener/geo-point
 */
jn.define('layout/ui/map-opener/geo-point', (require, exports, module) => {
	const DECIMAL_NUMBER_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

	class GeoPoint
	{
		constructor({ coords, address })
		{
			this.address = this.prepareAddress(address);
			this.coords = this.prepareCoords(coords);
		}

		prepareCoords(coords)
		{
			if (!coords)
			{
				return null;
			}

			if (Array.isArray(coords))
			{
				coords = {
					lat: coords[0],
					lng: coords[1],
				};
			}

			if (!BX.type.isPlainObject(coords) || !this.hasValidCoordinates(coords))
			{
				console.warn('GeoPoint: invalid coords', coords);

				return null;
			}

			return {
				lat: this.normalizeCoordinate(coords.lat),
				lng: this.normalizeCoordinate(coords.lng),
			};
		}

		normalizeCoordinate(value)
		{
			return BX.type.isString(value) ? value.trim() : value;
		}

		hasValidCoordinates({ lat, lng })
		{
			const latitude = this.toCoordinate(lat);
			const longitude = this.toCoordinate(lng);

			return Number.isFinite(latitude)
				&& Number.isFinite(longitude)
				&& !(latitude === 0 && longitude === 0);
		}

		toCoordinate(value)
		{
			if (typeof value === 'number')
			{
				return value;
			}

			if (BX.type.isString(value) && DECIMAL_NUMBER_PATTERN.test(value.trim()))
			{
				return Number(value.trim());
			}

			return Number.NaN;
		}

		prepareAddress(address)
		{
			if (!address)
			{
				return null;
			}

			if (!BX.type.isString(address))
			{
				console.warn('GeoPoint: invalid address', address);

				return null;
			}

			return address;
		}

		hasCoords()
		{
			return Boolean(this.coords);
		}

		getCoords()
		{
			return this.coords;
		}

		hasAddress()
		{
			return Boolean(this.address);
		}

		getAddress()
		{
			return this.address;
		}
	}

	module.exports = { GeoPoint };

});
