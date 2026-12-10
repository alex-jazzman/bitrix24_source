/**
 * @module layout/ui/map-opener
 */
jn.define('layout/ui/map-opener', (require, exports, module) => {
	const { ContextMenu } = require('layout/ui/context-menu');
	const { GeoPoint } = require('layout/ui/map-opener/geo-point');
	const { getServices } = require('layout/ui/map-opener/services');

	const MENU_TEST_ID = 'map-opener';

	/**
	 * @class MapOpener
	 */
	class MapOpener
	{
		constructor(parentWidget = null)
		{
			this.parentWidget = parentWidget || PageManager;

			this.services = getServices();
		}

		/**
		 * @public
		 * @param {?{lat: String, lng: String}} coords
		 * @param {?String} address
		 * @returns {Promise<never>|void}
		 */
		open({ address = null, coords = null })
		{
			const geoPoint = new GeoPoint({ address, coords });

			if (geoPoint.hasAddress() || geoPoint.hasCoords())
			{
				return this.openMenu(geoPoint);
			}

			console.warn('AddressOpener: no address or coordinates');

			return Promise.reject();
		}

		/**
		 * @public
		 * @param {String} address
		 * @returns {Promise | Promise<unknown>}
		 */
		openAddress(address)
		{
			const geoPoint = new GeoPoint({ address });
			if (!geoPoint.hasAddress())
			{
				console.warn('AddressOpener: wrong address.', address);

				return null;
			}

			return this.openMenu(geoPoint);
		}

		/**
		 * @public
		 * @param {{lat: String, lng: String}} coords
		 * @returns {Promise | Promise<unknown>}
		 */
		openCoords(coords)
		{
			const geoPoint = new GeoPoint({ coords });
			if (!geoPoint.hasCoords())
			{
				console.warn('AddressOpener: wrong coords.', coords);

				return null;
			}

			return this.openMenu(geoPoint);
		}

		/**
		 * @public
		 * @param {?{lat: String, lng: String}} coords
		 * @param {?String} address
		 * @returns {Promise}
		 */
		openRoute({ address = null, coords = null })
		{
			const geoPoint = new GeoPoint({ address, coords });

			if (!geoPoint.hasAddress() && !geoPoint.hasCoords())
			{
				console.warn('AddressOpener: no address or coordinates');

				return Promise.reject();
			}

			if (this.getActions(geoPoint, { route: true }).length === 0)
			{
				console.warn('AddressOpener: no service can build a route', geoPoint);

				return Promise.reject();
			}

			return this.openMenu(geoPoint, { route: true });
		}

		openMenu(geoPoint, { route = false } = {})
		{
			return this.getMenu(geoPoint, { route }).show(this.parentWidget);
		}

		getMenu(geoPoint, { route = false } = {})
		{
			return new ContextMenu({
				testId: MENU_TEST_ID,
				actions: this.getActions(geoPoint, { route }),
				params: {
					title: BX.message(route ? 'UI_MAP_OPENER_ROUTE_BACKDROP_TITLE' : 'UI_MAP_OPENER_BACKDROP_TITLE'),
					showCancelButton: true,
					isCustomIconColor: true,
				},
			});
		}

		getActions(geoPoint, { route = false } = {})
		{
			return (
				this.services
					.map((service) => {
						const url = route ? (service.getRouteUrl?.(geoPoint) ?? null) : service.getUrl(geoPoint);
						if (url === null)
						{
							return null;
						}

						return {
							id: service.id,
							title: service.title,
							data: {
								imgUri: service.imgUri,
								svgIcon: service.svgIcon,
							},
							onClickCallback: () => {
								PageManager.openPage({ url });

								return Promise.resolve();
							},
						};
					})
					.filter((service) => service)
			);
		}
	}

	module.exports = {
		MapOpener,
		GeoPoint,
	};
});
