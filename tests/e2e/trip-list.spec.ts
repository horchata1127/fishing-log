import { test } from './fixtures'
import { restoreTripList, verifyTripList, verifyTripCountMutations } from '../tripListFixture'

test('trip list counts catches including legacy records and reflects registration, edits and deletion', async ({ page }) => {
  await restoreTripList(page)
  await verifyTripList(page)
  await verifyTripCountMutations(page)
  await page.reload()
  await verifyTripList(page)
})
