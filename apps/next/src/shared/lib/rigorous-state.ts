/**
 * Deterministic in-memory state store for the 7 Rigorous Benchmark Suites.
 * Backed by `globalThis[Symbol.for("bench.rigorous.state.v1")]` so that:
 *   1. Build-time SSG/PPR pre-rendering and runtime `start` both initialize
 *      deterministically at baseline `100` with zero disk I/O overhead during autocannon load tests.
 *   2. Server Functions / Actions during `verify.mjs` can surgically bump or poison (`999`)
 *      specific layout, page, or slot counters to verify caching and invalidation invariants.
 */

export type RigorousState = {
  // Suite 1: Horizontal Segmentation (/rigorous/hs)
  hsL1LayoutSeq: number;
  hsL1PropsSeq: number;
  hsIndexPageSeq: number;
  hsIndexPropsSeq: number;
  hsSiblingASeq: number;
  hsSiblingBSeq: number;
  hsL2Seq: number;
  hsBadgeSlotSeq: number;
  hsNestedPage1Seq: number;
  hsNestedPage2Seq: number;
  hsDeptSeq: number;
  hsTtlLayoutSeq: number;
  hsTtlChildPageSeq: number;
  hsTtlPageOnlySeq: number;
  hsResetLayoutSeq: number;
  hsResetPageSeq: number;
  hsNoLayoutSeq: number;
  hsRefreshLabLayoutSeq: number;
  hsRefreshLabPageSeq: number;
  hsTriggerBrokenPage: boolean;
  hsAsymDynLayoutSeq: number;
  hsAsymStaticPageSeq: number;

  // Suite 2: Vertical Segmentation / Cache-Slot (/rigorous/cache-slot)
  csLayoutHostSeq: number;
  csBannerSeq: number;
  csBannerLabel: string;
  csDynamicHostSeq: number;
  csAlphaSeq: number;
  csAlphaLabel: string;
  csBetaSeq: number;
  csBetaLabel: string;
  csGammaSeq: number;
  csGammaLabel: string;
  csNoCacheSeq: number;
  csTagOnlySeq: number;
  csNestedOuterSeq: number;
  csNestedInnerSeq: number;
  csFastSeq: number;
  csStampedeExecCount: number;
  csStampedeDelayMs: number;
  csStaticHostSeq: number;
  csStaticSlotSeq: number;
  csStaticFastSeq: number;

  // Suite 3: Rigorous PPR (/rigorous/ppr)
  pprShellSeq: number;
  pprShellLabel: string;
  pprStaticSuspenseSeq: number;
  pprHoleCookieSeq: number;
  pprHoleQuerySeq: number;
  pprHoleClientSeq: number;
  pprOuterStaticSeq: number;
  pprInnerDynamicSeq: number;
  pprOuterDynamicSeq: number;
  pprDeepInnerSeq: number;
  pprMemoHoleSeq: number;
  pprInheritedLayoutSeq: number;
  pprInheritedShellSeq: number;
  pprInheritedHoleSeq: number;
  pprOptOutSeq: number;
  pprTtlShellSeq: number;
  pprTtlHoleSeq: number;
  pprMixedL1Seq: number;
  pprMixedL2ShellSeq: number;
  pprMixedL2HoleSeq: number;
  pprMixedStaticPageSeq: number;
  pprMixedLeafShellSeq: number;
  pprMixedLeafHoleSeq: number;

  // Suite 4: Pairwise Synergy #1 — PPR + Cache-Slot (/rigorous/ppr-cache-slot)
  synShellSeq: number;
  synShellLabel: string;
  synShellSlotSeq: number;
  synShellSlotLabel: string;
  synShellTtlSlotSeq: number;
  synStaticSuspSeq: number;
  synStaticSuspSlotSeq: number;
  synStaticSuspSlotLabel: string;
  synHole1HostSeq: number;
  synHoleSlotASeq: number;
  synHoleSlotALabel: string;
  synHoleSlotNoCacheSeq: number;
  synHoleTtlSlotSeq: number;
  synHole2HostSeq: number;
  synNestedOuterSeq: number;
  synNestedOuterLabel: string;
  synNestedInnerSeq: number;
  synNestedInnerLabel: string;
  synHole3HostSeq: number;
  synClientSlotSeq: number;
  synClientSlotLabel: string;

  // Suite 5: Pairwise Synergy #2 — HS + Cache-Slot (/rigorous/hs-cache-slot)
  hscsL1HostSeq: number;
  hscsL1SlotSeq: number;
  hscsL1SlotLabel: string;
  hscsL1SharedSeq: number;
  hscsL1OuterSeq: number;
  hscsL1InnerSeq: number;
  hscsL1TtlSeq: number;
  hscsSidebarHostSeq: number;
  hscsSidebarSlotSeq: number;
  hscsSidebarSlotLabel: string;
  hscsPageAHostSeq: number;
  hscsPageASlotSeq: number;
  hscsPageASlotLabel: string;
  hscsPageASlotDelayMs: number;
  hscsPageASharedSeq: number;
  hscsPageAOuterSeq: number;
  hscsPageAInnerSeq: number;
  hscsPageADynSeq: number;
  hscsPageATtlSeq: number;
  hscsPageBHostSeq: number;
  hscsPageBSlotSeq: number;
  hscsPageBSlotLabel: string;
  hscsL2HostSeq: number;
  hscsL2SlotSeq: number;
  hscsL2SlotLabel: string;
  hscsNestedPageHostSeq: number;
  hscsNestedPageSlotSeq: number;
  hscsNestedPageSlotLabel: string;

  // Suite 6: Pairwise Synergy #3 — HS + PPR (/rigorous/hs-ppr)
  hspprL1ShellSeq: number;
  hspprL1ShellLabel: string;
  hspprL1HoleSeq: number;
  hspprSidebarShellSeq: number;
  hspprSidebarHoleSeq: number;
  hspprPageAShellSeq: number;
  hspprPageAShellLabel: string;
  hspprPageAStaticSuspSeq: number;
  hspprPageAHole1Seq: number;
  hspprPageAOuterHoleSeq: number;
  hspprPageAInnerHoleSeq: number;
  hspprPageBShellSeq: number;
  hspprPageBShellLabel: string;
  hspprPageBHoleSeq: number;
  hspprStaticOptOutSeq: number;
  hspprStaticOptOutLabel: string;
  hspprL2ShellSeq: number;
  hspprL2HoleSeq: number;
  hspprNestedPageShellSeq: number;
  hspprNestedPageHoleSeq: number;
  hspprTtlLayoutShellSeq: number;
  hspprTtlLayoutHoleSeq: number;
  hspprTtlChildShellSeq: number;
  hspprTtlChildHoleSeq: number;
  hspprPageTtlShellSeq: number;
  hspprPageTtlHoleSeq: number;

  // Suite 7: Triple Synergy — HS + Cache-Slot + PPR (/rigorous/triple)
  tsL1ShellSeq: number;
  tsL1ShellLabel: string;
  tsLayoutShellSlotSeq: number;
  tsLayoutShellSlotLabel: string;
  tsL1HoleSeq: number;
  tsPprAShellSeq: number;
  tsPprAShellLabel: string;
  tsPprAShellSlotSeq: number;
  tsPprAShellSlotLabel: string;
  tsPprATtlShellSlotSeq: number;
  tsPprAHoleHostSeq: number;
  tsPprAHoleSlotSeq: number;
  tsPprAHoleSlotLabel: string;
  tsHoleNestedOuterSeq: number;
  tsHoleNestedOuterLabel: string;
  tsHoleNestedInnerSeq: number;
  tsHoleNestedInnerLabel: string;
  tsPprATtlHoleSlotSeq: number;
  tsPprBShellSeq: number;
  tsPprBShellLabel: string;
  tsPprBShellSlotSeq: number;
  tsPprBShellSlotLabel: string;
  tsPprBHoleHostSeq: number;
  tsPprBHoleSlotSeq: number;
  tsPprBHoleSlotLabel: string;
  tsStaticAHostSeq: number;
  tsStaticAHostLabel: string;
  tsStaticASlotSeq: number;
  tsStaticASlotLabel: string;
  tsStaticBHostSeq: number;
  tsStaticBSlotSeq: number;
  tsL2ShellSeq: number;
  tsNestedLayoutSlotSeq: number;
  tsNestedLayoutSlotLabel: string;
  tsL2HoleSeq: number;
  tsNestedPprShellSeq: number;
  tsNestedPprShellSlotSeq: number;
  tsNestedPprHoleHostSeq: number;
  tsNestedPprHoleSlotSeq: number;
  tsNestedStaticHostSeq: number;
  tsNestedStaticSlotSeq: number;

  // Phase 2 — Stage 1: Axis X (HS) Deep Edge Cases (#47-#50)
  cubeHsAltL1Seq: number;
  cubeHsAltL2Seq: number;
  cubeHsAltL3Seq: number;
  cubeHsAltStaticPageSeq: number;
  cubeHsAltDynPageSeq: number;

  cubeHsSdpL1Seq: number;
  cubeHsSdpL2Seq: number;
  cubeHsSdpStaticPageSeq: number;
  cubeHsSdpDynExplicitSeq: number;
  cubeHsSdpDynBailoutSeq: number;

  cubeHsImpL1Seq: number;
  cubeHsImpL2Seq: number;
  cubeHsImpStaticPageSeq: number;

  cubeHsTtlA_L1Seq: number;
  cubeHsTtlA_L2Seq: number;
  cubeHsTtlA_PageSeq: number;
  cubeHsTtlB_L1Seq: number;
  cubeHsTtlB_L2Seq: number;
  cubeHsTtlB_PageSeq: number;

  // Phase 2 — Stage 2: Axis Y (Cache-Slot) Deep Edge Cases (#51-#53)
  cubeCsDeepHostSeq: number;
  cubeCsDeepOuterSeq: number;
  cubeCsDeepMiddleSeq: number;
  cubeCsDeepInnerSeq: number;
  cubeCsDeepTtlOuterSeq: number;
  cubeCsDeepTtlMiddleSeq: number;
  cubeCsDeepTtlInnerFastSeq: number;

  cubeCsSharedRouteAHostSeq: number;
  cubeCsSharedRouteBHostSeq: number;
  cubeCsSharedGlobalSlotSeq: number;

  cubeCsErrHostSeq: number;
  cubeCsErrFragileSeq: number;
  cubeCsErrFragileShouldThrow: boolean;
  cubeCsErrHealthySeq: number;

  // Phase 2 — Stage 3: Axis Z (PPR) Deep Edge Cases (#54-#55)
  cubePprStampedeShellSeq: number;
  cubePprStampedeHoleSeq: number;
  cubePprStampedeExecCount: number;
  cubePprStampedeDelayMs: number;

  cubePprEdgeShellSeq: number;
  cubePprEdgeHoleASeq: number;
  cubePprEdgeHoleBSeq: number;

  // Phase 2 — Stage 4: Pairwise Deep Edge Cases (#56-#59)
  cubeXyL1HostSeq: number;
  cubeXyL1SlotSeq: number;
  cubeXyDynL2HostSeq: number;
  cubeXyDynL2SlotSeq: number;
  cubeXyPageHostSeq: number;
  cubeXyPageSlotSeq: number;

  cubeXzL1ShellSeq: number;
  cubeXzL1HoleSeq: number;
  cubeXzDynL2Seq: number;
  cubeXzPageShellSeq: number;
  cubeXzPageStaticSuspSeq: number;
  cubeXzPageHoleSeq: number;

  cubeXzTtlL1ShellSeq: number;
  cubeXzTtlL1HoleSeq: number;
  cubeXzTtlL2ShellSeq: number;
  cubeXzTtlL2HoleSeq: number;
  cubeXzTtlPageShellSeq: number;
  cubeXzTtlPageHoleSeq: number;

  cubeYzShellSeq: number;
  cubeYzHoleHostSeq: number;
  cubeYzHoleOuterSeq: number;
  cubeYzHoleInnerSeq: number;
  cubeYzHoleInnerTtlSeq: number;

  // Phase 2 — Stage 5: Triple Synergy Deep Edge Cases (#60-#61)
  cubeTaL1ShellSeq: number;
  cubeTaL1SlotSeq: number;
  cubeTaL1HoleSeq: number;
  cubeTaDynL2HostSeq: number;
  cubeTaDynL2SlotSeq: number;
  cubeTaL3ShellSeq: number;
  cubeTaL3SlotSeq: number;
  cubeTaL3HoleSeq: number;
  cubeTaPageShellSeq: number;
  cubeTaPageShellSlotSeq: number;
  cubeTaPageHoleHostSeq: number;
  cubeTaPageHoleSlotSeq: number;

  cubeStL1ShellSeq: number;
  cubeStSharedSlotSeq: number;
  cubeStUnrelatedSlotSeq: number;
  cubeStPageShellSeq: number;
  cubeStPageHoleSeq: number;
  cubeStSiblingPageSeq: number;

  // Phase 3 — Final Hardening & Edge-Case Tests (#62, #64, #65, #66)
  cubeIsgL1ShellSeq: number;
  cubeIsgL1SlotSeq: number;
  cubeIsgL1HoleSeq: number;
  cubeIsgAlphaL2ShellSeq: number;
  cubeIsgAlphaL2SlotSeq: number;
  cubeIsgAlphaL2HoleSeq: number;
  cubeIsgAlphaPageShellSeq: number;
  cubeIsgAlphaPageSlotSeq: number;
  cubeIsgAlphaPageHoleSeq: number;
  cubeIsgBetaL2ShellSeq: number;
  cubeIsgBetaL2SlotSeq: number;
  cubeIsgBetaL2HoleSeq: number;
  cubeIsgBetaPageShellSeq: number;
  cubeIsgBetaPageSlotSeq: number;
  cubeIsgBetaPageHoleSeq: number;

  cubePaL1ShellSeq: number;
  cubePaSidebarSlotSeq: number;
  cubePaSidebarHoleSeq: number;
  cubePaDynL2Seq: number;
  cubePaPanelMainSeq: number;
  cubePaPanelTabBSeq: number;
  cubePaPageAShellSeq: number;
  cubePaPageAHoleSeq: number;
  cubePaPageBShellSeq: number;
  cubePaPageBHoleSeq: number;

  cubeLcL1ShellSeq: number;
  cubeLcL1SlotSeq: number;
  cubeLcPageShellSeq: number;
  cubeLcPageSlotSeq: number;
  cubeLcNoLayoutHostSeq: number;
  cubeLcNoLayoutSlotSeq: number;
  cubeLcResetLayoutSeq: number;
  cubeLcResetPageSeq: number;
  cubeLcResetSlotSeq: number;

  cubeNfL1ShellSeq: number;
  cubeNfL1HoleSeq: number;
  cubeNfPageShellSeq: number;
  cubeNfHoleASeq: number;
  cubeNfHoleBSeq: number;
  cubeNf404Seq: number;

  // Phase 4 — Orthogonal Hardening & Edge-Case Tests (#67, #69, #70, #71, #72)
  cubeGrpOuterShellSeq: number;
  cubeGrpAlphaShellSeq: number;
  cubeGrpAlphaSlotSeq: number;
  cubeGrpAlphaHoleSeq: number;
  cubeGrpPromoShellSeq: number;
  cubeGrpPromoHoleSeq: number;
  cubeGrpBetaShellSeq: number;
  cubeGrpBetaSlotSeq: number;
  cubeGrpBetaHoleSeq: number;
  cubeGrpSettingsShellSeq: number;
  cubeGrpSettingsHoleSeq: number;

  cubeCaOuterShellSeq: number;
  cubeCaRootL2ShellSeq: number;
  cubeCaRootL2SlotSeq: number;
  cubeCaRootL2HoleSeq: number;
  cubeCaRootPageShellSeq: number;
  cubeCaRootPageHoleSeq: number;
  cubeCaDocsL2ShellSeq: number;
  cubeCaDocsL2SlotSeq: number;
  cubeCaDocsL2HoleSeq: number;
  cubeCaDocsPageShellSeq: number;
  cubeCaDocsPageHoleSeq: number;
  cubeCaV2L2ShellSeq: number;
  cubeCaV2L2SlotSeq: number;
  cubeCaV2L2HoleSeq: number;
  cubeCaV2PageShellSeq: number;
  cubeCaV2PageHoleSeq: number;

  cubeSfL1ShellSeq: number;
  cubeSfL1SlotSeq: number;
  cubeSfPageShellSeq: number;
  cubeSfPageSlotSeq: number;
  cubeSfHoleSeq: number;
  cubeSfLastMutation: string;
  cubeSfCallCount: number;

  cubePlugL1ShellSeq: number;
  cubePlugL1SlotSeq: number;
  cubePlugL1HoleSeq: number;
  cubePlugDynL2HostSeq: number;
  cubePlugDynL2SlotSeq: number;
  cubePlugPageShellSeq: number;
  cubePlugPageHoleSeq: number;

  cubeQpL1ShellSeq: number;
  cubeQpL1SlotSeq: number;
  cubeQpL1HoleSeq: number;
  cubeQpPageShellSeq: number;
  cubeQpPageHoleSeq: number;
  cubeQpAsymL2Seq: number;
  cubeQpAsymPageShellSeq: number;
  cubeQpAsymPageHoleSeq: number;

  cubeStagL1ShellSeq: number;
  cubeStagPageShellSeq: number;
  cubeStagShellSlotSeq: number;
  cubeStagFastHoleSeq: number;
  cubeStagSlowHoleSeq: number;
  cubeStagSlowSlotSeq: number;
  cubeStagSlowDelayMs: number;
  cubeStagHubSeq: number;

  // Phase 5 — Remaining Orthogonal Attack Angles & Runtime Parity (#74-#77)
  cubeSeOuterShellSeq: number;
  cubeSeOuterSlotSeq: number;
  cubeSeAlphaSlotSeq: number;
  cubeSeBetaSlotSeq: number;

  cubeGuardsL1ShellSeq: number;
  cubeGuardsL1SlotSeq: number;
  cubeGuardsL1HoleSeq: number;
  cubeGuardsItemShellSeq: number;
  cubeGuardsStrictShellSeq: number;
  cubeGuardsLandedShellSeq: number;
  cubeGuardsLandedHoleSeq: number;

  cubeUidL1ShellSeq: number;
  cubeUidL1SlotSeq: number;
  cubeUidL1InnerSeq: number;
  cubeUidL1HoleSeq: number;
  cubeUidL2HostSeq: number;
  cubeUidL2SlotSeq: number;
  cubeUidPageShellSeq: number;
  cubeUidPageSlotSeq: number;
  cubeUidPageHoleSeq: number;

  cubeErrL1ShellSeq: number;
  cubeErrL1SlotSeq: number;
  cubeErrHealthySeq: number;
  cubeErrThrowPage: boolean;
  cubeErrThrowPageSeq: number;
  cubeErrThrowHole: boolean;
  cubeErrThrowHoleShellSeq: number;
  cubeErrThrowHoleSeq: number;
  cubeErrThrowL2: boolean;
  cubeErrL2HostSeq: number;
  cubeErrL2SubShellSeq: number;

  // Phase 6 — Exhaustive Revalidation Matrix (#79-#84)
  cubeTmL1ShellSeq: number;
  cubeTmL1SlotSeq: number;
  cubeTmDynL2HostSeq: number;
  cubeTmDynL2SlotSeq: number;
  cubeTmL3ShellSeq: number;
  cubeTmL3SlotSeq: number;
  cubeTmPageShellSeq: number;
  cubeTmPageSlotSeq: number;
  cubeTmPageHoleSlotSeq: number;
  cubeTmPartialASeq: number;
  cubeTmPartialBSeq: number;
  cubeTmPartialBThrow: boolean;

  cubeRsmL1ShellSeq: number;
  cubeRsmSharedCartSeq: number;
  cubeRsmL1SharedTagSeq: number;
  cubeRsmTtl1Seq: number;
  cubeRsmPageAShellSeq: number;
  cubeRsmPageSharedTagSeq: number;
  cubeRsmOuterSeq: number;
  cubeRsmInnerSeq: number;
  cubeRsmNoCacheSeq: number;
  cubeRsmPageBShellSeq: number;

  cubeTtlCasL1Seq: number;
  cubeTtlCasL2Seq: number;
  cubeTtlCasL3Seq: number;
  cubeTtlCasPageSeq: number;
  cubeTtlAllL1ShellSeq: number;
  cubeTtlAllL1SlotSeq: number;
  cubeTtlAllDynL2Seq: number;
  cubeTtlAllL3ShellSeq: number;
  cubeTtlAllL3SlotSeq: number;
  cubeTtlAllPageShellSeq: number;
  cubeTtlAllPageShellSlotSeq: number;
  cubeTtlAllPageHoleSlotSeq: number;
  cubeTtlDynFastSeq: number;
  cubeTtlDynSlowSeq: number;
  cubeTtlDynLiveSeq: number;
  cubeTtlBailoutSeq: number;
  cubeTtlTriggerBailout: boolean;

  // Phase 7 — Final Edge Frontiers (#85-#86)
  cubeMisL1ShellSeq: number;
  cubeMisL1SlotSeq: number;
  cubeMis404ViewSeq: number;
  cubeMisNotFoundSeq: number;
  cubeMisTriggerNotFound: boolean;
  cubeMisNotFoundTtlSeq: number;
  cubeMisTriggerNotFoundTtl: boolean;
  cubeMisGone410Seq: number;
  cubeMisTriggerGone410: boolean;
  cubeMisRedirectSeq: number;
  cubeMisRedirectMode: "none" | "redirect" | "res-redirect" | "client-redirect";
  cubeMisTargetSeq: number;

  cubeMcL1ShellSeq: number;
  cubeMcL1SlotSeq: number;
  cubeMcDynL2Seq: number;
  cubeMcRouteAShellSeq: number;
  cubeMcRouteAHoleSeq: number;
  cubeMcRouteAPageSlotSeq: number;
  cubeMcRouteBShellSeq: number;
  cubeMcRouteBHoleSeq: number;

  // Phase 8 — Final Seal (#87-#90)
  // #87: Client Router Cache Coherence
  cubeRcL1ShellSeq: number;
  cubeRcPprAShellSeq: number;
  cubeRcPprAHoleSeq: number;
  cubeRcStaticBSeq: number;
  cubeRcDynCSeq: number;
  cubeRcSubL2Seq: number;
  cubeRcSubPageSeq: number;

  // #88: Unicode, Spaces & Percent-Encoded Dynamic Parameters
  cubeEncL1ShellSeq: number;
  cubeEncCatCafeSeq: number;
  cubeEncCatHelloSeq: number;
  cubeEncCatTokyoSeq: number;
  cubeEncPageCafeSeq: number;
  cubeEncPageHelloSeq: number;
  cubeEncPageTokyoSeq: number;
  cubeEncSlotCafeSeq: number;
  cubeEncSlotHelloSeq: number;
  cubeEncSlotTokyoSeq: number;
  cubeEncHoleSeq: number;

  // #89: HTTP HEAD Method Semantics & Custom Headers
  cubeHhhStaticSeq: number;
  cubeHhhPprShellSeq: number;
  cubeHhhPprHoleSeq: number;
  cubeHhhPprHoleExecCount: number;
  cubeHhhAsymL1Seq: number;
  cubeHhhAsymL2Seq: number;
  cubeHhhAsymPageSeq: number;
  cubeHhhDynSeq: number;

  // #90: Cross-Primitive Edge Races, Multi-Slot Tag Resolution, Slot Edge Placements & React.cache()
  cubeErL1ShellSeq: number;
  cubeErPageShellSeq: number;
  cubeErMultiSlotASeq: number;
  cubeErMultiSlotBSeq: number;
  cubeErPermSlotSeq: number;
  cubeErFracSlotSeq: number;
  cubeErNegSlotSeq: number;
  cubeErNfSlotSeq: number;
  cubeErErrSlotSeq: number;
  cubeErTriggerErr: boolean;
  cubeErReactCacheCalls: number;

  // Series Z Tanda Z-A (#91-#93) & Z-B (#94-#96)
  z91PingCount: number;
  z91TriggerErr: boolean;
  z92ProgressiveCount: number;
  z92LastProgressiveNote: string;
  z92TodoItems: string[];
  z93CatalogSeq: number;
  z93PprShellSeq: number;
  z93SfCallCount: number;
  z96CompilerSlotSeq: number;

  // Series Z Extension (#101-#103)
  z101PromiseSeq: number;
  z101DelayMs: number;
  z101ShouldReject: boolean;
  z101PprShellSeq: number;
  z102Seq: number;
  z102PprShellSeq: number;
  z103ProtectedCount: number;
  z104PingCount: number;
  z104SseTicksProduced: number;
  z104SseCancelCalled: boolean;
  z104SseSignalAborted: boolean;
  z105PprShellSeq: number;
  z105HoleSeq: number;
  z105ActionCount: number;

  serverActionPingCount: number;
  [key: string]: any;
};

const STATE_SYM = Symbol.for("bench.rigorous.state.v1");

export function createDefaultRigorousState(): RigorousState {
  return {
    hsL1LayoutSeq: 100,
    hsL1PropsSeq: 100,
    hsIndexPageSeq: 100,
    hsIndexPropsSeq: 100,
    hsSiblingASeq: 100,
    hsSiblingBSeq: 100,
    hsL2Seq: 100,
    hsBadgeSlotSeq: 100,
    hsNestedPage1Seq: 100,
    hsNestedPage2Seq: 100,
    hsDeptSeq: 100,
    hsTtlLayoutSeq: 100,
    hsTtlChildPageSeq: 100,
    hsTtlPageOnlySeq: 100,
    hsResetLayoutSeq: 100,
    hsResetPageSeq: 100,
    hsNoLayoutSeq: 100,
    hsRefreshLabLayoutSeq: 100,
    hsRefreshLabPageSeq: 100,
    hsTriggerBrokenPage: false,
    hsAsymDynLayoutSeq: 100,
    hsAsymStaticPageSeq: 100,

    csLayoutHostSeq: 100,
    csBannerSeq: 100,
    csBannerLabel: "v100",
    csDynamicHostSeq: 100,
    csAlphaSeq: 100,
    csAlphaLabel: "v100",
    csBetaSeq: 100,
    csBetaLabel: "v100",
    csGammaSeq: 100,
    csGammaLabel: "v100",
    csNoCacheSeq: 100,
    csTagOnlySeq: 100,
    csNestedOuterSeq: 100,
    csNestedInnerSeq: 100,
    csFastSeq: 100,
    csStampedeExecCount: 0,
    csStampedeDelayMs: 0,
    csStaticHostSeq: 100,
    csStaticSlotSeq: 100,
    csStaticFastSeq: 100,

    pprShellSeq: 100,
    pprShellLabel: "v100",
    pprStaticSuspenseSeq: 100,
    pprHoleCookieSeq: 100,
    pprHoleQuerySeq: 100,
    pprHoleClientSeq: 100,
    pprOuterStaticSeq: 100,
    pprInnerDynamicSeq: 100,
    pprOuterDynamicSeq: 100,
    pprDeepInnerSeq: 100,
    pprMemoHoleSeq: 100,
    pprInheritedLayoutSeq: 100,
    pprInheritedShellSeq: 100,
    pprInheritedHoleSeq: 100,
    pprOptOutSeq: 100,
    pprTtlShellSeq: 100,
    pprTtlHoleSeq: 100,
    pprMixedL1Seq: 100,
    pprMixedL2ShellSeq: 100,
    pprMixedL2HoleSeq: 100,
    pprMixedStaticPageSeq: 100,
    pprMixedLeafShellSeq: 100,
    pprMixedLeafHoleSeq: 100,

    synShellSeq: 100,
    synShellLabel: "v100",
    synShellSlotSeq: 100,
    synShellSlotLabel: "v100",
    synShellTtlSlotSeq: 100,
    synStaticSuspSeq: 100,
    synStaticSuspSlotSeq: 100,
    synStaticSuspSlotLabel: "v100",
    synHole1HostSeq: 100,
    synHoleSlotASeq: 100,
    synHoleSlotALabel: "v100",
    synHoleSlotNoCacheSeq: 100,
    synHoleTtlSlotSeq: 100,
    synHole2HostSeq: 100,
    synNestedOuterSeq: 100,
    synNestedOuterLabel: "v100",
    synNestedInnerSeq: 100,
    synNestedInnerLabel: "v100",
    synHole3HostSeq: 100,
    synClientSlotSeq: 100,
    synClientSlotLabel: "v100",

    hscsL1HostSeq: 100,
    hscsL1SlotSeq: 100,
    hscsL1SlotLabel: "v100",
    hscsL1SharedSeq: 100,
    hscsL1OuterSeq: 100,
    hscsL1InnerSeq: 100,
    hscsL1TtlSeq: 100,
    hscsSidebarHostSeq: 100,
    hscsSidebarSlotSeq: 100,
    hscsSidebarSlotLabel: "v100",
    hscsPageAHostSeq: 100,
    hscsPageASlotSeq: 100,
    hscsPageASlotLabel: "v100",
    hscsPageASlotDelayMs: 0,
    hscsPageASharedSeq: 100,
    hscsPageAOuterSeq: 100,
    hscsPageAInnerSeq: 100,
    hscsPageADynSeq: 100,
    hscsPageATtlSeq: 100,
    hscsPageBHostSeq: 100,
    hscsPageBSlotSeq: 100,
    hscsPageBSlotLabel: "v100",
    hscsL2HostSeq: 100,
    hscsL2SlotSeq: 100,
    hscsL2SlotLabel: "v100",
    hscsNestedPageHostSeq: 100,
    hscsNestedPageSlotSeq: 100,
    hscsNestedPageSlotLabel: "v100",

    hspprL1ShellSeq: 100,
    hspprL1ShellLabel: "v100",
    hspprL1HoleSeq: 100,
    hspprSidebarShellSeq: 100,
    hspprSidebarHoleSeq: 100,
    hspprPageAShellSeq: 100,
    hspprPageAShellLabel: "v100",
    hspprPageAStaticSuspSeq: 100,
    hspprPageAHole1Seq: 100,
    hspprPageAOuterHoleSeq: 100,
    hspprPageAInnerHoleSeq: 100,
    hspprPageBShellSeq: 100,
    hspprPageBShellLabel: "v100",
    hspprPageBHoleSeq: 100,
    hspprStaticOptOutSeq: 100,
    hspprStaticOptOutLabel: "v100",
    hspprL2ShellSeq: 100,
    hspprL2HoleSeq: 100,
    hspprNestedPageShellSeq: 100,
    hspprNestedPageHoleSeq: 100,
    hspprTtlLayoutShellSeq: 100,
    hspprTtlLayoutHoleSeq: 100,
    hspprTtlChildShellSeq: 100,
    hspprTtlChildHoleSeq: 100,
    hspprPageTtlShellSeq: 100,
    hspprPageTtlHoleSeq: 100,

    tsL1ShellSeq: 100,
    tsL1ShellLabel: "v100",
    tsLayoutShellSlotSeq: 100,
    tsLayoutShellSlotLabel: "v100",
    tsL1HoleSeq: 100,
    tsPprAShellSeq: 100,
    tsPprAShellLabel: "v100",
    tsPprAShellSlotSeq: 100,
    tsPprAShellSlotLabel: "v100",
    tsPprATtlShellSlotSeq: 100,
    tsPprAHoleHostSeq: 100,
    tsPprAHoleSlotSeq: 100,
    tsPprAHoleSlotLabel: "v100",
    tsHoleNestedOuterSeq: 100,
    tsHoleNestedOuterLabel: "v100",
    tsHoleNestedInnerSeq: 100,
    tsHoleNestedInnerLabel: "v100",
    tsPprATtlHoleSlotSeq: 100,
    tsPprBShellSeq: 100,
    tsPprBShellLabel: "v100",
    tsPprBShellSlotSeq: 100,
    tsPprBShellSlotLabel: "v100",
    tsPprBHoleHostSeq: 100,
    tsPprBHoleSlotSeq: 100,
    tsPprBHoleSlotLabel: "v100",
    tsStaticAHostSeq: 100,
    tsStaticAHostLabel: "v100",
    tsStaticASlotSeq: 100,
    tsStaticASlotLabel: "v100",
    tsStaticBHostSeq: 100,
    tsStaticBSlotSeq: 100,
    tsL2ShellSeq: 100,
    tsNestedLayoutSlotSeq: 100,
    tsNestedLayoutSlotLabel: "v100",
    tsL2HoleSeq: 100,
    tsNestedPprShellSeq: 100,
    tsNestedPprShellSlotSeq: 100,
    tsNestedPprHoleHostSeq: 100,
    tsNestedPprHoleSlotSeq: 100,
    tsNestedStaticHostSeq: 100,
    tsNestedStaticSlotSeq: 100,

    // Phase 2 defaults
    cubeHsAltL1Seq: 100,
    cubeHsAltL2Seq: 100,
    cubeHsAltL3Seq: 100,
    cubeHsAltStaticPageSeq: 100,
    cubeHsAltDynPageSeq: 100,

    cubeHsSdpL1Seq: 100,
    cubeHsSdpL2Seq: 100,
    cubeHsSdpStaticPageSeq: 100,
    cubeHsSdpDynExplicitSeq: 100,
    cubeHsSdpDynBailoutSeq: 100,

    cubeHsImpL1Seq: 100,
    cubeHsImpL2Seq: 100,
    cubeHsImpStaticPageSeq: 100,

    cubeHsTtlA_L1Seq: 100,
    cubeHsTtlA_L2Seq: 100,
    cubeHsTtlA_PageSeq: 100,
    cubeHsTtlB_L1Seq: 100,
    cubeHsTtlB_L2Seq: 100,
    cubeHsTtlB_PageSeq: 100,

    cubeCsDeepHostSeq: 100,
    cubeCsDeepOuterSeq: 100,
    cubeCsDeepMiddleSeq: 100,
    cubeCsDeepInnerSeq: 100,
    cubeCsDeepTtlOuterSeq: 100,
    cubeCsDeepTtlMiddleSeq: 100,
    cubeCsDeepTtlInnerFastSeq: 100,

    cubeCsSharedRouteAHostSeq: 100,
    cubeCsSharedRouteBHostSeq: 100,
    cubeCsSharedGlobalSlotSeq: 100,

    cubeCsErrHostSeq: 100,
    cubeCsErrFragileSeq: 100,
    cubeCsErrFragileShouldThrow: false,
    cubeCsErrHealthySeq: 100,

    cubePprStampedeShellSeq: 100,
    cubePprStampedeHoleSeq: 100,
    cubePprStampedeExecCount: 0,
    cubePprStampedeDelayMs: 0,

    cubePprEdgeShellSeq: 100,
    cubePprEdgeHoleASeq: 100,
    cubePprEdgeHoleBSeq: 100,

    cubeXyL1HostSeq: 100,
    cubeXyL1SlotSeq: 100,
    cubeXyDynL2HostSeq: 100,
    cubeXyDynL2SlotSeq: 100,
    cubeXyPageHostSeq: 100,
    cubeXyPageSlotSeq: 100,

    cubeXzL1ShellSeq: 100,
    cubeXzL1HoleSeq: 100,
    cubeXzDynL2Seq: 100,
    cubeXzPageShellSeq: 100,
    cubeXzPageStaticSuspSeq: 100,
    cubeXzPageHoleSeq: 100,

    cubeXzTtlL1ShellSeq: 100,
    cubeXzTtlL1HoleSeq: 100,
    cubeXzTtlL2ShellSeq: 100,
    cubeXzTtlL2HoleSeq: 100,
    cubeXzTtlPageShellSeq: 100,
    cubeXzTtlPageHoleSeq: 100,

    cubeYzShellSeq: 100,
    cubeYzHoleHostSeq: 100,
    cubeYzHoleOuterSeq: 100,
    cubeYzHoleInnerSeq: 100,
    cubeYzHoleInnerTtlSeq: 100,

    cubeTaL1ShellSeq: 100,
    cubeTaL1SlotSeq: 100,
    cubeTaL1HoleSeq: 100,
    cubeTaDynL2HostSeq: 100,
    cubeTaDynL2SlotSeq: 100,
    cubeTaL3ShellSeq: 100,
    cubeTaL3SlotSeq: 100,
    cubeTaL3HoleSeq: 100,
    cubeTaPageShellSeq: 100,
    cubeTaPageShellSlotSeq: 100,
    cubeTaPageHoleHostSeq: 100,
    cubeTaPageHoleSlotSeq: 100,

    cubeStL1ShellSeq: 100,
    cubeStSharedSlotSeq: 100,
    cubeStUnrelatedSlotSeq: 100,
    cubeStPageShellSeq: 100,
    cubeStPageHoleSeq: 100,
    cubeStSiblingPageSeq: 100,

    // Phase 3 (#62, #64, #65, #66)
    cubeIsgL1ShellSeq: 100,
    cubeIsgL1SlotSeq: 100,
    cubeIsgL1HoleSeq: 100,
    cubeIsgAlphaL2ShellSeq: 100,
    cubeIsgAlphaL2SlotSeq: 100,
    cubeIsgAlphaL2HoleSeq: 100,
    cubeIsgAlphaPageShellSeq: 100,
    cubeIsgAlphaPageSlotSeq: 100,
    cubeIsgAlphaPageHoleSeq: 100,
    cubeIsgBetaL2ShellSeq: 100,
    cubeIsgBetaL2SlotSeq: 100,
    cubeIsgBetaL2HoleSeq: 100,
    cubeIsgBetaPageShellSeq: 100,
    cubeIsgBetaPageSlotSeq: 100,
    cubeIsgBetaPageHoleSeq: 100,

    cubePaL1ShellSeq: 100,
    cubePaSidebarSlotSeq: 100,
    cubePaSidebarHoleSeq: 100,
    cubePaDynL2Seq: 100,
    cubePaPanelMainSeq: 100,
    cubePaPanelTabBSeq: 100,
    cubePaPageAShellSeq: 100,
    cubePaPageAHoleSeq: 100,
    cubePaPageBShellSeq: 100,
    cubePaPageBHoleSeq: 100,

    cubeLcL1ShellSeq: 100,
    cubeLcL1SlotSeq: 100,
    cubeLcPageShellSeq: 100,
    cubeLcPageSlotSeq: 100,
    cubeLcNoLayoutHostSeq: 100,
    cubeLcNoLayoutSlotSeq: 100,
    cubeLcResetLayoutSeq: 100,
    cubeLcResetPageSeq: 100,
    cubeLcResetSlotSeq: 100,

    cubeNfL1ShellSeq: 100,
    cubeNfL1HoleSeq: 100,
    cubeNfPageShellSeq: 100,
    cubeNfHoleASeq: 100,
    cubeNfHoleBSeq: 100,
    cubeNf404Seq: 100,

    // Phase 4 (#67, #69, #70, #71, #72)
    cubeGrpOuterShellSeq: 100,
    cubeGrpAlphaShellSeq: 100,
    cubeGrpAlphaSlotSeq: 100,
    cubeGrpAlphaHoleSeq: 100,
    cubeGrpPromoShellSeq: 100,
    cubeGrpPromoHoleSeq: 100,
    cubeGrpBetaShellSeq: 100,
    cubeGrpBetaSlotSeq: 100,
    cubeGrpBetaHoleSeq: 100,
    cubeGrpSettingsShellSeq: 100,
    cubeGrpSettingsHoleSeq: 100,

    cubeCaOuterShellSeq: 100,
    cubeCaRootL2ShellSeq: 100,
    cubeCaRootL2SlotSeq: 100,
    cubeCaRootL2HoleSeq: 100,
    cubeCaRootPageShellSeq: 100,
    cubeCaRootPageHoleSeq: 100,
    cubeCaDocsL2ShellSeq: 100,
    cubeCaDocsL2SlotSeq: 100,
    cubeCaDocsL2HoleSeq: 100,
    cubeCaDocsPageShellSeq: 100,
    cubeCaDocsPageHoleSeq: 100,
    cubeCaV2L2ShellSeq: 100,
    cubeCaV2L2SlotSeq: 100,
    cubeCaV2L2HoleSeq: 100,
    cubeCaV2PageShellSeq: 100,
    cubeCaV2PageHoleSeq: 100,

    cubeSfL1ShellSeq: 100,
    cubeSfL1SlotSeq: 100,
    cubeSfPageShellSeq: 100,
    cubeSfPageSlotSeq: 100,
    cubeSfHoleSeq: 100,
    cubeSfLastMutation: "init",
    cubeSfCallCount: 0,

    cubePlugL1ShellSeq: 100,
    cubePlugL1SlotSeq: 100,
    cubePlugL1HoleSeq: 100,
    cubePlugDynL2HostSeq: 100,
    cubePlugDynL2SlotSeq: 100,
    cubePlugPageShellSeq: 100,
    cubePlugPageHoleSeq: 100,

    cubeQpL1ShellSeq: 100,
    cubeQpL1SlotSeq: 100,
    cubeQpL1HoleSeq: 100,
    cubeQpPageShellSeq: 100,
    cubeQpPageHoleSeq: 100,
    cubeQpAsymL2Seq: 100,
    cubeQpAsymPageShellSeq: 100,
    cubeQpAsymPageHoleSeq: 100,

    cubeStagL1ShellSeq: 100,
    cubeStagPageShellSeq: 100,
    cubeStagShellSlotSeq: 100,
    cubeStagFastHoleSeq: 100,
    cubeStagSlowHoleSeq: 100,
    cubeStagSlowSlotSeq: 100,
    cubeStagSlowDelayMs: 450,
    cubeStagHubSeq: 100,

    // Phase 5 (#74-#77)
    cubeSeOuterShellSeq: 100,
    cubeSeOuterSlotSeq: 100,
    cubeSeAlphaSlotSeq: 100,
    cubeSeBetaSlotSeq: 100,

    cubeGuardsL1ShellSeq: 100,
    cubeGuardsL1SlotSeq: 100,
    cubeGuardsL1HoleSeq: 100,
    cubeGuardsItemShellSeq: 100,
    cubeGuardsStrictShellSeq: 100,
    cubeGuardsLandedShellSeq: 100,
    cubeGuardsLandedHoleSeq: 100,

    cubeUidL1ShellSeq: 100,
    cubeUidL1SlotSeq: 100,
    cubeUidL1InnerSeq: 100,
    cubeUidL1HoleSeq: 100,
    cubeUidL2HostSeq: 100,
    cubeUidL2SlotSeq: 100,
    cubeUidPageShellSeq: 100,
    cubeUidPageSlotSeq: 100,
    cubeUidPageHoleSeq: 100,

    cubeErrL1ShellSeq: 100,
    cubeErrL1SlotSeq: 100,
    cubeErrHealthySeq: 100,
    cubeErrThrowPage: false,
    cubeErrThrowPageSeq: 100,
    cubeErrThrowHole: false,
    cubeErrThrowHoleShellSeq: 100,
    cubeErrThrowHoleSeq: 100,
    cubeErrThrowL2: false,
    cubeErrL2HostSeq: 100,
    cubeErrL2SubShellSeq: 100,

    // Phase 6 (#79-#84)
    cubeTmL1ShellSeq: 100,
    cubeTmL1SlotSeq: 100,
    cubeTmDynL2HostSeq: 100,
    cubeTmDynL2SlotSeq: 100,
    cubeTmL3ShellSeq: 100,
    cubeTmL3SlotSeq: 100,
    cubeTmPageShellSeq: 100,
    cubeTmPageSlotSeq: 100,
    cubeTmPageHoleSlotSeq: 100,
    cubeTmPartialASeq: 100,
    cubeTmPartialBSeq: 100,
    cubeTmPartialBThrow: false,

    cubeRsmL1ShellSeq: 100,
    cubeRsmSharedCartSeq: 100,
    cubeRsmL1SharedTagSeq: 100,
    cubeRsmTtl1Seq: 100,
    cubeRsmPageAShellSeq: 100,
    cubeRsmPageSharedTagSeq: 100,
    cubeRsmOuterSeq: 100,
    cubeRsmInnerSeq: 100,
    cubeRsmNoCacheSeq: 100,
    cubeRsmPageBShellSeq: 100,

    cubeTtlCasL1Seq: 100,
    cubeTtlCasL2Seq: 100,
    cubeTtlCasL3Seq: 100,
    cubeTtlCasPageSeq: 100,
    cubeTtlAllL1ShellSeq: 100,
    cubeTtlAllL1SlotSeq: 100,
    cubeTtlAllDynL2Seq: 100,
    cubeTtlAllL3ShellSeq: 100,
    cubeTtlAllL3SlotSeq: 100,
    cubeTtlAllPageShellSeq: 100,
    cubeTtlAllPageShellSlotSeq: 100,
    cubeTtlAllPageHoleSlotSeq: 100,
    cubeTtlDynFastSeq: 100,
    cubeTtlDynSlowSeq: 100,
    cubeTtlDynLiveSeq: 100,
    cubeTtlBailoutSeq: 100,
    cubeTtlTriggerBailout: false,

    // Phase 7 (#85-#86)
    cubeMisL1ShellSeq: 100,
    cubeMisL1SlotSeq: 100,
    cubeMis404ViewSeq: 100,
    cubeMisNotFoundSeq: 100,
    cubeMisTriggerNotFound: false,
    cubeMisNotFoundTtlSeq: 100,
    cubeMisTriggerNotFoundTtl: false,
    cubeMisGone410Seq: 100,
    cubeMisTriggerGone410: false,
    cubeMisRedirectSeq: 100,
    cubeMisRedirectMode: "none",
    cubeMisTargetSeq: 100,

    cubeMcL1ShellSeq: 100,
    cubeMcL1SlotSeq: 100,
    cubeMcDynL2Seq: 100,
    cubeMcRouteAShellSeq: 100,
    cubeMcRouteAHoleSeq: 100,
    cubeMcRouteAPageSlotSeq: 100,
    cubeMcRouteBShellSeq: 100,
    cubeMcRouteBHoleSeq: 100,

    // Phase 8 (#87-#90)
    cubeRcL1ShellSeq: 100,
    cubeRcPprAShellSeq: 100,
    cubeRcPprAHoleSeq: 100,
    cubeRcStaticBSeq: 100,
    cubeRcDynCSeq: 100,
    cubeRcSubL2Seq: 100,
    cubeRcSubPageSeq: 100,

    cubeEncL1ShellSeq: 100,
    cubeEncCatCafeSeq: 100,
    cubeEncCatHelloSeq: 100,
    cubeEncCatTokyoSeq: 100,
    cubeEncPageCafeSeq: 100,
    cubeEncPageHelloSeq: 100,
    cubeEncPageTokyoSeq: 100,
    cubeEncSlotCafeSeq: 100,
    cubeEncSlotHelloSeq: 100,
    cubeEncSlotTokyoSeq: 100,
    cubeEncHoleSeq: 100,

    cubeHhhStaticSeq: 100,
    cubeHhhPprShellSeq: 100,
    cubeHhhPprHoleSeq: 100,
    cubeHhhPprHoleExecCount: 0,
    cubeHhhAsymL1Seq: 100,
    cubeHhhAsymL2Seq: 100,
    cubeHhhAsymPageSeq: 100,
    cubeHhhDynSeq: 100,

    cubeErL1ShellSeq: 100,
    cubeErPageShellSeq: 100,
    cubeErMultiSlotASeq: 100,
    cubeErMultiSlotBSeq: 100,
    cubeErPermSlotSeq: 100,
    cubeErFracSlotSeq: 100,
    cubeErNegSlotSeq: 100,
    cubeErNfSlotSeq: 100,
    cubeErErrSlotSeq: 100,
    cubeErTriggerErr: false,
    cubeErReactCacheCalls: 0,

    z91PingCount: 0,
    z91TriggerErr: false,
    z92ProgressiveCount: 0,
    z92LastProgressiveNote: "none",
    z92TodoItems: ["seed-item"],
    z93CatalogSeq: 100,
    z93PprShellSeq: 100,
    z93SfCallCount: 0,
    z96CompilerSlotSeq: 100,

    z101PromiseSeq: 100,
    z101DelayMs: 20,
    z101ShouldReject: false,
    z101PprShellSeq: 100,
    z102Seq: 100,
    z102PprShellSeq: 100,
    z103ProtectedCount: 0,
    z104PingCount: 0,
    z104SseTicksProduced: 0,
    z104SseCancelCalled: false,
    z104SseSignalAborted: false,
    z105PprShellSeq: 100,
    z105HoleSeq: 100,
    z105ActionCount: 0,

    serverActionPingCount: 100,
  };
}

export function getCubeCatchallSeq(
  state: RigorousState,
  slugKey: string,
  field: "L2Shell" | "L2Slot" | "L2Hole" | "PageShell" | "PageHole"
): number {
  const prefix =
    slugKey === "root"
      ? "cubeCaRoot"
      : slugKey === "docs"
        ? "cubeCaDocs"
        : slugKey === "docs/v2"
          ? "cubeCaV2"
          : null;
  if (!prefix) return 100;
  const val = state[`${prefix}${field}Seq`];
  return typeof val === "number" ? val : 100;
}

export function getCubeIsgSeq(
  state: RigorousState,
  id: string,
  field: "L2Shell" | "L2Slot" | "L2Hole" | "PageShell" | "PageSlot" | "PageHole"
): number {
  const prefix = id === "alpha" ? "cubeIsgAlpha" : id === "beta" ? "cubeIsgBeta" : null;
  if (!prefix) return 100;
  const val = state[`${prefix}${field}Seq`];
  return typeof val === "number" ? val : 100;
}

export function getCubeEncSeq(
  state: RigorousState,
  category: string,
  kind: "Cat" | "Page" | "Slot"
): number {
  const norm = (() => {
    try {
      return decodeURIComponent(category);
    } catch {
      return category;
    }
  })();
  const suffix =
    norm === "café"
      ? "Cafe"
      : norm === "hello world"
        ? "Hello"
        : norm === "東京"
          ? "Tokyo"
          : null;
  if (!suffix) return 100;
  const val = state[`cubeEnc${kind}${suffix}Seq`];
  return typeof val === "number" ? val : 100;
}

export function getRigorousState(): RigorousState {
  const g = globalThis as unknown as Record<symbol, RigorousState>;
  if (!g[STATE_SYM]) {
    g[STATE_SYM] = createDefaultRigorousState();
  }
  return g[STATE_SYM];
}

export function mutateRigorousState(patch: Partial<RigorousState>): RigorousState {
  const state = getRigorousState();
  Object.assign(state, patch);
  return state;
}

export function bumpRigorousKeys(keys: (keyof RigorousState)[], delta = 1): RigorousState {
  const state = getRigorousState();
  for (const k of keys) {
    state[k] = (Number(state[k]) || 100) + delta;
  }
  return state;
}

export function resetRigorousState(): RigorousState {
  const g = globalThis as unknown as Record<symbol, RigorousState>;
  g[STATE_SYM] = createDefaultRigorousState();
  return g[STATE_SYM];
}
