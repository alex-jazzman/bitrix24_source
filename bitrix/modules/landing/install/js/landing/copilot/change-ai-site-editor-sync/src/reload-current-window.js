import { Type } from 'main.core';
import { TailwindRuntimeSync } from 'landing.tailwind.runtimesync';

export const reloadCurrentWindow = () => {
	if (Type.isFunction(TailwindRuntimeSync?.reloadWindow))
	{
		TailwindRuntimeSync.reloadWindow(window);

		return;
	}

	window?.location?.reload?.();
};
