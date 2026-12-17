const MIME_TYPES = {
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  data: "application/json; charset=utf-8",
};

function entry(kind, routeParam, publicationClass = "runtime") {
  return Object.freeze({
    kind,
    routeParam,
    sourceBasename: `${routeParam}.${kind === "data" ? "json" : kind}`,
    publicationClass,
    mimeType: MIME_TYPES[kind],
  });
}

export const PUBLIC_ARTIFACTS = Object.freeze([
  entry("js", "analytics"),
  entry("js", "analyze-map"),
  entry("js", "analyze-state"),
  entry("js", "analyze"),
  entry("js", "app"),
  entry("js", "blog-article"),
  entry("js", "building-upgrade-calculator"),
  entry("js", "building-upgrade-totals"),
  entry("js", "community-admin"),
  entry("js", "community-admin-ai"),
  entry("js", "community-admin-audit"),
  entry("js", "community-admin-dialogs"),
  entry("js", "community-admin-scan"),
  entry("js", "community-admin-teams"),
  entry("js", "community-admin-users"),
  entry("js", "community-api"),
  entry("js", "community-auth"),
  entry("js", "community-comments"),
  entry("js", "community-hub"),
  entry("js", "community-page"),
  entry("js", "community-reports"),
  entry("js", "community-team-cards"),
  entry("js", "community-team-data"),
  entry("js", "community-team-detail"),
  entry("js", "community-team-form"),
  entry("js", "community-team-form-parts"),
  entry("js", "community-team-state"),
  entry("js", "community-team-ui"),
  entry("js", "community-teams"),
  entry("js", "config"),
  entry("js", "consent-banner"),
  entry("js", "contact-email"),
  entry("js", "detail-actions"),
  entry("js", "donate"),
  entry("js", "event-relay"),
  entry("js", "feedback"),
  entry("js", "feedback-kinds"),
  entry("js", "filters"),
  entry("js", "hanviet"),
  entry("js", "hero-identity"),
  entry("js", "hero-portrait"),
  entry("js", "hero-summaries"),
  entry("js", "http-source-url"),
  entry("js", "i18n"),
  entry("js", "inline-confirm"),
  entry("js", "ja-season-names"),
  entry("js", "khaihoang-detail"),
  entry("js", "legacy-routes"),
  entry("js", "locale-name-aliases"),
  entry("js", "lookup-data"),
  entry("js", "lookup-detail"),
  entry("js", "lookup-detail-ledger"),
  entry("js", "lookup-effect-panels"),
  entry("js", "lookup-field-labels"),
  entry("js", "lookup-ids"),
  entry("js", "lookup-innate-holders"),
  entry("js", "lookup-item-page"),
  entry("js", "lookup-master"),
  entry("js", "lookup-page"),
  entry("js", "lookup-profile"),
  entry("js", "lookup-search-tracking"),
  entry("js", "lookup-tactic-profile"),
  entry("js", "lookup-tactic-view"),
  entry("js", "modal-dialog"),
  entry("js", "match-dict"),
  entry("js", "my-teams"),
  entry("js", "my-teams-api"),
  entry("js", "my-teams-cards"),
  entry("js", "my-teams-editor"),
  entry("js", "my-teams-icons"),
  entry("js", "my-teams-inline-picker"),
  entry("js", "my-teams-links"),
  entry("js", "my-teams-model"),
  entry("js", "my-teams-pending"),
  entry("js", "my-teams-save-button"),
  entry("js", "my-teams-sections"),
  entry("js", "my-teams-sources"),
  entry("js", "my-teams-ui"),
  entry("js", "unified-lookup"),
  entry("js", "site-nav"),
  entry("js", "recruit-sync"),
  entry("js", "recruit-tokens"),
  entry("js", "recruit-tracker-store"),
  entry("js", "recruit-tracker"),
  entry("js", "other-team-groups"),
  entry("js", "recommended-reference-render"),
  entry("js", "recommended-reference-state"),
  entry("js", "reference-shell-tree"),
  entry("js", "render"),
  entry("js", "roster-cloud-store"),
  entry("js", "roster-conflict-view"),
  entry("js", "roster-coverage"),
  entry("js", "roster-id-resolve"),
  entry("js", "roster-list-badges"),
  entry("js", "roster-list-coverage"),
  entry("js", "roster-pasted-name-list-match"),
  entry("js", "roster-pasted-name-list-panel"),
  entry("js", "roster-picker"),
  entry("js", "roster-recommend-ui"),
  entry("js", "roster-scan-map"),
  entry("js", "roster-scan-state"),
  entry("js", "roster-scan-writer"),
  entry("js", "roster-season-candidates"),
  entry("js", "roster-sync"),
  entry("js", "roster-team-missing-items-bulk-add"),
  entry("js", "season-context"),
  entry("js", "season-page-roster-badges"),
  entry("js", "season-ui-state"),
  entry("js", "shinjitai"),
  entry("js", "site-chrome"),
  entry("js", "tactic-summaries"),
  entry("js", "team-detail-navigation"),
  entry("js", "team-detail"),
  entry("js", "team-filter-section"),
  entry("js", "team-view"),
  entry("js", "team-recommend-engine"),
  entry("js", "turnstile"),
  entry("js", "view-tree"),
  entry("js", "website-display"),
  entry("css", "styles"),
  entry("data", "books-dict"),
  entry("data", "coexist"),
  entry("data", "facets", "legacy-public/build-input"),
  entry("data", "heroes-dict"),
  entry("data", "ja-kanji-variants"),
  entry("data", "khaihoang"),
  entry("data", "lookup-catalog"),
  entry("data", "lookup-ja"),
  entry("data", "lookup-ja-names"),
  entry("data", "lookup-manifest"),
  entry("data", "season-content-links"),
  entry("data", "season-evidence"),
  entry("data", "season-registry"),
  entry("data", "season-team-configs"),
  entry("data", "season-team-evaluations"),
  entry("data", "tactics-generic", "legacy-public/build-input"),
  entry("data", "tactics"),
  entry("data", "team-tier"),
  entry("data", "teams"),
  entry("data", "website-display"),
]);

export function validatePublicArtifactManifest(manifest = PUBLIC_ARTIFACTS) {
  const seenRoutes = new Set();
  const seenSources = new Set();
  for (const artifact of manifest) {
    if (!["js", "css", "data"].includes(artifact?.kind)) {
      throw new Error(`Unsupported public artifact kind: ${artifact?.kind}`);
    }
    if (!artifact.routeParam || artifact.routeParam.includes(".") || artifact.routeParam.includes("/")) {
      throw new Error(`Public artifact routeParam must be extensionless: ${artifact.routeParam}`);
    }
    if (
      !artifact.sourceBasename
      || artifact.sourceBasename !== artifact.sourceBasename.split(/[\\/]/).at(-1)
      || artifact.sourceBasename.includes("..")
    ) {
      throw new Error(`Public artifact source must be an exact basename: ${artifact.sourceBasename}`);
    }
    const expectedExtension = artifact.kind === "data" ? ".json" : `.${artifact.kind}`;
    if (!artifact.sourceBasename.endsWith(expectedExtension)) {
      throw new Error(`Public artifact source extension mismatch: ${artifact.sourceBasename}`);
    }
    const routeKey = `${artifact.kind}/${artifact.routeParam}`;
    const sourceKey = `${artifact.kind}/${artifact.sourceBasename}`;
    if (seenRoutes.has(routeKey) || seenSources.has(sourceKey)) {
      throw new Error(`Duplicate public artifact mapping: ${routeKey}`);
    }
    seenRoutes.add(routeKey);
    seenSources.add(sourceKey);
  }
  return manifest;
}

export function artifactEntriesFor(kind, manifest = PUBLIC_ARTIFACTS) {
  validatePublicArtifactManifest(manifest);
  return manifest.filter((artifact) => artifact.kind === kind);
}
