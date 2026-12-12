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
  collectAllSiteConfigRuleViolations,
  findSiteConfigRuleViolation,
  SITE_CONFIG_ALLOWED_KEYS,
  summarizeSiteConfigDiagnostics,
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
  assert.ok(Array.isArray(payload.aboutParagraphs) && payload.aboutParagraphs.length >= 1 && payload.aboutParagraphs.length <= 4);
  payload.aboutParagraphs.forEach((p, idx) => {
    assert.ok(
      typeof p === 'string' && p.length <= 1200 && (idx > 0 || p.length >= 1),
      `aboutParagraphs[${idx}] invalid`
    );
  });
  assert.ok(Array.isArray(payload.aboutExperience) && payload.aboutExperience.length <= 3);
  for (const exp of payload.aboutExperience as Array<Record<string, unknown>>) {
    assert.deepEqual(
      Object.keys(exp).sort(),
      ['organization', 'period', 'role', 'summary']
    );
    assert.ok(typeof exp.role === 'string' && exp.role.length <= 100);
    assert.ok(typeof exp.organization === 'string' && exp.organization.length <= 100);
    assert.ok(typeof exp.period === 'string' && exp.period.length <= 50);
    assert.ok(typeof exp.summary === 'string' && exp.summary.length <= 300);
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
  assert.ok(Array.isArray(payload.businessServices) && payload.businessServices.length <= 3);
  for (const svc of payload.businessServices as Array<Record<string, unknown>>) {
    assert.deepEqual(
      Object.keys(svc).sort(),
      ['description', 'title']
    );
    assert.ok(typeof svc.title === 'string' && svc.title.length <= 100);
    assert.ok(typeof svc.description === 'string' && svc.description.length <= 300);
  }
  assert.ok(typeof payload.connectHeading === 'string' && payload.connectHeading.length >= 2 && payload.connectHeading.length <= 140);
  assert.ok(typeof payload.connectDescription === 'string' && payload.connectDescription.length >= 10 && payload.connectDescription.length <= 500);
  assert.match(String(payload.publicEmail), /^[^\s@]{1,64}@[^\s@]{1,64}\.[^\s@]{2,30}$/);
  assert.ok(typeof payload.tiktokUrl === 'string' && payload.tiktokUrl.length >= 8 && payload.tiktokUrl.length <= 300);
  assert.ok(typeof payload.instagramUrl === 'string' && payload.instagramUrl.length >= 8 && payload.instagramUrl.length <= 300);
  assert.ok(typeof payload.linkedinUrl === 'string' && payload.linkedinUrl.length >= 8 && payload.linkedinUrl.length <= 300);
  assert.ok(typeof payload.facebookUrl === 'string' && payload.facebookUrl.length >= 8 && payload.facebookUrl.length <= 300);
  assert.ok(Array.isArray(payload.customSocialLinks) && payload.customSocialLinks.length <= 2);
  for (const link of payload.customSocialLinks as Array<Record<string, unknown>>) {
    assert.deepEqual(Object.keys(link).sort(), ['label', 'url']);
    assert.ok(typeof link.label === 'string' && link.label.length <= 60);
    assert.ok(typeof link.url === 'string' && link.url.length <= 300);
  }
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
    assert.ok(typeof entry.title === 'string' && entry.title.length <= 160);
    assert.ok(typeof entry.description === 'string' && entry.description.length <= 320);
    assert.ok(typeof entry.keywords === 'string' && entry.keywords.length <= 400);
    assert.ok(typeof entry.canonicalUrl === 'string' && entry.canonicalUrl.length <= 300);
    assert.ok(typeof entry.ogImageUrl === 'string' && entry.ogImageUrl.length <= 700000);
  }
}

test('firestore.rules restricts admin access exclusively to verified mehmoodfarooq789@gmail.com', () => {
  const rules = readProjectFile('firestore.rules');
  assert.ok(rules.includes('t.email_verified == true'));
  assert.ok(rules.includes('isAdminToken(request.auth.token)'));
  assert.ok(rules.includes("mehmoodfarooq789@gmail.com"));
  assert.ok(!rules.includes('info@trdispatch.us'));
  assert.ok(
    rules.includes("docId == 'public' || (docId == 'draft' && isAdmin())")
  );
  // Ensure no overly broad catch-all read/write rules exist
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.doesNotMatch(rules, /allow\s+(?:read|write)\s*:\s*if\s+true\b/);
  assert.doesNotMatch(rules, /allow\s+read,\s*write\s*:\s*if\s+request\.auth\s*!=\s*null/);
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

test('firestore.rules siteConfig validates all 57 exact keys, nested pageSeo, and every array element', () => {
  const rules = readProjectFile('firestore.rules');
  const expectedKeys = [
    ...SITE_CONFIG_ALLOWED_KEYS,
    'updatedByUid',
    'updatedAt',
  ].sort();

  const start = rules.indexOf('function isValidSiteConfigScalars(');
  const end = rules.indexOf('function isValidJourneyStage');
  assert.ok(start !== -1 && end > start);
  const siteConfigBlock = rules.slice(start, end);

  // Exact 57-field Pigeonhole lock + every distinct key validated
  assert.match(rules, /function isValidSiteConfig\(data\)[\s\S]*?return data\.size\(\) == 57\b/);
  for (const key of expectedKeys) {
    assert.match(
      siteConfigBlock,
      new RegExp(`\\b(?:d|data)\\.${key}\\b`),
      `firestore.rules isValidSiteConfig missing validation for key "${key}"`
    );
  }

  // Page SEO hardened across all 6 pages and exact 5 fields each
  assert.match(rules, /function isValidSeoEntry\(e\)[\s\S]*e\.size\(\) == 5\b/);
  assert.match(rules, /function isValidPageSeoMap\(p\)[\s\S]*p\.size\(\) == 6\b/);
  for (const page of ['about', 'journey', 'business', 'experience', 'contact', 'blog']) {
    assert.match(rules, new RegExp(`isValidSeoEntry\\(p\\.${page}\\)`));
  }

  // Every array item validated (not just [0])
  assert.match(rules, /function isValidParaList\(a\)[\s\S]*a\[0\][\s\S]*a\[1\][\s\S]*a\[2\][\s\S]*a\[3\]/);
  assert.match(rules, /function isValidExpList\(a\)[\s\S]*isValidExpItem\(a\[0\]\)[\s\S]*isValidExpItem\(a\[1\]\)[\s\S]*isValidExpItem\(a\[2\]\)/);
  assert.match(rules, /function isValidSvcList\(a\)[\s\S]*isValidServiceItem\(a\[0\]\)[\s\S]*isValidServiceItem\(a\[1\]\)[\s\S]*isValidServiceItem\(a\[2\]\)/);
  assert.match(rules, /function isValidSocList\(a\)[\s\S]*isValidSocialItem\(a\[0\]\)[\s\S]*isValidSocialItem\(a\[1\]\)/);

  // siteConfig permissions preserve draft secrecy and public get-only read
  assert.match(
    rules,
    /match \/siteConfig\/\{docId\}[\s\S]*allow get: if docId == 'public' \|\| \(docId == 'draft' && isAdmin\(\)\);[\s\S]*allow list: if false;/
  );
  assert.match(
    rules,
    /match \/siteConfig\/\{docId\}[\s\S]*allow create: if isAdmin\(\)[\s\S]*docId in \['public', 'draft'\][\s\S]*isValidSiteConfig\(request\.resource\.data\)/
  );
  assert.match(
    rules,
    /match \/siteConfig\/\{docId\}[\s\S]*allow update: if isAdmin\(\)[\s\S]*docId in \['public', 'draft'\][\s\S]*isValidSiteConfig\(request\.resource\.data\)/
  );
  assert.match(rules, /match \/siteConfig\/\{docId\}[\s\S]*allow delete: if false;/);

  // Public inquiry isolation
  assert.match(
    rules,
    /match \/inquiries\/\{inquiryId\}[\s\S]*allow get: if isAdmin\(\) && isValidId\(inquiryId\);[\s\S]*allow list: if isAdmin\(\);[\s\S]*allow create: if isValidId\(inquiryId\)[\s\S]*incoming\(\)\.status == 'new'[\s\S]*incoming\(\)\.adminNotes == ''[\s\S]*incoming\(\)\.createdAt == request\.time;/
  );
});

test('every operation on every Firestore collection evaluates strictly fewer than 1,000 expressions', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const parser = require('@firebase/eslint-plugin-security-rules/parser');
  const rules = readProjectFile('firestore.rules');
  const parsed = parser.parseForESLint(rules);
  const tree = parsed.services.tree as { children?: any[]; constructor?: { name?: string }; getText?: () => string };

  const funcs = new Map<string, any>();
  const matches: any[] = [];
  const walkTree = (node: any, fn: (n: any) => void) => {
    if (!node) return;
    fn(node);
    if (node.children) {
      for (const c of node.children) walkTree(c, fn);
    }
  };

  walkTree(tree, (node) => {
    const name = node.constructor?.name;
    if (name === 'FunctionDeclarationContext') {
      const fnName = node.children?.[1]?.getText?.() || '';
      if (fnName) funcs.set(fnName, node);
    } else if (name === 'MatchRuleDeclarationContext') {
      matches.push(node);
    }
  });

  const OP_NODES = new Set([
    'EqualityExpressionContext',
    'ExprInExpressionContext',
    'ExprIsTypeIdExpressionContext',
    'LogicalAndExpressionContext',
    'LogicalOrExpressionContext',
    'NotExpressionContext',
    'RelationalExpressionContext',
    'MemberLookupSimpleExpressionContext',
    'ListLookupSimpleExpressionContext',
    'IdMemberFunctionCallSimpleExpressionContext',
    'MemberFunctionCallSimpleExpressionContext',
    'FunctionCallSimpleExpressionContext',
  ]);
  const EXTRA_VALUE_NODES = new Set([
    'ListSimpleExpressionContext',
    'LiteralExpressionContext',
    'VariableSimpleExpressionContext',
  ]);

  const countNode = (node: any, depth = 0): { ops: number; all: number; ret: number } => {
    if (!node) return { ops: 0, all: 0, ret: 0 };
    const cname = node.constructor?.name || '';
    if (cname === 'FunctionCallSimpleExpressionContext') {
      const fnId =
        node.children?.find((c: any) => c.constructor?.name === 'LocalFunctionIdContext')?.getText?.() ||
        node.children?.[0]?.getText?.() ||
        '';
      let ops = 1;
      let all = 1;
      let ret = 0;
      for (const c of node.children || []) {
        if (c.constructor?.name === 'ExpressionListContext') {
          const sub = countNode(c, depth);
          ops += sub.ops;
          all += sub.all;
          ret += sub.ret;
        }
      }
      if (funcs.has(fnId) && depth < 20) {
        const fnNode = funcs.get(fnId);
        const body = fnNode.children?.find((c: any) => c.constructor?.name === 'FunctionBodyContext');
        const sub = countNode(body, depth + 1);
        ops += sub.ops;
        all += sub.all;
        ret += sub.ret;
      }
      return { ops, all, ret };
    }

    let ops = OP_NODES.has(cname) ? 1 : 0;
    let all = OP_NODES.has(cname) || EXTRA_VALUE_NODES.has(cname) ? 1 : 0;
    let ret = cname === 'ReturnStatementContext' ? 1 : 0;
    for (const c of node.children || []) {
      const sub = countNode(c, depth);
      ops += sub.ops;
      all += sub.all;
      ret += sub.ret;
    }
    return { ops, all, ret };
  };

  let checkedOperations = 0;
  for (const m of matches) {
    const pathDecl = m.children?.find((c: any) => c.constructor?.name === 'PathDeclContext')?.getText?.() || '';
    if (pathDecl === '/databases/{database}/documents') continue;
    for (const stmt of m.children || []) {
      if (stmt.constructor?.name !== 'MatchStatementContext') continue;
      for (const p of stmt.children || []) {
        if (p.constructor?.name !== 'PermissionDeclarationContext') continue;
        const opNames = (p.children || [])
          .filter((c: any) => c.constructor?.name === 'OperationIdContext')
          .map((c: any) => c.getText());
        const body = (p.children || []).find((c: any) => c.constructor?.name === 'PermissionBodyContext');
        const { ops, all, ret } = countNode(body);
        checkedOperations++;
        assert.ok(
          ops < 1000 && all < 1000 && all + ret < 960,
          `${pathDecl} [${opNames.join(',')}] exceeded safe Firestore expression budget: CEL_OPS=${ops}, ALL_NODES=${all}, ALL+RET=${all + ret}`
        );
      }
    }
  }
  assert.ok(checkedOperations >= 25, `Expected >=25 rules checked, got ${checkedOperations}`);

  const dbMatch = matches.find(
    (m) =>
      (m.children?.find((c: any) => c.constructor?.name === 'PathDeclContext')?.getText?.() || '') ===
      '/databases/{database}/documents'
  );
  assert.ok(dbMatch, 'Expected /databases/{database}/documents match block');
  let rootFunctionCount = 0;
  for (const stmt of dbMatch.children || []) {
    if (stmt.constructor?.name !== 'MatchStatementContext') continue;
    for (const child of stmt.children || []) {
      if (child.constructor?.name === 'FunctionDeclarationContext') {
        rootFunctionCount++;
      }
    }
  }
  assert.ok(
    rootFunctionCount <= 6,
    `Database-root scope must stay compact (<=6 functions) to avoid Firebase rules compiler complexity errors; found ${rootFunctionCount}`
  );
});

test('findSiteConfigRuleViolation blocks shadow keys, missing keys, invalid nested pageSeo, and invalid array items past index 0', () => {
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

  // PageSeo nested shadow key & oversized field rejection across all pages
  const badPageSeoExtra = structuredClone(validPayload) as Record<string, any>;
  badPageSeoExtra.pageSeo.blog.injected = 'evil';
  assert.match(
    findSiteConfigRuleViolation(badPageSeoExtra, '3T60f9lm9xZtHzEkYxOSUwrYKLa2') || '',
    /pageSeo\.blog/
  );

  const badPageSeoLong = structuredClone(validPayload) as Record<string, any>;
  badPageSeoLong.pageSeo.contact.title = 'x'.repeat(161);
  assert.match(
    findSiteConfigRuleViolation(badPageSeoLong, '3T60f9lm9xZtHzEkYxOSUwrYKLa2') || '',
    /pageSeo\.contact\.title/
  );

  // Array items past index [0] must also be validated & bounded
  const badSecondExp = structuredClone(validPayload) as Record<string, any>;
  badSecondExp.aboutExperience = [
    { role: 'CEO', organization: 'TRD', period: '2024', summary: 'Valid item' },
    { role: 'Ops', organization: 'TRD', period: '2025', summary: 'x'.repeat(301) },
  ];
  assert.match(
    findSiteConfigRuleViolation(badSecondExp, '3T60f9lm9xZtHzEkYxOSUwrYKLa2') || '',
    /aboutExperience\[1\]\.summary/
  );

  const badSecondSvc = structuredClone(validPayload) as Record<string, any>;
  badSecondSvc.businessServices = [
    { title: 'Valid', description: 'Valid description' },
    { title: 'Second', description: 'Desc', extraKey: true },
  ];
  assert.match(
    findSiteConfigRuleViolation(badSecondSvc, '3T60f9lm9xZtHzEkYxOSUwrYKLa2') || '',
    /businessServices\[1\]/
  );

  const badSecondSocial = structuredClone(validPayload) as Record<string, any>;
  badSecondSocial.customSocialLinks = [
    { label: 'X', url: 'https://x.com/test' },
    { label: 'TooLong'.repeat(12), url: 'https://example.com' },
  ];
  assert.match(
    findSiteConfigRuleViolation(badSecondSocial, '3T60f9lm9xZtHzEkYxOSUwrYKLa2') || '',
    /customSocialLinks\[1\]\.label/
  );

  const tooManyParagraphs = structuredClone(validPayload) as Record<string, any>;
  tooManyParagraphs.aboutParagraphs = ['One', 'Two', 'Three', 'Four', 'Five'];
  assert.match(
    findSiteConfigRuleViolation(tooManyParagraphs, '3T60f9lm9xZtHzEkYxOSUwrYKLa2') || '',
    /aboutParagraphs/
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
  assert.ok(publishFn.includes('await setDoc(draftRef, payload);'));
  assert.ok(publishFn.includes('await setDoc(publicRef, payload);'));
  assert.doesNotMatch(publishFn, /merge\s*:\s*true/);
  assert.doesNotMatch(publishFn, /updateDoc\(/);
  assert.ok(
    publishFn.includes('reportAndFormatFirestoreError(err, currentOp, currentPath)')
  );
});

test('handleSaveDraft and repeated handlePublishConfirmed produce identical 57-key full-document payloads accepted by rules', () => {
  const uid = '3T60f9lm9xZtHzEkYxOSUwrYKLa2';
  const draftPayload: Record<string, unknown> = {
    ...buildValidatedPlainSnapshot(DEFAULT_LIVE_CONTENT),
    updatedByUid: uid,
    updatedAt: 'SERVER_TIMESTAMP',
  };
  assert.equal(Object.keys(draftPayload).length, 57);
  assert.equal(findSiteConfigRuleViolation(draftPayload, uid), null);
  assertMatchesFirestoreSiteConfigRules(draftPayload, uid);

  // Repeated publish after an edit must keep the exact 57-key schema with valid updatedByUid & updatedAt
  const editedContent = {
    ...DEFAULT_LIVE_CONTENT,
    brandName: 'Mehmood Farooq',
    tagline: 'Scaling Cross-Border Freight Operations.',
    aboutParagraphs: [
      ...DEFAULT_LIVE_CONTENT.aboutParagraphs,
      'Fourth verified bio paragraph for repeated publish test.',
    ],
  };
  const repeatPublishPayload: Record<string, unknown> = {
    ...buildValidatedPlainSnapshot(editedContent),
    updatedByUid: uid,
    updatedAt: 'SERVER_TIMESTAMP',
  };
  assert.equal(Object.keys(repeatPublishPayload).length, 57);
  assert.equal(findSiteConfigRuleViolation(repeatPublishPayload, uid), null);
  assertMatchesFirestoreSiteConfigRules(repeatPublishPayload, uid);
});

test('summarizeSiteConfigDiagnostics identifies failing conditions without leaking emails, UIDs, or tokens', () => {
  const uid = '3T60f9lm9xZtHzEkYxOSUwrYKLa2';
  const badPayload: Record<string, unknown> = {
    ...buildValidatedPlainSnapshot(DEFAULT_LIVE_CONTENT),
    brandName: 'X',
    publicEmail: 'mehmoodfarooq789@gmail.com',
    heroHeading: 'SecretDraftHeading',
    updatedByUid: uid,
    updatedAt: 'SERVER_TIMESTAMP',
    shadowInjectedKey: 'secret-token-value',
  };
  const summary = summarizeSiteConfigDiagnostics(
    badPayload,
    uid,
    'update',
    'siteConfig/draft'
  );
  assert.equal(summary.operation, 'update');
  assert.equal(summary.path, 'siteConfig/draft');
  assert.equal(summary.keyCount, 58);
  assert.deepEqual(summary.unexpectedKeys, ['shadowInjectedKey']);
  assert.equal(summary.uidMatched, true);
  assert.equal(summary.hasUpdatedAtValue, true);
  assert.ok(
    summary.failingConditions.some((msg) => msg.includes('brandName'))
  );
  assert.ok(
    summary.failingConditions.some((msg) => msg.includes('shadowInjectedKey'))
  );

  const serialized = JSON.stringify(summary);
  assert.equal(serialized.includes('mehmoodfarooq789@gmail.com'), false);
  assert.equal(serialized.includes(uid), false);
  assert.equal(serialized.includes('SecretDraftHeading'), false);
  assert.equal(serialized.includes('secret-token-value'), false);

  const validSummary = summarizeSiteConfigDiagnostics(
    {
      ...buildValidatedPlainSnapshot(DEFAULT_LIVE_CONTENT),
      updatedByUid: uid,
      updatedAt: 'SERVER_TIMESTAMP',
    },
    uid,
    'update',
    'siteConfig/draft'
  );
  assert.deepEqual(validSummary.failingConditions, []);
  assert.equal(collectAllSiteConfigRuleViolations({
    ...buildValidatedPlainSnapshot(DEFAULT_LIVE_CONTENT),
    updatedByUid: uid,
    updatedAt: null,
  }, uid).length > 0, true);
});

test('Authorized admin email remains mehmoodfarooq789@gmail.com in src/lib/firebase.ts', () => {
  const firebaseSrc = readProjectFile('src/lib/firebase.ts');
  assert.ok(
    firebaseSrc.includes("AUTHORIZED_ADMIN_EMAIL = 'mehmoodfarooq789@gmail.com'")
  );
});

test('normalizeSiteConfig and buildValidatedPlainSnapshot scrub obsolete portrait URLs and malformed arrays safely', () => {
  const obsoletePath = '/src/assets/images/hero_executive_portrait_1795727162039.jpg';
  const normalized = normalizeSiteConfig({
    heroPortraitUrl: obsoletePath,
    seoOgImageUrl: obsoletePath,
    pageSeo: {
      about: { ogImageUrl: obsoletePath },
    },
  });

  assert.equal(normalized.heroPortraitUrl, DEFAULT_LIVE_CONTENT.heroPortraitUrl);
  assert.equal(normalized.seoOgImageUrl, DEFAULT_LIVE_CONTENT.seoOgImageUrl);
  assert.equal(normalized.pageSeo.about.ogImageUrl, '');

  const snapshot = buildValidatedPlainSnapshot({
    ...DEFAULT_LIVE_CONTENT,
    heroPortraitUrl: obsoletePath,
    seoOgImageUrl: obsoletePath,
    pageSeo: {
      ...DEFAULT_LIVE_CONTENT.pageSeo,
      blog: {
        ...DEFAULT_LIVE_CONTENT.pageSeo.blog,
        ogImageUrl: obsoletePath,
      },
    },
    aboutExperience: [
      {} as any,
      { role: 'Founder', organization: 'TRD LLC', period: '2024', summary: 'Active role' },
    ],
    businessServices: [
      {} as any,
      { title: 'Dispatch', description: 'Carrier freight support' },
    ],
    customSocialLinks: [
      {} as any,
      { label: 'X', url: 'https://x.com/mehmood' },
    ],
  });

  assert.equal(snapshot.heroPortraitUrl, DEFAULT_LIVE_CONTENT.heroPortraitUrl);
  assert.equal(snapshot.seoOgImageUrl, DEFAULT_LIVE_CONTENT.seoOgImageUrl);
  assert.equal(snapshot.pageSeo.blog.ogImageUrl, '');
  assert.equal(snapshot.aboutExperience.length, 1);
  assert.equal(snapshot.businessServices.length, 1);
  assert.equal(snapshot.customSocialLinks.length, 1);
});

test('collectAllSiteConfigRuleViolations enforces tightened email regex bounds matching firestore.rules', () => {
  const basePayload: Record<string, unknown> = {
    ...buildValidatedPlainSnapshot(DEFAULT_LIVE_CONTENT),
    updatedByUid: '3T60f9lm9xZtHzEkYxOSUwrYKLa2',
    updatedAt: 'SERVER_TIMESTAMP',
  };

  assert.match(
    findSiteConfigRuleViolation(
      { ...basePayload, publicEmail: `${'a'.repeat(65)}@trdispatch.us` },
      '3T60f9lm9xZtHzEkYxOSUwrYKLa2'
    ) || '',
    /publicEmail/
  );
  assert.match(
    findSiteConfigRuleViolation(
      { ...basePayload, publicEmail: 'info@trdispatch.x' },
      '3T60f9lm9xZtHzEkYxOSUwrYKLa2'
    ) || '',
    /publicEmail/
  );
  assert.equal(
    findSiteConfigRuleViolation(
      { ...basePayload, publicEmail: 'info@trdispatch.us' },
      '3T60f9lm9xZtHzEkYxOSUwrYKLa2'
    ),
    null
  );
});

test('AdminDashboard initializes default portrait as WebP and validates blog post lengths before Firestore write', () => {
  const dashboardSrc = readProjectFile('src/components/AdminDashboard.tsx');
  assert.ok(dashboardSrc.includes("id: 'default_hero_portrait'"));
  assert.match(
    dashboardSrc,
    /id:\s*'default_hero_portrait'[\s\S]*?mimeType:\s*'image\/webp'/
  );
  assert.ok(dashboardSrc.includes('Article title must be at least 3 characters.'));
  assert.ok(dashboardSrc.includes('Article excerpt must be at least 10 characters.'));
  assert.ok(dashboardSrc.includes('Article content must be at least 20 characters.'));
  assert.ok(dashboardSrc.includes('Article category must be at least 2 characters.'));
});

