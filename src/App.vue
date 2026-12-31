<script setup lang="ts">
import WeatherObservationInput from './components/WeatherObservationInput.vue'
import type { WeatherObservation } from './db/database'
import LureMasterScreen from './components/LureMasterScreen.vue'
import OfflineStatus from './components/OfflineStatus.vue'
import AreaMapManager from './components/AreaMapManager.vue'
import FacilityPicker from './components/FacilityPicker.vue'
import { changeCurrentZone, loadLocationChoices, type CatchLocationSelection } from './utils/tripLocations'
import { offline } from './pwa'
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { initializeFacilityRelease } from './utils/facilityRelease'
import CatchModal from './components/CatchModal.vue'
import VisualDictionaryPanel from './components/VisualDictionaryPanel.vue'
import TripInformationEditor from './components/TripInformationEditor.vue'
import { localCalendarDate, validateCalendarDate } from './utils/calendarDate'
import TripFacilityEditor from './components/TripFacilityEditor.vue'
import FishingScreen from './components/FishingScreen.vue'
import MyLuresScreen from './components/MyLuresScreen.vue'
import TackleManagementScreen from './components/TackleManagementScreen.vue'
import TripTackleSelector from './components/TripTackleSelector.vue'
import FishSpeciesScreen from './components/FishSpeciesScreen.vue'
import HistoryAnalysisScreen from './components/HistoryAnalysisScreen.vue'
import LedgerHome from './components/LedgerHome.vue'
import LedgerRecordsScreen from './components/LedgerRecordsScreen.vue'
import BudgetSettingsEditor from './components/BudgetSettingsEditor.vue'
import TripStartDecision from './components/TripStartDecision.vue'
import TripExpenseEditor from './components/TripExpenseEditor.vue'
import { parseEventDateTime } from './utils/tripEvents'
import { createRetrospectiveTrip, sameDayTrips, validateActualDay } from './utils/ledgerRecords'
import TripDeleteDialog from './components/TripDeleteDialog.vue'
import { getTripDeletionSummary, deleteFishingTrip, type TripDeletionSummary } from './utils/tripDeletion'
import { loadFishChoices, defaultFishSpeciesId } from './utils/fishSpecies'
import { availableTackleSets, updateTripTackles, suggestTackleSetId } from './utils/tackleManagement'
import { budgetStartYear, startBudgetedTrip, type StartDecision } from './utils/ledgerBudget'
import { exportBackup, importBackup } from './utils/backup'
import { photoTableNames } from './utils/lurePhotos'
import { loadLureChoices, deleteCatch, updateCatch, registerCatch, registerRetrospectiveCatch, registerSameAsPrevious,
  type LureOption, type LureSelection, type RecentLure } from './utils/catchRegistration'
import {
  db,
  historyTableNames,
  ledgerTableNames,
  jstDay,
  type TripExpenseKey,
  databaseConnection,
  subscribeDatabaseConnection,
  type LostDistance,
  type ActionLength,
  type CatchRecord,
  type FishingStyle,
  type FishingTrip,
  type TripEvent,
  type TripEventType,
  type TackleSet,
  type FishSpecies,
  type VisualColorSnapshot,
} from './db/database'

type Screen = 'home' | 'new-trip' | 'fishing' | 'my-lures' | 'tackles' | 'fish-species' | 'lure-master' | 'history-analysis' | 'ledger-gear' | 'ledger-summary'
const expenseTrip = ref<TripExpenseKey>()
const budgetEditingYear = ref<number>()
const startDecision = shallowRef<StartDecision>()
const startError = ref('')
const startUsesJstDate = ref(false)
const ledgerYear = ref<string>()
const ledgerEntryId = ref<string>()
const importedSummaryId = ref<string>()
function openLedgerRecords(kind: 'gear' | 'summary', id?: string) {
  ledgerEntryId.value = id
  screen.value = kind === 'gear' ? 'ledger-gear' : 'ledger-summary'
}
function openHistoryAnalysis(id?: string) {
  importedSummaryId.value = id
  screen.value = 'history-analysis'
}
const retrospectiveTrip = ref(false), retrospectiveCatch = ref(false)
const actualStart = ref(''), actualEnd = ref(''), actualCatchTime = ref('')
const retrospectiveCandidates = shallowRef<Awaited<ReturnType<typeof sameDayTrips>>>()
const homeMapManagerOpen = ref(false)
const connectionState = ref(databaseConnection.state)
const unsubscribeConnection = subscribeDatabaseConnection(state => { connectionState.value = state })
onUnmounted(unsubscribeConnection)
const catalogPanel = ref<{ busy: boolean; preview: unknown } | null>(null)
const backingUp = ref(false)
const fishChoices = ref<FishSpecies[]>([])
const catchFishSpeciesId = ref<string>()
const catchFishSize = ref('')
const availableSets = ref<TackleSet[]>([])
const tripSetSelection = ref<number[]>([])
const catchTackleOptions = ref<TackleSet[]>([])
const catchTackleSetId = ref<number | undefined>()
const editingTripTackles = ref(false)
const savingTrip = ref(false)
const newTripFacilityId = ref<string>(), newTripZoneId = ref<string>()
const catchZoneId = ref<string>(), catchLocation = ref<CatchLocationSelection>()
const catchAreaChanged = ref(false)
const locationBusy = ref(false), savingLocation = ref(false), locationRefresh = ref(0)
const editingTripFacility = ref(false)
const editingTripInformation = ref(false)

const myLureOptions = ref<LureOption[]>([])
const catalogOptions = ref<LureOption[]>([])
const recentLures = ref<RecentLure[]>([])
const previousLureModel = ref<{ id: number; name: string }>()
const savingCatch = ref(false)
const restoringData = ref(false)
const tripDeletionSummary = ref<TripDeletionSummary | null>(null)
const preparingTripDeletion = ref(false)
const deletingTrip = ref(false)
const tripDeletionError = ref('')
const tripDeletionNotice = ref('')

async function requestTripDeletion() {
  const id = currentTrip.value?.id
  if (!id || tripDeletionSummary.value || preparingTripDeletion.value || deletingTrip.value || savingCatch.value || savingTrip.value ||
      showCatchForm.value || editingTripTackles.value) return
  preparingTripDeletion.value = true
  tripDeletionError.value = ''
  tripDeletionNotice.value = ''
  try {
    const summary = await getTripDeletionSummary(id)
    if (screen.value === 'fishing' && currentTrip.value?.id === id) tripDeletionSummary.value = summary
  } catch (error) {
    alert(error instanceof Error ? error.message : '削除対象を確認できませんでした。')
  } finally { preparingTripDeletion.value = false }
}

function cancelTripDeletion() {
  if (deletingTrip.value) return
  tripDeletionSummary.value = null
  tripDeletionError.value = ''
}

async function confirmTripDeletion() {
  const summary = tripDeletionSummary.value
  if (!summary || deletingTrip.value) return
  deletingTrip.value = true
  tripDeletionError.value = ''
  try {
    await deleteFishingTrip(summary.trip.id, summary)
  } catch (error) {
    tripDeletionError.value = error instanceof Error ? error.message : 'データベースへのアクセスに失敗しました。'
    deletingTrip.value = false
    return
  }
  // The transaction has committed. Leave the deleted detail even if refresh fails.
  tripDeletionSummary.value = null
  goHome()
  pendingCaughtAt.value = null
  catchSelection.value = null
  catchTackleSetId.value = undefined
  myLureOptions.value = []
  recentLures.value = []
  tripDeletionNotice.value = '釣行と関連記録を削除しました。'
  try {
    await loadMyLureOptions()
  } catch (error) {
    console.error('削除後の画面更新に失敗しました', error)
    tripDeletionNotice.value = '削除は完了しました。画面の更新に失敗したため、再読み込みしてください。'
  } finally { deletingTrip.value = false }
}

function openMyLures() {
  screen.value = 'my-lures'
}

async function backupData() {
  if (restoringData.value) return
  backingUp.value = true
  try {
    await exportBackup()
  } catch (error) {
    console.error('バックアップに失敗しました', error)
    alert('バックアップに失敗したで。')
  } finally { backingUp.value = false }
}

async function restoreData(event: Event) {
  const input = event.target as HTMLInputElement
  if (restoringData.value) {
    input.value = ''
    return
  }
  const file = input.files?.[0]

  if (!file) {
    return
  }

  const ok = confirm(
    'バックアップから復元すると、現在の釣行・釣果・ルアー・魚種・タックルなどの記録は置き換わるで。\n旧釣行・反省会・移行履歴、気象地点・気象データ・取得履歴も置き換わるで。旧形式に含まれない記録は消去されるで。\n釣行費用・釣具購入・年度予算・予算変更履歴も置き換わるで。元帳を含まない旧形式では、現在の元帳がすべて消去されるで。\n現在のデータを保存するには、キャンセルしてホームの「データをバックアップ」を使ってな。写真のバックアップは写真管理から別に行えるで。\n端末に追加した施設・エリアは残して、バックアップに含まれる施設・エリアを追加するで。\n同じ施設・エリアIDで内容が違う場合は、何も変更せず復元を中止するで。公式マスターは古い状態には戻さへん。\nほんまに復元する？'
  )

  if (!ok) {
    input.value = ''
    return
  }

  restoringData.value = true
  try {
    await importBackup(file)
  } catch (error) {
    console.error('復元に失敗しました', error)

    const message =
      error instanceof Error
        ? error.message
        : 'バックアップの復元に失敗しました'

    alert(message)
    input.value = ''
    restoringData.value = false
    return
  }

  // 復元済みDBに、以前開いていた釣行や入力状態を持ち越さない。
  input.value = ''
  goHome()
  pendingCaughtAt.value = null
  catchSelection.value = null
  catchTackleSetId.value = undefined
  fishChoices.value = []
  catchFishSpeciesId.value = undefined
  catchFishSize.value = ''
  catchTackleOptions.value = []
  availableSets.value = []
  tripSetSelection.value = []
  editingTripTackles.value = false
  catchLureName.value = ''
  catchLureColor.value = ''
  catchRange.value = ''
  catchRetrieveSpeed.value = ''
  catchAction.value = ''
  catchActionLength.value = 'normal'
  ledgerYear.value = undefined
  myLureOptions.value = []
  catalogOptions.value = []
  recentLures.value = []
  try {
    await loadMyLureOptions()
    alert('バックアップから復元したで！')
  } catch (error) {
    console.error('復元後の画面更新に失敗しました', error)
    alert('データの復元は完了したで。画面の更新に失敗したので、再読み込みしてな。')
  } finally {
    restoringData.value = false
  }
}

function openLureDetail(id: number) {
  console.log('選択したマイルアーID:', id)
}

const screen = ref<Screen>('home')

const catches = ref<CatchRecord[]>([])
const tripEvents = ref<TripEvent[]>([])
const currentTrip = ref<FishingTrip | null>(null)

// 新規釣行
const newTripArea = ref('')
const newTripDate = ref(localCalendarDate())
const newTripStyle = ref<FishingStyle>('AREA_TROUT')
const newTripWeather = ref('')

// 釣果入力
const showCatchForm = ref(false)
const editingCatch = ref<CatchRecord | null>(null)
const catchResultType = ref<'catch' | 'lost'>('catch')
const catchLostDistance = ref<LostDistance | undefined>()
const recordStatus = ref('')
const catchMemo = ref('')
const catchObservation = ref<WeatherObservation>()
const previousObservation = computed(() => [...tripEvents.value.map(e => ({ time: new Date(e.occurredAt).getTime(), value: e.weatherObservation })), ...catches.value.map(c => ({ time: new Date(c.caughtAt).getTime(), value: c.weatherObservation }))].filter(e => e.value).sort((a,b) => b.time-a.time)[0]?.value)
const pendingCaughtAt = ref<Date | null>(null)
const catchLureName = ref('')
const catchLureColor = ref('')
const catchRange = ref('')
const catchRetrieveSpeed = ref('')
const catchAction = ref('')
const catchActionLength = ref<ActionLength | undefined>('normal')
const catchSelection = ref<LureSelection | null>(null)
const catchVisualSnapshot = ref<VisualColorSnapshot | null>(null)
const catchVisualDirty = ref(false)
const dictionaryOpen = ref(false), dictionarySource = ref<CatchRecord>()
async function openVisualDictionary(record?: CatchRecord) {
  try { await loadMyLureOptions(); dictionarySource.value = record; dictionaryOpen.value = true }
  catch (error) { alert(error instanceof Error ? error.message : String(error)) }
}
async function dictionaryUpdated() { await Promise.all([loadMyLureOptions(), loadCatches()]) }
const catchVisualCategory = computed(() => {
  const selection = catchSelection.value
  if (selection?.kind === 'manual') return 'その他'
  const option = selection?.kind === 'owned' ? myLureOptions.value.find(l => l.id === selection.myLureId)
    : catalogOptions.value.find(l => l.variantId === (selection?.kind === 'catalog' || selection?.kind === 'linked' ? selection.variantId : editingCatch.value?.lureVariantId))
  return option?.category ?? 'その他'
})
function updateVisualSnapshot(value: VisualColorSnapshot | null) {
  catchVisualSnapshot.value = value
  catchVisualDirty.value = true
}

function selectLure(selection: LureSelection) {
  const keepManualAppearance = selection.kind === 'manual' && !catchSelection.value && !editingCatch.value?.lureVariantId && !editingCatch.value?.lureId
  catchSelection.value = selection
  if (keepManualAppearance) return
  catchVisualSnapshot.value = null
  catchVisualDirty.value = true
}

async function loadCatches() {
  if (!currentTrip.value?.id) {
    catches.value = []
    return
  }

  catches.value = await db.catches
    .where('tripId')
    .equals(currentTrip.value.id)
    .sortBy('caughtAt')
}

async function loadTripEvents() {
  const tripId = currentTrip.value?.id
  tripEvents.value = tripId
    ? await db.tripEvents.where('tripId').equals(tripId).sortBy('occurredAt')
    : []
}

async function recordTripEvent(type: TripEventType) {
  const tripId = currentTrip.value?.id
  if (!tripId || currentTrip.value?.endedAt) return
  // ボタンを押した瞬間の時刻を使う
  const occurredAt = new Date()
  try {
    await db.tripEvents.add({ tripId, type, occurredAt })
    await loadTripEvents()
  } catch (error) {
    console.error('イベント記録に失敗しました', error)
    alert('記録できへんかった。もう一度試してな。')
  }
}

async function loadMyLureOptions() {
  const options = await loadLureChoices(currentTrip.value?.id)
  myLureOptions.value = options.owned
  catalogOptions.value = options.catalog
  recentLures.value = options.recent
  previousLureModel.value = options.previousModel
}

async function openNewTrip(retrospective = false) {
  retrospectiveTrip.value = retrospective
  startDecision.value = undefined
  startError.value = ''
  retrospectiveCandidates.value = undefined
  actualStart.value = ''; actualEnd.value = ''
  newTripFacilityId.value = undefined; newTripZoneId.value = undefined
  newTripArea.value = ''
  const today = jstDay(new Date())
  startUsesJstDate.value = !retrospective && Number(today.slice(0, 4)) >= budgetStartYear
  newTripDate.value = retrospective || startUsesJstDate.value ? today : localCalendarDate()
  newTripStyle.value = 'AREA_TROUT'
  newTripWeather.value = ''
  tripSetSelection.value = []
  try {
    availableSets.value = await availableTackleSets()
    screen.value = 'new-trip'
  } catch (error) { alert(error instanceof Error ? error.message : String(error)) }
}

async function startTrip(confirmedSeparate = false, approval?: string) {
  if (savingTrip.value || locationBusy.value) return
  if (!newTripFacilityId.value && !newTripArea.value.trim()) {
    alert('釣り場を入力してな！')
    return
  }

  startDecision.value = undefined
  startError.value = ''
  const today = jstDay(new Date())
  if (!retrospectiveTrip.value && Number(today.slice(0, 4)) >= budgetStartYear) {
    newTripDate.value = today
    startUsesJstDate.value = true
  }
  const trip: FishingTrip = {
    fishingAreaName: newTripArea.value.trim(),
    fishingDate: newTripDate.value,
    fishingStyle: newTripStyle.value,
    weather: newTripWeather.value || undefined,
    startedAt: new Date(),
    tackleSetIds: [...tripSetSelection.value],
    ...(newTripFacilityId.value ? { facilityId: newTripFacilityId.value } : {}),
    ...(newTripZoneId.value ? { currentZoneId: newTripZoneId.value } : {}),
  }
  savingTrip.value = true
  try {
    validateCalendarDate(trip.fishingDate)
    if (trip.facilityId) {
      const selected = await loadLocationChoices(trip.facilityId)
      trip.fishingAreaName = selected.facility!.name
    }
    if (retrospectiveTrip.value) {
      trip.startedAt = parseEventDateTime(actualStart.value)
      trip.endedAt = parseEventDateTime(actualEnd.value)
      validateActualDay(trip.fishingDate)
      const candidates = await sameDayTrips(trip.fishingDate)
      const reviewedCandidates = JSON.stringify(candidates)
      if (candidates.length && (!confirmedSeparate || reviewedCandidates !== JSON.stringify(retrospectiveCandidates.value))) {
        retrospectiveCandidates.value = candidates
        return
      }
      const id = await createRetrospectiveTrip(trip, reviewedCandidates)
      currentTrip.value = { ...trip, id }
    } else {
      const result = await startBudgetedTrip(trip, approval)
      if (result.kind !== 'started') {
        startDecision.value = result
        return
      }
      currentTrip.value = result.trip
    }
    catches.value = []
    tripEvents.value = []
    screen.value = 'fishing'
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (retrospectiveTrip.value) alert(message)
    else startError.value = `開始できませんでした。 ${message} もう一度開始操作をお試しください。`
  }
  finally { savingTrip.value = false }
}

async function editTripTackles() {
  if (!currentTrip.value || currentTrip.value.endedAt) return
  try {
    availableSets.value = await availableTackleSets()
    tripSetSelection.value = [...(currentTrip.value.tackleSetIds ?? [])]
    editingTripTackles.value = true
  } catch (error) { alert(error instanceof Error ? error.message : String(error)) }
}

async function saveTripTackles() {
  if (savingTrip.value || !currentTrip.value?.id) return
  savingTrip.value = true
  try {
    // 停止済みのセットは候補から除外。変更画面で確認して保存する。
    const allowed = new Set(availableSets.value.map(set => set.id))
    const ids = tripSetSelection.value.filter(id => allowed.has(id))
    await updateTripTackles(currentTrip.value.id, ids)
    currentTrip.value = { ...currentTrip.value, tackleSetIds: ids }
    editingTripTackles.value = false
  } catch (error) { alert(error instanceof Error ? error.message : String(error)) }
  finally { savingTrip.value = false }
}

async function openTrip(trip: FishingTrip) {
  currentTrip.value = trip

  await loadCatches()
  await loadTripEvents()

  screen.value = 'fishing'
}

async function editCatch(record: CatchRecord) {
  if (savingCatch.value || showCatchForm.value || locationBusy.value || !currentTrip.value?.id) return
  retrospectiveCatch.value = false
  try {
    await loadMyLureOptions()
    fishChoices.value = await loadFishChoices()
    if (record.fishSpeciesId && !fishChoices.value.some(f => f.fish_id === record.fishSpeciesId)) {
      const retained = await db.fishSpecies.get(record.fishSpeciesId)
      if (retained) fishChoices.value.push(retained)
    }
    catchTackleOptions.value = await availableTackleSets(currentTrip.value)
    if (record.tackleSetId && !catchTackleOptions.value.some(t => t.id === record.tackleSetId)) {
      const retained = await db.tackleSets.get(record.tackleSetId)
      if (retained) catchTackleOptions.value.push(retained)
    }
    catchResultType.value = record.resultType ?? "catch"
    catchLostDistance.value = record.lostDistance
    editingCatch.value = record
    catchVisualSnapshot.value = record.visualColorSnapshot ? JSON.parse(JSON.stringify(record.visualColorSnapshot)) : null
    catchVisualDirty.value = false
    pendingCaughtAt.value = new Date(record.caughtAt)
    catchSelection.value = null
    catchLureName.value = record.lureName ?? ''
    catchLureColor.value = record.lureColor ?? ''
    catchRange.value = record.rangeLevel ?? ''
    catchRetrieveSpeed.value = record.retrieveSpeed ?? ''
    catchAction.value = record.action ?? ''
    catchActionLength.value = record.actionLength
    catchMemo.value = record.memo ?? ''
    catchObservation.value = record.weatherObservation ? JSON.parse(JSON.stringify(record.weatherObservation)) : undefined
    catchFishSpeciesId.value = record.fishSpeciesId
    catchFishSize.value = record.fishSizeCm === undefined ? '' : String(record.fishSizeCm)
    catchTackleSetId.value = record.tackleSetId
    catchZoneId.value = record.zoneId
    catchAreaChanged.value = false
    catchLocation.value = { expectedFacilityId: currentTrip.value.facilityId, expectedCurrentZoneId: currentTrip.value.currentZoneId, zoneId: record.zoneId }
    showCatchForm.value = true
  } catch (error) { alert(error instanceof Error ? error.message : String(error)) }
}

async function addCatch(retrospective = false) {
  if (savingCatch.value || showCatchForm.value || locationBusy.value || savingLocation.value) return
  retrospectiveCatch.value = retrospective
  actualCatchTime.value = ''
  /*
   * 「釣れた！」を押した瞬間に時刻を確保。
   * 入力に時間がかかっても、この時刻は変わらない。
   */
  catchResultType.value = "catch"
  catchLostDistance.value = undefined
  editingCatch.value = null
  catchMemo.value = ''
  catchObservation.value = undefined
  catchVisualSnapshot.value = null
  catchVisualDirty.value = false
  pendingCaughtAt.value = retrospective ? new Date(NaN) : new Date()

  catchSelection.value = null
  catchLureName.value = ''
  catchLureColor.value = ''
  catchRange.value = ''
  catchRetrieveSpeed.value = ''
  catchAction.value = ''
  catchActionLength.value = 'normal'

  try {
    const trip = currentTrip.value?.id ? await db.trips.get(currentTrip.value.id) : undefined
    if (!trip || !!trip.endedAt !== retrospective) throw new Error('現在の釣行状態ではこの操作を行えません。')
    await loadLocationChoices(trip.facilityId, trip.currentZoneId)
    currentTrip.value = trip
    catchZoneId.value = trip.currentZoneId
    catchAreaChanged.value = false
    catchLocation.value = { expectedFacilityId: trip.facilityId, expectedCurrentZoneId: trip.currentZoneId, zoneId: trip.currentZoneId }
    await loadMyLureOptions()
    fishChoices.value = await loadFishChoices()
    catchFishSpeciesId.value = !retrospective && trip.fishingStyle === 'AREA_TROUT' ? defaultFishSpeciesId(fishChoices.value) : undefined
    catchFishSize.value = ''
    catchTackleOptions.value = await availableTackleSets(currentTrip.value ?? undefined)
    catchTackleSetId.value = suggestTackleSetId(catches.value, catchTackleOptions.value)
    showCatchForm.value = true
  } catch (error) {
    pendingCaughtAt.value = null
    alert(error instanceof Error ? error.message : 'ルアー候補を読み込めませんでした。')
  }
}

async function removeCatch(record: CatchRecord) {
  if (savingCatch.value || !record.id || !currentTrip.value?.id) return
  if (!confirm(`${record.resultType === 'lost' ? 'バラシ' : 'キャッチ'}記録を削除しますか？`)) return
  savingCatch.value = true
  try { await deleteCatch(record.id, currentTrip.value.id); await loadCatches(); recordStatus.value = '記録を削除しました' }
  catch (error) { alert(error instanceof Error ? error.message : String(error)) }
  finally { savingCatch.value = false }
}

async function saveCatch() {
  await commitCatch(false)
}

async function saveSameAsPrevious() {
  await commitCatch(true)
}

async function commitCatch(sameAsPrevious: boolean) {
  if (savingCatch.value || locationBusy.value || savingLocation.value || !currentTrip.value?.id || !pendingCaughtAt.value) return
  savingCatch.value = true
  try {
    if (sameAsPrevious) {
      await registerSameAsPrevious(currentTrip.value.id, pendingCaughtAt.value, catchLocation.value ? { ...catchLocation.value, zoneId: catchZoneId.value } : undefined, { weatherObservation: catchObservation.value ? JSON.parse(JSON.stringify(catchObservation.value)) as WeatherObservation : undefined, resultType: catchResultType.value, lostDistance: catchResultType.value === "lost" ? catchLostDistance.value : undefined })
    } else {
      const selection = catchSelection.value?.kind === 'manual' || !catchSelection.value
        ? { kind: 'manual' as const, lureName: catchLureName.value, lureColor: catchLureColor.value }
        : catchSelection.value
      const input = { weatherObservation: catchObservation.value ? JSON.parse(JSON.stringify(catchObservation.value)) as WeatherObservation : undefined, resultType: catchResultType.value, lostDistance: catchResultType.value === "lost" ? catchLostDistance.value : undefined, tripId: currentTrip.value.id, caughtAt: retrospectiveCatch.value ? parseEventDateTime(actualCatchTime.value) : pendingCaughtAt.value,
        ...(catchVisualDirty.value ? { visualColorSnapshot: catchVisualSnapshot.value ? JSON.parse(JSON.stringify(catchVisualSnapshot.value)) as VisualColorSnapshot : null } : {}),
        location: editingCatch.value && (!catchAreaChanged.value || (catchZoneId.value === editingCatch.value.zoneId && !(catchZoneId.value === undefined && editingCatch.value.locationSnapshot?.zoneName))) ? undefined : catchLocation.value ? { ...catchLocation.value, zoneId: catchZoneId.value } : undefined,
        tackleSetId: catchTackleSetId.value,
        fishSpeciesId: catchFishSpeciesId.value,
        fishSizeCm: catchFishSize.value.trim() ? Number(catchFishSize.value) : undefined,
        rangeLevel: catchRange.value || undefined, retrieveSpeed: catchRetrieveSpeed.value || undefined,
        action: editingCatch.value && catchAction.value === (editingCatch.value.action ?? '') ? editingCatch.value.action : catchAction.value || undefined,
        ...(catchActionLength.value === undefined ? {} : { actionLength: catchActionLength.value }), memo: catchMemo.value || undefined }
      if (editingCatch.value?.id) {
        await updateCatch(editingCatch.value.id, { ...input,
          resultType: catchResultType.value === (editingCatch.value.resultType ?? 'catch') ? editingCatch.value.resultType : catchResultType.value,
          rangeLevel: catchRange.value === (editingCatch.value.rangeLevel ?? '') ? editingCatch.value.rangeLevel : input.rangeLevel,
          retrieveSpeed: catchRetrieveSpeed.value === (editingCatch.value.retrieveSpeed ?? '') ? editingCatch.value.retrieveSpeed : input.retrieveSpeed,
          memo: catchMemo.value === (editingCatch.value.memo ?? '') ? editingCatch.value.memo : input.memo,
        }, catchSelection.value ? selection : undefined, editingCatch.value)
      } else if (retrospectiveCatch.value) await registerRetrospectiveCatch(input, selection)
      else await registerCatch(input, selection)
    }
  } catch (error) {
    alert(error instanceof Error ? error.message : '釣果の保存に失敗しました。')
    savingCatch.value = false
    return
  }
  recordStatus.value = catchResultType.value === "lost" ? "バラシ登録完了" : "キャッチ登録完了"
  showCatchForm.value = false
  editingCatch.value = null
  pendingCaughtAt.value = null
  catchSelection.value = null
  catchTackleSetId.value = undefined
  try {
    await Promise.all([loadCatches(), loadMyLureOptions()])
  } catch (error) {
    console.error('保存後の画面更新に失敗しました', error)
    alert('釣果は保存済みです。画面を再読み込みしてください。')
  } finally {
    savingCatch.value = false
  }
}

function cancelCatch() {
  if (locationBusy.value || savingLocation.value) return
  if (savingCatch.value) return
  showCatchForm.value = false
  editingCatch.value = null
  pendingCaughtAt.value = null
  catchSelection.value = null
  catchTackleSetId.value = undefined
}

async function endTrip() {
  if (locationBusy.value || savingLocation.value) return
  if (!currentTrip.value?.id) {
    return
  }

  const ok = confirm('この釣行を終了する？')

  if (!ok) {
    return
  }

  const endedAt = new Date()

  await db.trips.update(currentTrip.value.id, {
    endedAt,
  })

  currentTrip.value = null
  catches.value = []
  tripEvents.value = []

  screen.value = 'home'
}

function goHome() {
  if (locationBusy.value || savingLocation.value) return
  currentTrip.value = null
  catches.value = []
  tripEvents.value = []
  showCatchForm.value = false
  editingTripTackles.value = false

  screen.value = 'home'
}

async function deleteAllData() {
  const ok = confirm(
    '開発用データを全部削除するで。\n釣行・釣果・マイルアー・タックル・魚種・釣行費用・釣具購入・予算設定と変更履歴も全部消えるで。\nほんまに削除する？'
  )

  if (!ok) {
    return
  }

  await db.transaction(
    'rw',
    [
      db.trips,
      db.catches,
      db.tripEvents,
      db.tripWeatherLocations,
      db.tripWeatherHours,
      db.tripWeatherRequests,
      db.lureManufacturers,
      db.lureSeries,
      db.lureModels,
      db.lureVariants,
      db.myLures,
      db.rods,
      db.reels,
      db.lines,
      db.tackleSets,
      db.fishSpecies,
      ...photoTableNames.map(name => db.table(name)),
      ...historyTableNames.map(name => db.table(name)),
      ...ledgerTableNames.map(name => db.table(name)),
    ],
    async () => {
      await db.catches.clear()
      await db.tackleSets.clear()
      await db.fishSpecies.clear()
      await db.reels.clear()
      await db.rods.clear()
      await db.lines.clear()
      await db.tripEvents.clear()
      await db.tripWeatherHours.clear()
      await db.tripWeatherRequests.clear()
      await db.tripWeatherLocations.clear()
      await db.myLures.clear()
      await db.lureVariants.clear()
      await db.lureModels.clear()
      await db.lureSeries.clear()
      await db.lureManufacturers.clear()
      await db.trips.clear()
      for (const name of photoTableNames) await db.table(name).clear()
      for (const name of historyTableNames) await db.table(name).clear()
      for (const name of ledgerTableNames) await db.table(name).clear()
    }
  )

  currentTrip.value = null
  catches.value = []
  myLureOptions.value = []
  tripEvents.value = []

  screen.value = 'home'
}

const initializingFacilityRelease = ref(true)
const facilityReleaseError = ref<string>()
onMounted(async () => {
  facilityReleaseError.value = await initializeFacilityRelease()
  initializingFacilityRelease.value = false
})
async function selectCurrentZone(zoneId: string | undefined) {
  if (!currentTrip.value?.id || savingLocation.value) return
  savingLocation.value = true
  try {
    await changeCurrentZone(currentTrip.value.id, zoneId, currentTrip.value.currentZoneId)
    currentTrip.value = (await db.trips.get(currentTrip.value.id)) ?? null
  } catch (error) { alert(error instanceof Error ? error.message : String(error)) }
  finally { savingLocation.value = false; locationRefresh.value++ }
}
function facilityLinked(trip: FishingTrip) {
  currentTrip.value = trip; locationRefresh.value++; editingTripFacility.value = false
}

function tripInformationSaved(trip: FishingTrip) {
  currentTrip.value = trip
  editingTripInformation.value = false
}
</script>

<template>
  <p v-if="facilityReleaseError" role="alert">{{ facilityReleaseError }}</p>
  <p v-if="restoringData" role="status">バックアップを復元しています…</p>
  <main class="app" :inert="initializingFacilityRelease || restoringData || offline.updating" :aria-busy="initializingFacilityRelease || restoringData || offline.updating">
    <OfflineStatus :safe="!initializingFacilityRelease && (screen === 'home' || screen === 'lure-master') && !expenseTrip && !budgetEditingYear && !homeMapManagerOpen && !dictionaryOpen && !editingTripFacility && !editingTripInformation && !locationBusy && !savingLocation && !backingUp && !catalogPanel?.busy && !catalogPanel?.preview && !restoringData && !savingTrip && !savingCatch && !preparingTripDeletion && !deletingTrip && !tripDeletionSummary && !showCatchForm && !editingTripTackles" />
    <p v-if="connectionState === 'changed'" role="alert">別の画面でデータベースが更新されたため、この画面からは保存できません。入力中の内容をメモしてから、この画面を手動で再読み込みしてください。</p>
    <p v-else-if="connectionState === 'blocked'" role="alert">別のFishing Log画面がデータベースの更新を待たせています。その画面の入力を保存して閉じてください。自動で再読み込みはしません。</p>
    <!-- ホーム -->
    <template v-if="screen === 'home'">
      <p v-if="tripDeletionNotice" role="status">{{ tripDeletionNotice }}</p>
      <header class="header home-header">
        <div>
          <h1>🎣 Fishing Log</h1>
        </div>
      </header>

      <LedgerHome v-model:year="ledgerYear" @open-trip="openTrip" @expense="expenseTrip = $event"
        @open-record="openLedgerRecords" @open-imported="openHistoryAnalysis" @open-budget="budgetEditingYear = $event">
        <div class="home-actions" role="group" aria-label="活動の登録">
          <button class="primary-button" @click="openNewTrip()">＋ 新しい釣行を開始</button>
          <button type="button" class="secondary-button" @click="openLedgerRecords('summary')">実施済みの釣行を登録</button>
          <button type="button" class="secondary-button" @click="openLedgerRecords('gear')">釣具購入</button>
        </div>
      </LedgerHome>

      <section class="card home-tools" aria-labelledby="home-tools-title">
        <h2 id="home-tools-title">分析・マスター管理</h2>
        <div class="home-tool-links">
          <button class="secondary-button" @click="openHistoryAnalysis()">釣行分析・大反省会</button>
          <button class="secondary-button" @click="openMyLures">🎣 マイルアー</button>
          <button type="button" class="secondary-button" aria-label="エリアマップ管理" @click="homeMapManagerOpen = true">🗺️ エリアマップ管理</button>
          <button class="secondary-button" @click="openVisualDictionary()">ビジュアルカラー辞書</button>
          <button class="secondary-button" @click="screen = 'tackles'">タックル管理</button>
          <button class="secondary-button" @click="screen = 'fish-species'">魚種マスター管理</button>
          <button class="secondary-button" @click="screen = 'lure-master'">ルアーマスター管理</button>
        </div>
      </section>
      <AreaMapManager v-if="homeMapManagerOpen" @close="homeMapManagerOpen = false" />

      <section class="card home-tools" aria-labelledby="home-data-title">
        <h2 id="home-data-title">データ管理</h2>
        <div class="home-tool-links">
          <button class="backup-button" @click="backupData">📦 データをバックアップ</button>
          <label class="restore-button">
            📥 バックアップから復元
            <input class="restore-input" data-testid="restore-backup" type="file" accept=".json,application/json" @change="restoreData" />
          </label>
        </div>
        <small class="photo-backup-note">NOAの写真は、ビジュアルカラー辞書の写真管理から別にバックアップできます。</small>
        <button class="delete-button" @click="deleteAllData">開発用：全データ削除</button>
      </section>
    </template>

    <!-- マイルアー -->
    <LureMasterScreen v-else-if="screen === 'lure-master'" ref="catalogPanel" @back="goHome" />
    <MyLuresScreen v-else-if="screen === 'my-lures'" @back="goHome" @select-lure="openLureDetail" />
    <TackleManagementScreen v-else-if="screen === 'tackles'" @back="goHome" />
    <FishSpeciesScreen v-else-if="screen === 'fish-species'" @back="goHome" />
    <HistoryAnalysisScreen v-else-if="screen === 'history-analysis'" :initial-summary-id="importedSummaryId" @back="goHome" @open-trip="openTrip" @expense="expenseTrip = ['summary', $event]" />
    <LedgerRecordsScreen v-else-if="screen === 'ledger-gear' || screen === 'ledger-summary'" :mode="screen === 'ledger-gear' ? 'gear' : 'summary'"
      :initial-entry-id="ledgerEntryId" @back="goHome" @expense="expenseTrip = $event" @detail="ledgerEntryId = undefined; openNewTrip(true)" />

    <!-- 新規釣行 -->
    <template v-else-if="screen === 'new-trip'">
      <button class="back-button" :disabled="savingTrip || locationBusy || savingLocation" @click="retrospectiveTrip ? screen = 'ledger-summary' : goHome()">← 戻る</button>

      <header class="page-header">
        <p v-if="!retrospectiveTrip" class="app-name">NEW FISHING TRIP</p>
        <h1>{{ retrospectiveTrip ? '実施済みの詳細釣行' : '新しい釣行' }}</h1>
      </header>

      <section class="card form-card">
        <FacilityPicker v-model:facility-id="newTripFacilityId" v-model:zone-id="newTripZoneId" :disabled="savingTrip" @busy="locationBusy = $event" />
        <label>
          <span>釣行日</span>

          <input v-model="newTripDate" type="date" :readonly="startUsesJstDate" :aria-describedby="startUsesJstDate ? 'start-date-note' : undefined"
            @input="retrospectiveCandidates = undefined" />
        </label>
        <small v-if="startUsesJstDate" id="start-date-note">日本時間の当日で開始します。</small>
        <template v-if="retrospectiveTrip">
          <label>開始日時（日本時間）<input v-model="actualStart" type="datetime-local" /></label>
          <label>終了日時（日本時間）<input v-model="actualEnd" type="datetime-local" /></label>
        </template>

        <label>
          <span>釣り場</span>

          <input v-model="newTripArea" type="text" placeholder="例：白馬八方ニレ池" />
        </label>

        <label>
          <span>釣りスタイル</span>

          <select v-model="newTripStyle">
            <option value="AREA_TROUT">エリアトラウト</option>

            <option value="CHUBBING">チャビング</option>

            <option value="NATIVE_TROUT">ネイティブトラウト</option>

            <option value="BASS">バス</option>

            <option value="OTHER">その他</option>
          </select>
        </label>

        <label>
          <span>天気</span>

          <select v-model="newTripWeather">
            <option value="">未入力</option>
            <option value="晴れ">晴れ</option>
            <option value="曇り">曇り</option>
            <option value="雨">雨</option>
            <option value="雪">雪</option>
          </select>
        </label>
      </section>

      <TripTackleSelector v-model="tripSetSelection" :sets="availableSets" :inert="savingTrip" />
      <p v-if="startError" role="alert">{{ startError }}</p>
      <TripStartDecision v-if="startDecision && !retrospectiveTrip" :decision="startDecision"
        @expense="expenseTrip = $event" @budget="budgetEditingYear = $event" @resume="openTrip"
        @approve="startTrip(false, $event)" @cancel="startDecision = undefined" />
      <section v-if="retrospectiveCandidates?.length" class="card" aria-label="同日の釣行">
        <p>同日の記録があります。同じ釣行なら戻り、既存の記録を開いてください。</p>
        <ul><li v-for="row in retrospectiveCandidates" :key="row.kind + row.id">{{ row.kind }} ・ {{ row.name ?? '施設未設定' }}<span v-if="'count' in row"> ・ {{ row.count }}匹</span></li></ul>
        <button class="primary-button" :disabled="savingTrip || locationBusy" @click="startTrip(true)">別の釣行として保存</button>
      </section>
      <button v-else class="primary-button" :disabled="savingTrip || locationBusy" @click="startTrip()">{{ retrospectiveTrip ? '詳細釣行を保存' : '🎣 釣行開始' }}</button>
    </template>

    <!-- 釣行中 -->

    <FishingScreen v-else-if="screen === 'fishing' && currentTrip" :trip="currentTrip" :catches="catches" :events="tripEvents" :location-busy="locationBusy || savingLocation || savingCatch || editingTripFacility || editingTripInformation" @summary-saved="currentTrip = $event" @memo-saved="currentTrip = $event" @edit-information="editingTripInformation = true" @edit-facility="editingTripFacility = true" @delete-catch="removeCatch" @home="goHome"
      @add-catch="addCatch()" @add-retrospective-catch="addCatch(true)" @expense="currentTrip?.id && (expenseTrip = ['detail', currentTrip.id])"
      @edit-catch="editCatch" @link-color="openVisualDictionary" @edit-tackles="editTripTackles" @record-event="recordTripEvent" @events-changed="loadTripEvents" @maps-changed="locationRefresh++" @end-trip="endTrip">
      <template #location><FacilityPicker v-if="currentTrip.facilityId" :key="locationRefresh" fixed :facility-id="currentTrip.facilityId" :trip-id="currentTrip.id"
        :zone-id="currentTrip.currentZoneId" :retained-zone-id="currentTrip.currentZoneId" zone-label="現在のエリア" :disabled="!!currentTrip.endedAt || savingLocation || showCatchForm"
        @update:zone-id="selectCurrentZone" @busy="locationBusy = $event" /></template>
    </FishingScreen>

    <button v-if="screen === 'fishing' && currentTrip" type="button" class="delete-trip-button"
      :disabled="preparingTripDeletion || deletingTrip || savingCatch || savingTrip || locationBusy || savingLocation || showCatchForm || editingTripTackles || editingTripInformation"
      @click="requestTripDeletion">{{ preparingTripDeletion ? '削除対象を確認中…' : 'この釣行を削除' }}</button>

    <TripDeleteDialog v-if="tripDeletionSummary" :summary="tripDeletionSummary" :busy="deletingTrip" :error="tripDeletionError"
      @cancel="cancelTripDeletion" @confirm="confirmTripDeletion" />

    <div v-if="editingTripTackles" class="tackle-overlay">
      <section class="card tackle-dialog" role="dialog" aria-label="持参セットを変更" aria-modal="true" :inert="savingTrip">
        <h2>持参セットを変更</h2>
        <p>使用停止中のセットは保存時に候補から外します。過去の釣果は変わりません。</p>
        <TripTackleSelector v-model="tripSetSelection" :sets="availableSets" />
        <button class="secondary-button" @click="saveTripTackles">保存</button>
        <button class="back-button" @click="editingTripTackles = false">キャンセル</button>
      </section>
    </div>

    <p v-if="recordStatus && screen === 'fishing'" role="status">{{ recordStatus }}</p>
    <!-- 釣果入力モーダル -->
    <TripInformationEditor v-if="editingTripInformation && currentTrip" :trip="currentTrip" @saved="tripInformationSaved" @cancel="editingTripInformation = false" />
    <TripFacilityEditor v-if="editingTripFacility && currentTrip" :trip="currentTrip" @saved="facilityLinked" @cancel="editingTripFacility = false" />
    <TripExpenseEditor v-if="expenseTrip" :trip-key="expenseTrip" @close="expenseTrip = undefined" />
    <BudgetSettingsEditor v-if="budgetEditingYear" :year="budgetEditingYear" @close="budgetEditingYear = undefined" />
    <CatchModal v-if="showCatchForm && pendingCaughtAt" :caught-at="pendingCaughtAt" :editing="!!editingCatch" :retrospective="retrospectiveCatch" v-model:retrospective-date-time="actualCatchTime" @update:caught-at="pendingCaughtAt = $event" v-model:memo="catchMemo"
      :visual-color-snapshot="catchVisualSnapshot ?? undefined" :visual-category="catchVisualCategory" @update:visual-color-snapshot="updateVisualSnapshot"
      @refresh-choices="loadMyLureOptions"
      v-model:result-type="catchResultType" v-model:lost-distance="catchLostDistance"
      :location-busy="locationBusy || savingLocation"
      :fish-choices="fishChoices" v-model:fish-species-id="catchFishSpeciesId" v-model:fish-size="catchFishSize"
      :tackle-sets="catchTackleOptions" v-model:tackle-set-id="catchTackleSetId"
      :catalog="catalogOptions" :recent-lures="recentLures" :selection="catchSelection" :saving="savingCatch"
      :previous-model="previousLureModel"
      :has-previous-catch="!editingCatch && !retrospectiveCatch && catches.length > 0" :my-lures="myLureOptions" v-model:lure-name="catchLureName"
      v-model:lure-color="catchLureColor" v-model:range="catchRange" v-model:retrieve-speed="catchRetrieveSpeed"
      v-model:action="catchAction" v-model:action-length="catchActionLength" @select-lure="selectLure" @save="saveCatch"
      @same-as-previous="saveSameAsPrevious" @cancel="cancelCatch">
      <template #weather><details><summary>気象・環境を記録（任意）</summary><WeatherObservationInput v-model="catchObservation" :previous="previousObservation" :disabled="savingCatch" /></details></template>
      <template #location><FacilityPicker fixed catch-area :facility-id="catchLocation?.expectedFacilityId" :trip-id="currentTrip?.id"
        :zone-id="catchZoneId" @update:zone-id="catchZoneId = $event; catchAreaChanged = true"
        :retained-zone-id="editingCatch ? editingCatch.zoneId : catchLocation?.expectedCurrentZoneId" :retained-zone-name="editingCatch?.locationSnapshot?.zoneName" :retained-facility-id="editingCatch?.facilityId"
        zone-label="釣り場内のエリア" :disabled="savingCatch" @busy="locationBusy = $event" /></template>
    </CatchModal>
    <VisualDictionaryPanel v-if="dictionaryOpen" :catalog="catalogOptions" :owned="myLureOptions" :source-catch="dictionarySource" @close="dictionaryOpen = false; dictionarySource = undefined" @updated="dictionaryUpdated" />
  </main>
</template>

<style scoped>
.delete-trip-button { width:100%; min-height:44px; margin-top:24px; padding:12px; border:1px solid #9b2424; border-radius:10px; background:#fff; color:#9b2424; font:inherit; font-weight:700; cursor:pointer; }
.delete-trip-button:disabled { opacity:.65; cursor:default; }
.tackle-overlay { position:fixed; inset:0; z-index:110; padding:18px; background:rgb(0 0 0 / 45%); display:flex; align-items:center; justify-content:center; }
.tackle-dialog { width:min(100%,520px); max-height:85vh; overflow-y:auto; }
* {
  box-sizing: border-box;
}

.restore-button {
  display: block;
  width: 100%;
  margin: 0 0 24px;
  padding: 14px;
  box-sizing: border-box;
  border: 1px solid #d9dee3;
  border-radius: 14px;
  background: white;
  color: #17212b;
  font-size: 15px;
  font-weight: 700;
  text-align: center;
  cursor: pointer;
}

.restore-button:active {
  transform: scale(0.98);
}

.restore-input {
  display: none;
}



.backup-button {
  width: 100%;
  margin: 0 0 24px;
  padding: 14px;
  border: 1px solid #d9dee3;
  border-radius: 14px;
  background: white;
  color: #17212b;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}

.backup-button:active {
  transform: scale(0.98);
}

.app {
  width: min(100%, 620px);
  min-height: 100vh;
  margin: 0 auto;
  padding: 24px 18px 60px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  color: #17212b;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24px;
}

.page-header {
  margin: 24px 0;
}

.app-name {
  margin: 0;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.18em;
  color: var(--text-muted);
}

h1 {
  margin: 3px 0 0;
  font-size: 26px;
}

h2 {
  margin-top: 0;
  font-size: 19px;
}

.card {
  padding: 20px;
  border: 1px solid #e4e8ec;
  border-radius: 18px;
  background: white;
  box-shadow: 0 8px 30px rgb(0 0 0 / 5%);
}

.primary-button {
  width: 100%;
  margin: 24px 0;
  padding: 20px;
  border: 0;
  border-radius: 18px;
  background: #13795b;
  color: white;
  font-size: 20px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 8px 20px rgb(19 121 91 / 25%);
}

.primary-button:active {
  transform: scale(0.98);
}

.home-header { margin-bottom: 12px; }
.home-actions, .home-tool-links { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.home-actions { margin: 0 0 12px; }
.home-actions .primary-button { grid-column: 1 / -1; margin: 0; padding: 12px; font-size: 1rem; border-radius: 12px; }
.home-tools { margin-top: 12px; padding: 16px; }
.home-tools h2 { margin-bottom: 8px; }
.home-actions .secondary-button, .home-tool-links :is(button, label) {
  display: grid;
  place-items: center;
  min-height: 44px;
  margin: 0;
  padding: 8px;
  font-size: .875rem;
  overflow-wrap: anywhere;
}
.photo-backup-note { display: block; margin-top: 8px; color: var(--text-muted); }

.form-card label {
  display: block;
  margin-bottom: 20px;
}

.form-card label:last-child {
  margin-bottom: 0;
}

.form-card input[type="date"] {
  -webkit-appearance: none;
  appearance: none;
}

.form-card label>span {
  display: block;
  margin-bottom: 7px;
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 700;
}

input,
select {
  width: 100%;
  padding: 13px;
  border: 1px solid #d9dee3;
  border-radius: 10px;
  background: white;
  color: #17212b;
  font: inherit;
}

.back-button {
  padding: 8px 0;
  border: 0;
  background: transparent;
  color: #13795b;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
}

.delete-button {
  display: block;
  margin: 30px auto 0;
  padding: 8px;
  border: 0;
  background: transparent;
  color: #b04b4b;
  font-size: 12px;
  cursor: pointer;
}

.secondary-button {
  width: 100%;
  margin: 0 0 24px;
  padding: 16px;
  border: 1px solid #13795b;
  border-radius: 18px;
  background: white;
  color: #13795b;
  font-size: 17px;
  font-weight: 800;
  cursor: pointer;
}

.secondary-button:active {
  transform: scale(0.98);
}
</style>
