import { expect, type Page } from '@playwright/test'
import { catalogFixture } from './e2e/fixtures'

export const budgetTestTime = new Date('2027-01-09T15:05:00Z')

export function budgetFixture(amount: number, unconfirmed = false) {
  const base = catalogFixture()
  const summary = { source: 'synthetic', entryKind: 'manual', recordGranularity: 'summary', catchCount: 0 }
  return {
    ...base, version: 14,
    data: {
      ...base.data, fishSpecies: [], facilities: [], zones: [], appMetadata: [], areaMaps: [],
      tripWeatherLocations: [], tripWeatherHours: [], tripWeatherRequests: [],
      lureVisualProfiles: [], temporaryLureColors: [], lureMasterImportHistory: [],
      archivedReviews: [], historyImportBatches: [], budgetSettings: [],
      historicalTrips: [
        { ...summary, externalId: 'old-trip', fishingDate: '2026-12-31', fishingAreaName: '前年の合成釣行' },
        ...(unconfirmed ? [{ ...summary, externalId: 'draft-trip', fishingDate: '2027-01-08', fishingAreaName: '合成川' }] : []),
      ],
      trips: unconfirmed ? [
        { id: 1, fishingDate: '2027-01-09', fishingAreaName: '合成湖', fishingStyle: 'OTHER',
          startedAt: '2027-01-09T00:00:00.000Z', endedAt: '2027-01-09T02:00:00.000Z' },
      ] : [],
      tripExpenses: unconfirmed ? [
        { tripKind: 'summary', tripId: 'draft-trip', transport: 'none', updatedAt: '2027-01-08T03:00:00.000Z' },
      ] : [],
      gearPurchaseEvents: [{ id: 'synthetic-budget-purchase', purchaseDate: '2027-01-09', amountYen: amount, memo: '合成予算購入' }],
    },
  }
}

export async function openStartForm(page: Page, name = '合成開始池') {
  await page.getByRole('button', { name: '新しい釣行を開始' }).click()
  await expect(page.getByLabel('釣行日', { exact: true })).toHaveValue('2027-01-10')
  await page.getByLabel('釣り場', { exact: true }).fill(name)
}
