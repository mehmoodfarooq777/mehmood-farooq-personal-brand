import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  DEFAULT_LIVE_CONTENT,
  normalizeSiteConfig,
} from '../src/data/siteConfig.ts';
import {
  buildValidatedPlainSnapshot,
  findSiteConfigRuleViolation,
  SITE_CONFIG_ALLOWED_KEYS,
  validateContentBeforeSave,
} from '../src/lib/siteConfigValidation.ts';

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function assertMatchesFirestoreSiteConfigRules(
  payload: Record<string, unknown>,
  uid: string
) {
  const expectedKeys = [
    ...SITE_CONFIG_ALLOWED_KEYS,
    'updatedByUid',
    'updatedAt',
  ].sort();
  const actualKeys = Object.keys(payload).sort();
  assert.deepEqual(actualKeys, expectedKeys);

  assert.equal(payload.updatedByUid, uid);
  assert.ok(typeof payload.brandName === 'string' && payload.brandName.length >= 2 && payload.brandName.length <= 100);
  assert.ok(typeof payload.heroHeading === 'string' && payload.heroHeading.length >= 2 && payload.heroHeading.length <= 140);
  assert.ok(typeof payload.tagline === 'string' && payload.tagline.length >= 2 && payload.tagline.length <= 140);
  assert.ok(typeof payload.profession === 'string' && payload.profession.length >= 2 && payload.profession.length <= 160);
  assert.ok(typeof payload.location === 'string' && payload.location.length >= 2 && payload.location.length <= 80);
  assert.ok(typeof payload.heroDescription === 'string' && payload.heroDescription.length >= 10 && payload.heroDescription.length <= 500);
  assert.ok(typeof payload.heroPortraitUrl === 'string' && payload.heroPortraitUrl.length >= 1 && payload.heroPortraitUrl.length <= 700000);
  assert.ok(typeof payload.heroPortraitAlt === 'string' && payload.heroPortraitAlt.length <= 240);
  assert.ok(typeof payload.heroPrimaryCtaLabel === 'string' && payload.heroPrimaryCtaLabel.length >= 1 && payload.heroPrimaryCtaLabel.length <= 60);
  assert.ok(typeof payload.heroPrimaryCtaUrl === 'string' && payload.heroPrimaryCtaUrl.length >= 1 && payload.heroPrimaryCtaUrl.length <= 300);
  assert.ok(typeof payload.heroSecondaryCtaLabel === 'string' && payload.heroSecondaryCtaLabel.length >= 1 && payload.heroSecondaryCtaLabel.length <= 60);
  assert.ok(typeof payload.heroSecondaryCtaUrl === 'string' && payload.heroSecondaryCtaUrl.length >= 1 && payload.heroSecondaryCtaUrl.length <= 300);
  assert.ok(typeof payload.aboutHeading === 'string' && payload.aboutHeading.length >= 2 && payload.aboutHeading.length <= 140);
  assert.ok(Array.isArray(payload.aboutParagraphs) && payload.aboutParagraphs.length >= 1 && payload.aboutParagraphs.length <= 10);
  assert.ok(typeof payload.aboutParagraphs[0] === 'string' && payload.aboutParagraphs[0].length <= 1200);
  assert.ok(Array.isArray(payload.aboutExperience) && payload.aboutExperience.length <= 10);
  if (payload.aboutExperience.length > 0) {
    assert.deepEqual(
      Object.keys(payload.aboutExperience[0] as Record<string, unknown>).sort(),
      ['organization', 'period', 'role', 'summary']
    );
  }
  assert.ok(typeof payload.aboutWorkspaceUrl === 'string' && payload.aboutWorkspaceUrl.length >= 1 && payload.aboutWorkspaceUrl.length <= 700000);
  assert.ok(typeof payload.aboutWorkspaceAlt === 'string' && payload.aboutWorkspaceAlt.length <= 240);
  assert.ok(typeof payload.businessHeading === 'string' && payload.businessHeading.length >= 2 && payload.businessHeading.length <= 140);
  assert.ok(typeof payload.businessName === 'string' && payload.businessName.length >= 2 && payload.businessName.length <= 140);
  assert.ok(typeof payload.businessCountry === 'string' && payload.businessCountry.length >= 2 && payload.businessCountry.length <= 120);
  assert.ok(typeof payload.businessState === 'string' && payload.businessState.length >= 2 && payload.businessState.length <= 120);
  assert.ok(typeof payload.businessRegistration === 'string' && payload.businessRegistration.length >= 2 && payload.businessRegistration.length <= 120);
  assert.ok(typeof payload.businessIndustry === 'string' && payload.businessIndustry.length >= 2 && payload.businessIndustry.length <= 120);
  assert.ok(typeof payload.businessDescription === 'string' && payload.businessDescription.length >= 10 && payload.businessDescription.length <= 600);
  assert.ok(typeof payload.businessWebsiteUrl === 'string' && payload.businessWebsiteUrl.length >= 8 && payload.businessWebsiteUrl.length <= 300);
  assert.ok(typeof payload.businessLogoUrl === 'string' && payload.businessLogoUrl.length <= 700000);
  assert.ok(typeof payload.businessShowcaseUrl === 'string' && payload.businessShowcaseUrl.length >= 1 && payload.businessShowcaseUrl.length <= 700000);
  assert.ok(typeof payload.businessShowcaseAlt === 'string' && payload.businessShowcaseAlt.length <= 240);
  assert.ok(Array.isArray(payload.businessServices) && payload.businessServices.length <= 12);
  if (payload.businessServices.length > 0) {
    assert.deepEqual(
      Object.keys(payload.businessServices[0] as Record<string, unknown>).sort(),
      ['description', 'title']
    );
  }
  assert.ok(typeof payload.connectHeading === 'string' && payload.connectHeading.length >= 2 && payload.connectHeading.length <= 140);
  assert.ok(typeof payload.connectDescription === 'string' && payload.connectDescription.length >= 10 && payload.connectDescription.length <= 500);
  assert.match(String(payload.publicEmail), /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  assert.ok(typeof payload.tiktokUrl === 'string' && payload.tiktokUrl.length >= 8 && payload.tiktokUrl.length <= 300);
  assert.ok(typeof payload.instagramUrl === 'string' && payload.instagramUrl.length >= 8 && payload.instagramUrl.length <= 300);
  assert.ok(typeof payload.linkedinUrl === 'string' && payload.linkedinUrl.length >= 8 && payload.linkedinUrl.length <= 300);
  assert.ok(typeof payload.facebookUrl === 'string' && payload.facebookUrl.length >= 8 && payload.facebookUrl.length <= 300);
  assert.ok(Array.isArray(payload.customSocialLinks) && payload.customSocialLinks.length <= 8);
  assert.equal(typeof payload.welcomeEnabled, 'boolean');
  assert.ok(typeof payload.welcomeName === 'string' && payload.welcomeName.length >= 2 && payload.welcomeName.length <= 100);
  assert.ok(typeof payload.welcomeTagline === 'string' && payload.welcomeTagline.length >= 2 && payload.welcomeTagline.length <= 140);
  assert.ok(typeof payload.welcomeDurationMs === 'number' && payload.welcomeDurationMs >= 2000 && payload.welcomeDurationMs <= 6000);
  assert.match(String(payload.welcomeBgColor), /^#[0-9A-Fa-f]{6}$/);
  assert.ok(['cinematic', 'editorial', 'minimal'].includes(String(payload.welcomeStyle)));
  assert.ok(typeof payload.seoTitle === 'string' && payload.seoTitle.length >= 2 && payload.seoTitle.length <= 160);
  assert.ok(typeof payload.seoDescription === 'string' && payload.seoDescription.length >= 10 && payload.seoDescription.length <= 320);
  assert.ok(typeof payload.seoKeywords === 'string' && payload.seoKeywords.length <= 400);
  assert.ok(typeof payload.seoOgImageUrl === 'string' && payload.seoOgImageUrl.length <= 700000);
  assert.ok(typeof payload.seoFaviconUrl === 'string' && payload.seoFaviconUrl.length <= 700000);
  assert.ok(typeof payload.siteBaseUrl === 'string' && payload.siteBaseUrl.length <= 300);
  assert.ok(typeof payload.canonicalUrl === 'string' && payload.canonicalUrl.length <= 300);
  assert.ok(typeof payload.googleSiteVerification === 'string' && payload.googleSiteVerification.length <= 200);
  assert.ok(typeof payload.footerDescription === 'string' && payload.footerDescription.length <= 300);
  assert.ok(typeof payload.footerCopyright === 'string' && payload.footerCopyright.length >= 2 && payload.footerCopyright.length <= 160);

  const vis = payload.sectionVisibility as Record<string, unknown>;
  assert.deepEqual(Object.keys(vis).sort(), [
    'about',
    'business',
    'connect',
    'journey',
    'principles',
  ]);
  for (const val of Object.values(vis)) {
    assert.equal(typeof val, 'boolean');
  }

  const pageSeo = payload.pageSeo as Record<string, Record<string, unknown>>;
  assert.deepEqual(Object.keys(pageSeo).sort(), [
    'about',
    'blog',
    'business',
    'contact',
    'experience',
    'journey',
  ]);
  for (const entry of Object.values(pageSeo)) {
    assert.deepEqual(Object.keys(entry).sort(), [
      'canonicalUrl',
      'description',
      'keywords',
      'ogImageUrl',
      'title',
    ]);
  }
}

test('firestore.rules restricts admin access exclusively to verified mehmoodfarooq789@gmail.com', () => {
  const rules = readProjectFile('firestore.rules');
  assert.ok(rules.includes('request.auth.token.email_verified == true'));
  assert.ok(rules.includes("mehmoodfarooq789@gmail.com"));
  assert.ok(!rules.includes('info@trdispatch.us'));
  assert.ok(
    rules.includes("docId == 'public' || (docId == 'draft' && isAdmin())")
  );
});

test('firebase-blueprint.json SiteConfig required keys match firestore.rules and client snapshot keys', () => {
  const blueprint = JSON.parse(readProjectFile('firebase-blueprint.json')) as {
    entities: { SiteConfig: { required: string[] } };
  };
  const expected = [
    ...SITE_CONFIG_ALLOWED_KEYS,
    'updatedByUid',
    'updatedAt',
  ].sort();
  assert.deepEqual([...blueprint.entities.SiteConfig.required].sort(), expected);
});

test('DEFAULT_LIVE_CONTENT and normalized legacy siteConfig payloads pass validation and match siteConfig/public rules', () => {
  const defaultSnapshot = buildValidatedPlainSnapshot(DEFAULT_LIVE_CONTENT);
  assert.equal(validateContentBeforeSave(defaultSnapshot), null);
  assertMatchesFirestoreSiteConfigRules(
    {
      ...defaultSnapshot,
      updatedByUid: 'uid_admin_verified',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    'uid_admin_verified'
  );

  // Simulate an older Firestore document containing deprecated legacy fields + shadow key
  const legacyDoc = normalizeSiteConfig({
    brandName: 'Mehmood Farooq',
    aboutParagraph1: 'Legacy paragraph 1',
    aboutParagraph2: 'Legacy paragraph 2',
    updatedByUid: 'old_uid',
    updatedAt: { seconds: 1700000000 },
    shadowField: true,
  });

  const cleanedSnapshot = buildValidatedPlainSnapshot(legacyDoc);
  assert.equal(validateContentBeforeSave(cleanedSnapshot), null);
  assert.equal('aboutParagraph1' in cleanedSnapshot, false);
  assert.equal('shadowField' in cleanedSnapshot, false);
  assertMatchesFirestoreSiteConfigRules(
    {
      ...cleanedSnapshot,
      updatedByUid: 'uid_admin_verified',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    'uid_admin_verified'
  );
});

test('AdminDashboard reloads user and forces ID token claim verification before writes', () => {
  const dashboardSrc = readProjectFile('src/components/AdminDashboard.tsx');
  const firebaseSrc = readProjectFile('src/lib/firebase.ts');
  assert.ok(dashboardSrc.includes('await auth.currentUser.reload();'));
  assert.ok(dashboardSrc.includes('await auth.currentUser.getIdToken(true);'));
  assert.ok(
    /ensureVerifiedAdminSession\(\s*'publishChanges\(siteConfig\/public\)'\s*\)/.test(
      dashboardSrc
    )
  );
  assert.ok(dashboardSrc.includes("ensureVerifiedAdminSession('saveDraft(siteConfig/draft)')"));
  assert.ok(firebaseSrc.includes('await currentUser.reload();'));
  assert.ok(firebaseSrc.includes('await currentUser.getIdTokenResult(true);'));
  assert.ok(firebaseSrc.includes('tokenResult.claims.email_verified === true'));
});

test('firestore.rules siteConfig allow create and allow update allowlists exactly match client payload keys', () => {
  const rules = readProjectFile('firestore.rules');
  const expectedKeys = [
    ...SITE_CONFIG_ALLOWED_KEYS,
    'updatedByUid',
    'updatedAt',
  ].sort();

  const extractList = (markerRegex: RegExp): string[] => {
    const match = rules.match(markerRegex);
    assert.ok(match && match[1], `Could not find list matching ${markerRegex}`);
    return Array.from(match[1].matchAll(/'([^']+)'/g)).map((m) => m[1]).sort();
  };

  assert.ok(
    /function isValidSiteConfig\(data\) \{\s*return data\.keys\(\)\.size\(\) == 57/.test(
      rules
    )
  );
  const hasOnlyKeys = extractList(/function isValidSiteConfig\(data\) \{[\s\S]*?data\.keys\(\)\.hasOnly\(\[([\s\S]*?)\]\)/);
  const updateChangedKeys = extractList(/match \/siteConfig\/\{docId\}[\s\S]*?changedKeys\(\)\.hasOnly\(\[([\s\S]*?)\]\)/);

  assert.deepEqual(hasOnlyKeys, expectedKeys);
  assert.deepEqual(updateChangedKeys, expectedKeys);

  assert.ok(
    /match \/siteConfig\/\{docId\}[\s\S]*allow create: if isAdmin\(\)[\s\S]*docId in \['public', 'draft'\][\s\S]*isValidSiteConfig\(incoming\(\)\)/.test(
      rules
    )
  );
  assert.ok(
    /match \/siteConfig\/\{docId\}[\s\S]*allow update: if isAdmin\(\)[\s\S]*docId in \['public', 'draft'\][\s\S]*isValidSiteConfig\(incoming\(\)\)/.test(
      rules
    )
  );
});

test('findSiteConfigRuleViolation accepts valid payloads and blocks shadow keys, missing keys, and invalid values', () => {
  const validPayload: Record<string, unknown> = {
    ...buildValidatedPlainSnapshot(DEFAULT_LIVE_CONTENT),
    updatedByUid: '3T60f9lm9xZtHzEkYxOSUwrYKLa2',
    updatedAt: 'SERVER_TIMESTAMP',
  };
  assert.equal(
    findSiteConfigRuleViolation(validPayload, '3T60f9lm9xZtHzEkYxOSUwrYKLa2'),
    null
  );

  assert.match(
    findSiteConfigRuleViolation(
      { ...validPayload, isSuperAdmin: true },
      '3T60f9lm9xZtHzEkYxOSUwrYKLa2'
    ) || '',
    /Unexpected shadow key/
  );

  const missingKeyPayload = { ...validPayload };
  delete missingKeyPayload.pageSeo;
  assert.match(
    findSiteConfigRuleViolation(missingKeyPayload, '3T60f9lm9xZtHzEkYxOSUwrYKLa2') || '',
    /Missing required siteConfig key/
  );

  assert.match(
    findSiteConfigRuleViolation(
      { ...validPayload, publicEmail: 'not-an-email' },
      '3T60f9lm9xZtHzEkYxOSUwrYKLa2'
    ) || '',
    /publicEmail/
  );

  assert.match(
    findSiteConfigRuleViolation(
      { ...validPayload, welcomeBgColor: '#123' },
      '3T60f9lm9xZtHzEkYxOSUwrYKLa2'
    ) || '',
    /welcomeBgColor/
  );
});

test('handlePublishConfirmed attributes CREATE vs UPDATE separately across siteConfig/draft, siteConfig/public, siteVersions, journeyStages, and principles', () => {
  const dashboardSrc = readProjectFile('src/components/AdminDashboard.tsx');
  const publishStart = dashboardSrc.indexOf('async function handlePublishConfirmed()');
  const publishEnd = dashboardSrc.indexOf('async function handleDiscardDraftLoadLive()');
  assert.ok(publishStart !== -1 && publishEnd > publishStart);
  const publishFn = dashboardSrc.slice(publishStart, publishEnd);

  assert.ok(publishFn.includes("currentPath = 'siteConfig/draft';"));
  assert.ok(publishFn.includes("currentPath = 'siteConfig/public';"));
  assert.ok(publishFn.includes('currentPath = `siteVersions/${versionId}`;'));
  assert.ok(publishFn.includes("currentPath = 'journeyStages';"));
  assert.ok(publishFn.includes("currentPath = 'principles';"));
  assert.ok(publishFn.includes('OperationType.CREATE'));
  assert.ok(publishFn.includes('OperationType.UPDATE'));
  assert.ok(
    publishFn.includes('reportAndFormatFirestoreError(err, currentOp, currentPath)')
  );
});

test('Authorized admin email remains mehmoodfarooq789@gmail.com in src/lib/firebase.ts', () => {
  const firebaseSrc = readProjectFile('src/lib/firebase.ts');
  assert.ok(
    firebaseSrc.includes("AUTHORIZED_ADMIN_EMAIL = 'mehmoodfarooq789@gmail.com'")
  );
});
