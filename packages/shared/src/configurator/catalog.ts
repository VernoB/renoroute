import { CONFIGURATOR_CATALOG } from './catalog.data.ts';
import { parseConfiguratorCatalog, type ConfiguratorCatalog } from '../credits/schemas.ts';

export function configuratorCatalog(): ConfiguratorCatalog {
  const parsed = parseConfiguratorCatalog(CONFIGURATOR_CATALOG);
  if (!parsed.ok) {
    throw new Error('configurator catalog failed validation');
  }
  return parsed.value;
}

export function defaultSelections(
  catalog: ConfiguratorCatalog,
  roomId: string,
): Record<string, string> {
  const room = catalog.find((entry) => entry.id === roomId);
  if (!room) {
    return {};
  }
  const selections: Record<string, string> = {};
  for (const surface of room.surfaces) {
    const first = surface.options[0];
    if (first) {
      selections[surface.id] = first.id;
    }
  }
  return selections;
}

export function optionById(catalog: ConfiguratorCatalog, roomId: string, optionId: string) {
  const room = catalog.find((entry) => entry.id === roomId);
  if (!room) {
    return null;
  }
  for (const surface of room.surfaces) {
    const option = surface.options.find((entry) => entry.id === optionId);
    if (option) {
      return { surfaceId: surface.id, option };
    }
  }
  return null;
}
