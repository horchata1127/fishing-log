import { expect } from '@playwright/test'

/** Check that stores omitted by the selected format are empty before comparing the full JSON. */
export function expectedNormalJson(state: Record<string, any[]>, version: number) {
  const result = { ...state }
  for (const name of ['sharedLureColors', 'lureColorPhotoLinks', 'lureColorPhotos', 'lurePhotoBlobs']) {
    expect(result[name] ?? [], `legacy fixture ${name}`).toEqual([])
    delete result[name]
  }
  if (version < 14) for (const name of ['tripExpenses', 'gearPurchaseEvents', 'budgetSettings']) {
    expect(result[name], `empty ledger store in v${version}: ${name}`).toEqual([])
    delete result[name]
  }
  if (version < 13) for (const name of ['historicalTrips','archivedReviews','historyImportBatches']) {
    expect(result[name] ?? [], `legacy fixture ${name}`).toEqual([])
    delete result[name]
  }
  if (version < 12) { expect(result.areaMaps ?? []).toEqual([]); delete result.areaMaps }
  if (version < 9) { expect(result.lureMasterImportHistory ?? []).toEqual([]); delete result.lureMasterImportHistory }
  return result
}
