import { Occupancy } from '../occupancy';

let occupancyInstance: Occupancy | null = null;

export function createOccupancy(runAction: function): Occupancy
{
	if (occupancyInstance instanceof Occupancy)
	{
		return occupancyInstance;
	}

	occupancyInstance = new Occupancy(runAction);

	return occupancyInstance;
}
