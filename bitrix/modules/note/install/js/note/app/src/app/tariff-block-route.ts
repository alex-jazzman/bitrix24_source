import { ROUTE_NAME_HOME } from '../router/route-names';

export async function redirectTariffBlockedRoute(router)
{
	if (router.currentRoute.value.name === ROUTE_NAME_HOME)
	{
		return;
	}

	await router.replace({ name: ROUTE_NAME_HOME });
}
