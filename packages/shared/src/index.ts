export { BRAND, type Brand } from './config/brand';
export {
  formatCad,
  formatShortDate,
  intlLocale,
  resolveLocale,
  SUPPORTED_LOCALES,
  type AppLocale,
} from './i18n/index.ts';
export {
  FSA_PATTERN,
  normalizePostalPrefix,
  parseProfileInput,
  PROFILE_UTILITIES,
  profileInputSchema,
  profileUtilitiesForProvince,
  type ProfileInput,
  type ProfileUtility,
} from './profile/profile-input.ts';
export {
  legalContactEmail,
  legalPageUrl,
  LEGAL_PATHS,
  PROCESSORS,
  RETENTION,
} from './legal/processors.ts';
export {
  canGeneratePlan,
  consentProfileUpdate,
  TERMS_VERSION,
  type ConsentProfileUpdate,
  type ConsentSelection,
} from './consent/plan-consent.ts';
export {
  AI_TASKS,
  IMAGE_PREVIEW_ALLOWED_MODELS,
  OPENROUTER_AUTO_MODEL,
  TASK_AUTO_ROUTES,
  autoRouterPlugin,
  usesAutoRouter,
  isAiGenerationEnabled,
  isImagePreviewEnabled,
  selectModel,
  type AiTask,
} from './ai/tasks.ts';
export {
  PHOTO_OBSERVATION_CODES,
  parsePhotoObservation,
  photoObservationSchema,
  type PhotoObservation,
} from './ai/photo-observation.ts';
export {
  DISCLAIMER_VERSION,
  PLAN_PREVIEW_ITEM_LIMIT,
  parsePlanOutput,
  planOutputSchema,
  previewPlanContent,
  reconcilePlanOutput,
  type PlanOutput,
} from './ai/plan.ts';
export {
  parseVisualizationInput,
  shouldAttemptVisualization,
  unavailableVisualization,
  visualizationInputSchema,
  visualizationPrompt,
  visualizationResultSchema,
  type VisualizationInput,
  type VisualizationResult,
} from './ai/visualization.ts';
export {
  MAX_VOICE_SECONDS,
  parseTranscribeInput,
  transcribeInputSchema,
  type TranscribeInput,
  type TranscribeParseResult,
} from './ai/transcription.ts';
export {
  AMOUNT_TYPES,
  APP_LOCALES,
  ASSESSMENT_STATUSES,
  CONTRACTOR_STATUSES,
  ELECTRIC_UTILITIES,
  ENERGY_ADVISOR_STATUSES,
  ENERGY_FUELS,
  HEATING_SYSTEMS,
  HOME_TYPES,
  INCOME_BANDS,
  ITEM_STATUSES,
  LEAD_STATUSES,
  MEASURE_CODES,
  PAYMENT_STATUSES,
  PHOTO_CATEGORIES,
  PLAN_STATUSES,
  PROGRAM_STATUSES,
  REBATE_CHECKLIST_KINDS,
  USER_ROLES,
  type PhotoCategory,
  type ProgramStatus,
} from './home/enums.ts';
export {
  affiliationCopyKey,
  CANADIAN_PROVINCES,
  coverageLevel,
  FULLY_SUPPORTED_PROVINCES,
  provinceCoverage,
  suggestProvinceFromPostal,
  UTILITY_COVERAGE,
  type CanadianProvince,
  type CoverageLevel,
  type ProvinceCoverage,
} from './geo/canada.ts';
export {
  HOME_PROVINCES,
  homeInputSchema,
  parseHomeInput,
  type HomeInput,
} from './home/home-input.ts';
export {
  DASHBOARD_STATES,
  dashboardState,
  intakePercent,
  isIntakeComplete,
  nextActionKey,
  type DashboardState,
  type PlanProgress,
} from './home/dashboard-state.ts';
export { homeInputToUpdate, homeRowToInput, mergeHomeUpdate } from './home/home-row.ts';
export {
  OPTIONAL_PHOTO_CATEGORIES,
  PHOTO_MAX_BYTES,
  RECOMMENDED_PHOTO_CATEGORIES,
  isAllowedPhotoBytes,
  photoCaptureCategory,
  photoStoragePath,
  photoTipKey,
  type OptionalPhotoCategory,
  type RecommendedPhotoCategory,
} from './photos/photo-upload.ts';
export {
  dequeuePhoto,
  enqueuePhoto,
  parseQueuedPhoto,
  type QueuedPhoto,
} from './photos/photo-queue.ts';
export { hasGpsExif } from './photos/exif.ts';
export {
  jpegBytesFromDataUrl,
  jpegHasExif,
  jpegHasGps,
  prepareUploadJpeg,
  stripJpegExif,
  type PrepareUploadJpeg,
} from './photos/jpeg-exif.ts';
export {
  parseCreateAssessment,
  type CreateAssessmentInput,
  type CreateAssessmentResult,
} from './assessment/create-assessment.ts';
export {
  estimateCandidateMeasures,
  estimateMeasure,
  type Confidence,
  type HomeEnergyInput,
  type MeasureBenchmarkRow,
  type MeasureEstimate,
  type RangeCad,
} from './calc/cost-savings.ts';
export {
  parseRebateConditions,
  rebateConditionsSchema,
  type RebateConditions,
} from './rebates/conditions.ts';
export {
  ADVISOR_DIRECTORY_URL,
  homeownerStatus,
  needsAdvisorStep,
  officialHttpsUrl,
  publishedDossierItems,
  visibleRebatePrograms,
  type HomeownerProgramStatus,
  type RebateDossierItem,
  type RebateProgramSource,
  type RebateRuleAmount,
  type VisibleRebateProgram,
} from './rebates/checklist.ts';
export {
  bilingualStaleAlert,
  staleAlertBody,
  stalePrograms,
  type StaleAlertCopy,
  type StaleProgramRow,
} from './rebates/stale-alert.ts';
export {
  buildSubsidyPack,
  CHECKLIST_KINDS,
  type ChecklistKind,
  type SubsidyPack,
  type SubsidyPackCopy,
  type SubsidyPackPlanLine,
} from './rebates/subsidy-pack.ts';
export { evaluationWindowEnd } from './calc/evaluation-window.ts';
export {
  BENCHMARK_PROVINCES,
  benchmarkInputSchema,
  parseBenchmarkInput,
  parseRebateProgramInput,
  parseRebateRuleInput,
  PROGRAM_JURISDICTIONS,
  rebateProgramInputSchema,
  rebateRuleInputSchema,
  type BenchmarkInput,
  type RebateProgramInput,
  type RebateRuleInput,
} from './rebates/admin-input.ts';
export { staleAlertsByProvince } from './rebates/stale-alert.ts';
export {
  ADMIN_STALE_AFTER_DAYS,
  canPublishEnergyPrice,
  energyPriceInputSchema,
  isVerificationStale,
  parseEnergyPriceInput,
  todayIsoDate,
  type EnergyPriceInput,
} from './rebates/admin-catalog.ts';
export {
  checkoutLocale,
  DEFAULT_PLAN_PRODUCT_CODE,
  isPaymentProvider,
  isPlanProductCode,
  PLAN_PRODUCT_CODES,
  PLAN_PRODUCTS,
  PAYMENT_PROVIDERS,
  planReceiptTitle,
  resolvePlanProduct,
  type PaymentProvider,
  type PlanProduct,
  type PlanProductCode,
} from './payments/products.ts';
export {
  isStripeTestCheckoutUrl,
  mayLinkToWebCheckout,
  resolveCheckoutUrls,
  stripeKeyMode,
  webCheckoutAvailable,
  webCheckoutEnabled,
  webCheckoutUrls,
  webCreditCheckoutUrls,
  type StripeKeyMode,
} from './payments/channel.ts';
export { CREDIT_PACK_CODES, isCreditPackCode, type CreditPackCode } from './credits/codes.ts';
export { creditMarginCheck, pricePerCreditUsd } from './credits/margin.ts';
export type { ConfiguratorCatalog } from './credits/schemas.ts';
export { pollCreditBalance } from './credits/poll.ts';
export { configuratorCatalog, defaultSelections, optionById } from './configurator/catalog.ts';
export {
  buildRoomModel,
  formatArea,
  roomQuantities,
  type PlanSurface,
  type RoomModel,
  type RoomQuantities,
} from './plan3d/geometry.ts';
export {
  cmToFeetInches,
  feetInchesToCm,
  parseRoomPlan,
  roomPlanSchema,
  type RoomPlanInput,
} from './plan3d/schema.ts';

export {
  GENERATION_SOUNDS,
  isGenerationSound,
  shouldPlayGenerationSound,
  toneWav,
  type GenerationSound,
} from './sound/generation-sound.ts';
export {
  isVoiceLanguage,
  resolveVoiceLanguage,
  ttsVoice,
  VOICE_LANGUAGES,
  type VoiceLanguagePreference,
} from './voice/language.ts';
export {
  appendTranscript,
  reduceDictation,
  resolveVoiceLocale,
  type DictationEvent,
  type DictationPhase,
} from './voice/dictation.ts';
export {
  advanceToQuestions,
  chooseRoom,
  initialStudioMachine,
  setBrief,
  setImageCount,
  showResults,
  skipQuestions,
} from './studio/machine.ts';
export { entitlementFromUnlockedAt, type Entitlement } from './payments/entitlement.ts';
export {
  authRedirectUrls,
  HOSTED_AUTH_CALLBACK,
  isAllowedAuthRedirect,
  isAllowedWebOrigin,
  LOCAL_SUPABASE_AUTH_CALLBACK,
  NATIVE_AUTH_CALLBACK,
  LEGACY_PAGES_APP_BASE_PATH,
  PAGES_APP_BASE_PATH,
  PAGES_WEB_ORIGIN,
  PRODUCTION_WEB_ORIGIN,
  redirectForPlatform,
  SUPABASE_PROJECT_REF,
  WEB_APP_BASE_PATH,
  webAppBasePath,
} from './auth/redirects.ts';
export {
  parsePaymentEvent,
  previewStillLimited,
  rebuildPlanContent,
  type PaymentEvent,
  type UnlockPlanItem,
} from './payments/unlock.ts';
export { readFunctionError } from './payments/function-error.ts';
export {
  evaluateEligibility,
  type EligibilityHome,
  type EligibilityProgram,
  type EligibilityReason,
  type EligibilityResult,
  type EligibilityRule,
  type EligibilityStatus,
} from './calc/eligibility.ts';
export {
  DELETE_CONFIRM_PHRASE,
  accountLocaleUpdate,
  deleteConfirmPhrase,
  isAccountGone,
  isDeleteConfirmed,
  marketingConsentUpdate,
  parseExportPayload,
  remainingUserRows,
  withdrawAiConsent,
  type ExportPayload,
  type OwnedRow,
  type RemainingUserRows,
} from './account/account.ts';
export {
  BREAKPOINT,
  WEB_FLOW_MAX_WIDTH,
  WEB_MAIN_MAX_WIDTH,
  WEB_SHELL_MAX_WIDTH,
  WEB_SIDEBAR_WIDTH,
  WEB_WELCOME_CTA_MAX_WIDTH,
  WEB_WELCOME_CTA_MIN_WIDTH,
  breakpointForWidth,
  type BreakpointName,
} from './layout/breakpoints.ts';
