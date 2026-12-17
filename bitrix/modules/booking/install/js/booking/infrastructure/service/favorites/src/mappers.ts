import { type FavoritesDto } from './types';

export const mapDtoToIds = (dto: FavoritesDto): number[] => dto.resources.map(({ id }) => id);
