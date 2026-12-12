import {
  clampString,
  DEFAULT_LIVE_CONTENT,
  DEFAULT_PAGE_SEO,
  EMAIL_REGEX,
  HEX_COLOR_REGEX,
  isObsoletePortraitUrl,
  type LiveSiteContent,
  type PageSeoMap,
  type PublicPageKey,
  type WelcomeAnimationStyle,
} from '../data/siteConfig.ts';

export const SITE_CONFIG_ALLOWED_KEYS = [
  'brandName',
  'heroHeading',
  'tagline',
  'profession',
  'location',
  'heroDescription',
  'heroPortraitUrl',
  'heroPortraitAlt',
  'heroPrimaryCtaLabel',
  'heroPrimaryCtaUrl',
  'heroSecondaryCtaLabel',
  'heroSecondaryCtaUrl',
  'aboutHeading',
  'aboutParagraphs',
  'aboutExperience',
  'aboutWorkspaceUrl',
  'aboutWorkspaceAlt',
  'businessHeading',
  'businessName',
  'businessCountry',
  'businessState',
  'businessRegistration',
  'businessIndustry',
  'businessDescription',
  'businessWebsiteUrl',
  'businessLogoUrl',
  'businessShowcaseUrl',
  'businessShowcaseAlt',
  'businessServices',
  'connectHeading',
  'connectDescription',
  'publicEmail',
  'tiktokUrl',
  'instagramUrl',
  'linkedinUrl',
  'facebookUrl',
  'customSocialLinks',
  'welcomeEnabled',
  'welcomeName',
  'welcomeTagline',
  'welcomeDurationMs',
  'welcomeBgColor',
  'welcomeStyle',
  'seoTitle',
  'seoDescription',
  'seoKeywords',
  'seoOgImageUrl',
  'seoFaviconUrl',
  'siteBaseUrl',
  'canonicalUrl',
  'googleSiteVerification',
  'pageSeo',
  'footerDescription',
  'footerCopyright',
  'sectionVisibility',
] as const;

export function buildValidatedPlainSnapshot(
  source: LiveSiteContent
): LiveSiteContent {
  const cleanedParagraphs = source.aboutParagraphs
    .map((p) => clampString(p, 1200))
    .filter((p) => p.length > 0)
    .slice(0, 4);

  const safeParagraphs =
    cleanedParagraphs.length > 0
      ? cleanedParagraphs
      : [DEFAULT_LIVE_CONTENT.aboutParagraphs[0]];

  const safeExperience = source.aboutExperience
    .filter((e) => (e?.role || '').trim() || (e?.organization || '').trim())
    .slice(0, 3)
    .map((exp) => ({
      role: clampString(exp?.role || 'Role', 100),
      organization: clampString(exp?.organization || '', 100),
      period: clampString(exp?.period || '', 50),
      summary: clampString(exp?.summary || '', 300),
    }));

  const safeServices = source.businessServices
    .filter((s) => (s?.title || '').trim() || (s?.description || '').trim())
    .slice(0, 3)
    .map((svc) => ({
      title: clampString(svc?.title || 'Service', 100),
      description: clampString(svc?.description || '', 300),
    }));

  const safeCustomSocials = source.customSocialLinks
    .filter((l) => (l?.label || '').trim() && (l?.url || '').trim())
    .slice(0, 2)
    .map((link) => ({
      label: clampString(link?.label || '', 60),
      url: clampString(link?.url || '', 300),
    }));

  const pageKeys: PublicPageKey[] = [
    'about',
    'journey',
    'business',
    'experience',
    'contact',
    'blog',
  ];
  const safePageSeo = {} as PageSeoMap;
  for (const key of pageKeys) {
    const entry = source.pageSeo?.[key] || DEFAULT_PAGE_SEO[key];
    const pageOgUrl = clampString(entry?.ogImageUrl || '', 700000);
    safePageSeo[key] = {
      title: clampString(entry?.title || DEFAULT_PAGE_SEO[key].title, 160),
      description: clampString(
        entry?.description || DEFAULT_PAGE_SEO[key].description,
        320
      ),
      keywords: clampString(entry?.keywords || '', 400),
      canonicalUrl: clampString(entry?.canonicalUrl || '', 300),
      ogImageUrl: isObsoletePortraitUrl(pageOgUrl) ? '' : pageOgUrl,
    };
  }

  const rawPortraitUrl = clampString(source.heroPortraitUrl || '', 700000);
  const safePortraitUrl =
    !rawPortraitUrl || isObsoletePortraitUrl(rawPortraitUrl)
      ? DEFAULT_LIVE_CONTENT.heroPortraitUrl
      : rawPortraitUrl;

  return {
    brandName: clampString(source.brandName, 100),
    heroHeading: clampString(source.heroHeading, 140),
    tagline: clampString(source.tagline, 140),
    profession: clampString(source.profession, 160),
    location: clampString(source.location, 80),
    heroDescription: clampString(source.heroDescription, 500),
    heroPortraitUrl: safePortraitUrl,
    heroPortraitAlt: clampString(
      source.heroPortraitAlt || DEFAULT_LIVE_CONTENT.heroPortraitAlt,
      240
    ),
    heroPrimaryCtaLabel:
      clampString(source.heroPrimaryCtaLabel, 60) || 'Explore My Journey',
    heroPrimaryCtaUrl:
      clampString(source.heroPrimaryCtaUrl, 300) || '/journey',
    heroSecondaryCtaLabel:
      clampString(source.heroSecondaryCtaLabel, 60) || 'Connect With Me',
    heroSecondaryCtaUrl:
      clampString(source.heroSecondaryCtaUrl, 300) || '/contact',
    aboutHeading: clampString(source.aboutHeading, 140),
    aboutParagraphs: safeParagraphs,
    aboutExperience: safeExperience,
    aboutWorkspaceUrl:
      clampString(source.aboutWorkspaceUrl, 700000) ||
      DEFAULT_LIVE_CONTENT.aboutWorkspaceUrl,
    aboutWorkspaceAlt: clampString(
      source.aboutWorkspaceAlt || DEFAULT_LIVE_CONTENT.aboutWorkspaceAlt,
      240
    ),
    businessHeading: clampString(source.businessHeading, 140),
    businessName: clampString(source.businessName, 140),
    businessCountry:
      clampString(source.businessCountry, 120) || 'United States of America',
    businessState:
      clampString(source.businessState || source.businessRegistration, 120) ||
      'Wyoming, USA',
    businessRegistration:
      clampString(source.businessState || source.businessRegistration, 120) ||
      'Wyoming, USA',
    businessIndustry: clampString(source.businessIndustry, 120),
    businessDescription: clampString(source.businessDescription, 600),
    businessWebsiteUrl: clampString(source.businessWebsiteUrl, 300),
    businessLogoUrl: clampString(source.businessLogoUrl, 700000),
    businessShowcaseUrl:
      clampString(source.businessShowcaseUrl, 700000) ||
      DEFAULT_LIVE_CONTENT.businessShowcaseUrl,
    businessShowcaseAlt: clampString(
      source.businessShowcaseAlt || DEFAULT_LIVE_CONTENT.businessShowcaseAlt,
      240
    ),
    businessServices: safeServices,
    connectHeading: clampString(source.connectHeading, 140),
    connectDescription: clampString(source.connectDescription, 500),
    publicEmail: clampString(source.publicEmail, 160),
    tiktokUrl: clampString(source.tiktokUrl, 300),
    instagramUrl: clampString(source.instagramUrl, 300),
    linkedinUrl: clampString(source.linkedinUrl, 300),
    facebookUrl: clampString(source.facebookUrl, 300),
    customSocialLinks: safeCustomSocials,
    welcomeEnabled: Boolean(source.welcomeEnabled),
    welcomeName: clampString(source.welcomeName || 'MEHMOOD FAROOQ', 100),
    welcomeTagline: clampString(
      source.welcomeTagline || 'BUILDING BEYOND BORDERS.',
      140
    ),
    welcomeDurationMs: Math.round(
      Math.min(
        6000,
        Math.max(2000, Number(source.welcomeDurationMs) || 3600)
      )
    ),
    welcomeBgColor: HEX_COLOR_REGEX.test(source.welcomeBgColor.trim())
      ? source.welcomeBgColor.trim()
      : '#080808',
    welcomeStyle: (['cinematic', 'editorial', 'minimal'].includes(
      source.welcomeStyle
    )
      ? source.welcomeStyle
      : 'cinematic') as WelcomeAnimationStyle,
    seoTitle: clampString(source.seoTitle || DEFAULT_LIVE_CONTENT.seoTitle, 160),
    seoDescription: clampString(
      source.seoDescription || DEFAULT_LIVE_CONTENT.seoDescription,
      320
    ),
    seoKeywords: clampString(source.seoKeywords, 400),
    seoOgImageUrl: (() => {
      const rawOg = clampString(source.seoOgImageUrl || '', 700000);
      return isObsoletePortraitUrl(rawOg)
        ? DEFAULT_LIVE_CONTENT.seoOgImageUrl
        : rawOg;
    })(),
    seoFaviconUrl: clampString(source.seoFaviconUrl, 700000),
    siteBaseUrl: clampString(source.siteBaseUrl || '', 300),
    canonicalUrl: clampString(source.canonicalUrl || '', 300),
    googleSiteVerification: clampString(
      source.googleSiteVerification || '',
      200
    ),
    pageSeo: safePageSeo,
    footerDescription: clampString(source.footerDescription, 300),
    footerCopyright: clampString(
      source.footerCopyright || DEFAULT_LIVE_CONTENT.footerCopyright,
      160
    ),
    sectionVisibility: {
      about: Boolean(source.sectionVisibility?.about ?? true),
      journey: Boolean(source.sectionVisibility?.journey ?? true),
      business: Boolean(source.sectionVisibility?.business ?? true),
      principles: Boolean(source.sectionVisibility?.principles ?? true),
      connect: Boolean(source.sectionVisibility?.connect ?? true),
    },
  };
}

export function validateContentBeforeSave(
  snapshot: LiveSiteContent
): string | null {
  if (snapshot.brandName.length < 2 || snapshot.heroHeading.length < 2) {
    return 'Brand name and Hero heading must each be at least 2 characters.';
  }
  if (
    snapshot.tagline.length < 2 ||
    snapshot.profession.length < 2 ||
    snapshot.location.length < 2
  ) {
    return 'Tagline, Profession title, and Location must each be at least 2 characters.';
  }
  if (snapshot.heroDescription.length < 10) {
    return 'Hero description must be at least 10 characters.';
  }
  if (snapshot.aboutHeading.length < 2) {
    return 'About section heading must be at least 2 characters.';
  }
  if (
    snapshot.businessHeading.length < 2 ||
    snapshot.businessName.length < 2 ||
    snapshot.businessCountry.length < 2 ||
    snapshot.businessState.length < 2 ||
    snapshot.businessRegistration.length < 2 ||
    snapshot.businessIndustry.length < 2
  ) {
    return 'Business heading, company name, country, state, and industry must each be at least 2 characters.';
  }
  if (snapshot.businessDescription.length < 10) {
    return 'Business description must be at least 10 characters.';
  }
  if (snapshot.connectHeading.length < 2) {
    return 'Contact section heading must be at least 2 characters.';
  }
  if (snapshot.connectDescription.length < 10) {
    return 'Contact section description must be at least 10 characters.';
  }
  if (!EMAIL_REGEX.test(snapshot.publicEmail)) {
    return 'Public contact email must be a valid email address.';
  }
  if (snapshot.welcomeName.length < 2 || snapshot.welcomeTagline.length < 2) {
    return 'Welcome animation name and tagline must each be at least 2 characters.';
  }
  if (!HEX_COLOR_REGEX.test(snapshot.welcomeBgColor)) {
    return 'Welcome background color must be a valid 6-digit hex code (e.g. #080808).';
  }
  if (
    snapshot.businessWebsiteUrl.length < 8 ||
    snapshot.tiktokUrl.length < 8 ||
    snapshot.instagramUrl.length < 8 ||
    snapshot.linkedinUrl.length < 8 ||
    snapshot.facebookUrl.length < 8
  ) {
    return 'Business website and social URLs must be full links (at least 8 characters, e.g. https://...).';
  }
  if (snapshot.seoTitle.length < 2 || snapshot.seoDescription.length < 10) {
    return 'SEO title (2+ chars) and meta description (10+ chars) are required.';
  }
  if (snapshot.footerCopyright.length < 2) {
    return 'Footer copyright text must be at least 2 characters.';
  }
  const approxBytes = new TextEncoder().encode(JSON.stringify(snapshot)).length;
  if (approxBytes > 940_000) {
    return `Combined website configuration exceeds Firestore’s 1 MB document limit (${Math.round(
      approxBytes / 1024
    )} KB). Upload large photographs through Firebase Storage instead of embedded data URLs.`;
  }
  return null;
}

export function collectAllSiteConfigRuleViolations(
  payload: Record<string, unknown>,
  expectedUid: string
): string[] {
  const errors: string[] = [];
  const keys = Object.keys(payload);
  for (const requiredKey of EXPECTED_SITE_CONFIG_PAYLOAD_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(payload, requiredKey)) {
      errors.push(`Missing required siteConfig key: ${requiredKey}`);
    }
  }
  for (const actualKey of keys) {
    if (!EXPECTED_SITE_CONFIG_PAYLOAD_KEYS.has(actualKey)) {
      errors.push(`Unexpected shadow key in siteConfig payload: ${actualKey}`);
    }
  }
  if (keys.length !== 57) {
    errors.push(`siteConfig payload key count mismatch: expected 57, got ${keys.length}`);
  }
  if (payload.updatedByUid !== expectedUid || !expectedUid) {
    errors.push('updatedByUid does not match authenticated UID');
  }
  if (payload.updatedAt === undefined || payload.updatedAt === null) {
    errors.push('updatedAt must be present (serverTimestamp or timestamp)');
  }

  const checkStr = (key: string, min: number, max: number) => {
    const val = payload[key];
    if (typeof val !== 'string') {
      errors.push(`${key} must be a string`);
      return;
    }
    if (val.length < min || val.length > max) {
      errors.push(`${key} length (${val.length}) must be between ${min} and ${max}`);
    }
  };

  const stringChecks: Array<[string, number, number]> = [
    ['brandName', 2, 100],
    ['heroHeading', 2, 140],
    ['tagline', 2, 140],
    ['profession', 2, 160],
    ['location', 2, 80],
    ['heroDescription', 10, 500],
    ['heroPortraitUrl', 1, 700000],
    ['heroPortraitAlt', 0, 240],
    ['heroPrimaryCtaLabel', 1, 60],
    ['heroPrimaryCtaUrl', 1, 300],
    ['heroSecondaryCtaLabel', 1, 60],
    ['heroSecondaryCtaUrl', 1, 300],
    ['aboutHeading', 2, 140],
    ['aboutWorkspaceUrl', 1, 700000],
    ['aboutWorkspaceAlt', 0, 240],
    ['businessHeading', 2, 140],
    ['businessName', 2, 140],
    ['businessCountry', 2, 120],
    ['businessState', 2, 120],
    ['businessRegistration', 2, 120],
    ['businessIndustry', 2, 120],
    ['businessDescription', 10, 600],
    ['businessWebsiteUrl', 8, 300],
    ['businessLogoUrl', 0, 700000],
    ['businessShowcaseUrl', 1, 700000],
    ['businessShowcaseAlt', 0, 240],
    ['connectHeading', 2, 140],
    ['connectDescription', 10, 500],
    ['publicEmail', 5, 160],
    ['tiktokUrl', 8, 300],
    ['instagramUrl', 8, 300],
    ['linkedinUrl', 8, 300],
    ['facebookUrl', 8, 300],
    ['welcomeName', 2, 100],
    ['welcomeTagline', 2, 140],
    ['welcomeBgColor', 7, 7],
    ['seoTitle', 2, 160],
    ['seoDescription', 10, 320],
    ['seoKeywords', 0, 400],
    ['seoOgImageUrl', 0, 700000],
    ['seoFaviconUrl', 0, 700000],
    ['siteBaseUrl', 0, 300],
    ['canonicalUrl', 0, 300],
    ['googleSiteVerification', 0, 200],
    ['footerDescription', 0, 300],
    ['footerCopyright', 2, 160],
  ];

  for (const [key, min, max] of stringChecks) {
    checkStr(key, min, max);
  }

  if (!EMAIL_REGEX.test(String(payload.publicEmail))) {
    errors.push('publicEmail failed email format validation');
  }
  if (!HEX_COLOR_REGEX.test(String(payload.welcomeBgColor))) {
    errors.push('welcomeBgColor must be a 6-digit hex color');
  }
  if (typeof payload.welcomeEnabled !== 'boolean') {
    errors.push('welcomeEnabled must be boolean');
  }
  if (
    typeof payload.welcomeDurationMs !== 'number' ||
    !Number.isFinite(payload.welcomeDurationMs) ||
    payload.welcomeDurationMs < 2000 ||
    payload.welcomeDurationMs > 6000
  ) {
    errors.push('welcomeDurationMs must be a number between 2000 and 6000');
  }
  if (!['cinematic', 'editorial', 'minimal'].includes(String(payload.welcomeStyle))) {
    errors.push('welcomeStyle must be cinematic, editorial, or minimal');
  }

  if (
    !Array.isArray(payload.aboutParagraphs) ||
    payload.aboutParagraphs.length < 1 ||
    payload.aboutParagraphs.length > 4
  ) {
    errors.push('aboutParagraphs must have 1 to 4 items');
  } else {
    for (let i = 0; i < payload.aboutParagraphs.length; i++) {
      const p = payload.aboutParagraphs[i];
      if (typeof p !== 'string' || p.length > 1200 || (i === 0 && p.length < 1)) {
        errors.push(`aboutParagraphs[${i}] must be a valid string <= 1200 chars`);
      }
    }
  }

  if (!Array.isArray(payload.aboutExperience) || payload.aboutExperience.length > 3) {
    errors.push('aboutExperience must have at most 3 items');
  } else {
    const expLimits: Array<[string, number]> = [
      ['role', 100],
      ['organization', 100],
      ['period', 50],
      ['summary', 300],
    ];
    for (let i = 0; i < payload.aboutExperience.length; i++) {
      const item = payload.aboutExperience[i] as Record<string, unknown>;
      if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item) ||
        Object.keys(item).length !== 4
      ) {
        errors.push(`aboutExperience[${i}] must contain exactly 4 fields`);
        continue;
      }
      for (const [k, maxLen] of expLimits) {
        if (typeof item[k] !== 'string' || item[k].length > maxLen) {
          errors.push(`aboutExperience[${i}].${k} must be a string <= ${maxLen} chars`);
        }
      }
    }
  }

  if (!Array.isArray(payload.businessServices) || payload.businessServices.length > 3) {
    errors.push('businessServices must have at most 3 items');
  } else {
    const svcLimits: Array<[string, number]> = [
      ['title', 100],
      ['description', 300],
    ];
    for (let i = 0; i < payload.businessServices.length; i++) {
      const item = payload.businessServices[i] as Record<string, unknown>;
      if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item) ||
        Object.keys(item).length !== 2
      ) {
        errors.push(`businessServices[${i}] must contain exactly 2 fields`);
        continue;
      }
      for (const [k, maxLen] of svcLimits) {
        if (typeof item[k] !== 'string' || item[k].length > maxLen) {
          errors.push(`businessServices[${i}].${k} must be a string <= ${maxLen} chars`);
        }
      }
    }
  }

  if (!Array.isArray(payload.customSocialLinks) || payload.customSocialLinks.length > 2) {
    errors.push('customSocialLinks must have at most 2 items');
  } else {
    const socialLimits: Array<[string, number]> = [
      ['label', 60],
      ['url', 300],
    ];
    for (let i = 0; i < payload.customSocialLinks.length; i++) {
      const item = payload.customSocialLinks[i] as Record<string, unknown>;
      if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item) ||
        Object.keys(item).length !== 2
      ) {
        errors.push(`customSocialLinks[${i}] must contain exactly 2 fields`);
        continue;
      }
      for (const [k, maxLen] of socialLimits) {
        if (typeof item[k] !== 'string' || item[k].length > maxLen) {
          errors.push(`customSocialLinks[${i}].${k} must be a string <= ${maxLen} chars`);
        }
      }
    }
  }

  const vis = payload.sectionVisibility as Record<string, unknown> | undefined;
  const visKeys = ['about', 'journey', 'business', 'principles', 'connect'];
  if (
    !vis ||
    typeof vis !== 'object' ||
    Array.isArray(vis) ||
    Object.keys(vis).length !== 5 ||
    !visKeys.every((k) => typeof vis[k] === 'boolean')
  ) {
    errors.push('sectionVisibility must contain exactly 5 boolean keys');
  }

  const pageSeo = payload.pageSeo as Record<string, Record<string, unknown>> | undefined;
  const pageKeys = ['about', 'journey', 'business', 'experience', 'contact', 'blog'];
  const entryLimits: Array<[string, number]> = [
    ['title', 160],
    ['description', 320],
    ['keywords', 400],
    ['canonicalUrl', 300],
    ['ogImageUrl', 700000],
  ];
  if (
    !pageSeo ||
    typeof pageSeo !== 'object' ||
    Array.isArray(pageSeo) ||
    Object.keys(pageSeo).length !== 6
  ) {
    errors.push('pageSeo must contain exactly 6 page entries');
  } else {
    for (const pk of pageKeys) {
      const entry = pageSeo[pk];
      if (
        !entry ||
        typeof entry !== 'object' ||
        Array.isArray(entry) ||
        Object.keys(entry).length !== 5
      ) {
        errors.push(`pageSeo.${pk} must contain exactly 5 string fields`);
        continue;
      }
      for (const [ek, maxLen] of entryLimits) {
        if (typeof entry[ek] !== 'string' || entry[ek].length > maxLen) {
          errors.push(`pageSeo.${pk}.${ek} must be a string <= ${maxLen} chars`);
        }
      }
    }
  }

  return errors;
}

export interface SafeSiteConfigDiagnostics {
  operation: string;
  path: string;
  keyCount: number;
  expectedKeyCount: number;
  missingKeys: string[];
  unexpectedKeys: string[];
  uidMatched: boolean;
  hasUpdatedAtValue: boolean;
  arrayLengths: {
    aboutParagraphs: number;
    aboutExperience: number;
    businessServices: number;
    customSocialLinks: number;
  };
  pageSeoPages: number;
  sectionVisibilityKeys: number;
  failingConditions: string[];
}

/**
 * Produces redacted schema/validation metadata without exposing private content, emails, or tokens.
 */
export function summarizeSiteConfigDiagnostics(
  payload: Record<string, unknown>,
  expectedUid: string,
  operation: string,
  path: string
): SafeSiteConfigDiagnostics {
  const keys = Object.keys(payload);
  const missingKeys = Array.from(EXPECTED_SITE_CONFIG_PAYLOAD_KEYS).filter(
    (k) => !Object.prototype.hasOwnProperty.call(payload, k)
  );
  const unexpectedKeys = keys.filter(
    (k) => !EXPECTED_SITE_CONFIG_PAYLOAD_KEYS.has(k)
  );
  const pageSeo = payload.pageSeo as Record<string, unknown> | undefined;
  const vis = payload.sectionVisibility as Record<string, unknown> | undefined;

  return {
    operation,
    path,
    keyCount: keys.length,
    expectedKeyCount: 57,
    missingKeys,
    unexpectedKeys,
    uidMatched: Boolean(expectedUid) && payload.updatedByUid === expectedUid,
    hasUpdatedAtValue: payload.updatedAt !== undefined && payload.updatedAt !== null,
    arrayLengths: {
      aboutParagraphs: Array.isArray(payload.aboutParagraphs)
        ? payload.aboutParagraphs.length
        : -1,
      aboutExperience: Array.isArray(payload.aboutExperience)
        ? payload.aboutExperience.length
        : -1,
      businessServices: Array.isArray(payload.businessServices)
        ? payload.businessServices.length
        : -1,
      customSocialLinks: Array.isArray(payload.customSocialLinks)
        ? payload.customSocialLinks.length
        : -1,
    },
    pageSeoPages:
      pageSeo && typeof pageSeo === 'object' && !Array.isArray(pageSeo)
        ? Object.keys(pageSeo).length
        : -1,
    sectionVisibilityKeys:
      vis && typeof vis === 'object' && !Array.isArray(vis)
        ? Object.keys(vis).length
        : -1,
    failingConditions: collectAllSiteConfigRuleViolations(payload, expectedUid),
  };
}


const EXPECTED_SITE_CONFIG_PAYLOAD_KEYS = new Set<string>([
  ...SITE_CONFIG_ALLOWED_KEYS,
  'updatedByUid',
  'updatedAt',
]);

export function findSiteConfigRuleViolation(
  payload: Record<string, unknown>,
  expectedUid: string
): string | null {
  return collectAllSiteConfigRuleViolations(payload, expectedUid)[0] ?? null;
}
