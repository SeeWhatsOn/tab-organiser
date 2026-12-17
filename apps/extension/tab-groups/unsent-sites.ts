import { staysOnThisComputer, type ModelSettings } from '@tab-organiser/ai';

/** The sites whose tabs must be kept from the model: protected ones, if it isn't on this computer. */
export function unsentSites(settings: ModelSettings, protectedSites: string[]): string[] {
  return staysOnThisComputer(settings) ? [] : protectedSites;
}
