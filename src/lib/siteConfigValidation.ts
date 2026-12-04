import {
  clampString,
  DEFAULT_LIVE_CONTENT,
  DEFAULT_PAGE_SEO,
  EMAIL_REGEX,
  HEX_COLOR_REGEX,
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
    .slice(0, 10);

  const safeParagraphs =
    cleanedParagraphs.length > 0
      ? cleanedParagraphs
      : [DEFAULT_LIVE_CONTENT.aboutParagraphs[0]];

  const safeExperience = source.aboutExperience
    .filter((e) => e.role.trim() || e.organization.trim())
    .slice(0, 10)
    .map((exp) => ({
      role: clampString(exp.role || 'Role', 100),
      organization: clampString(exp.organization || '', 100),
      period: clampString(exp.period || '', 50),
      summary: clampString(exp.summary || '', 300),
    }));

  const safeServices = source.businessServices
    .filter((s) => s.title.trim() || s.description.trim())
    .slice(0, 12)
    .map((svc) => ({
      title: clampString(svc.title || 'Service', 100),
      description: clampString(svc.description || '', 300),
    }));

  const safeCustomSocials = source.customSocialLinks
    .filter((l) => l.label.trim() && l.url.trim())
    .slice(0, 8)
    .map((link) => ({
      label: clampString(link.label, 60),
      url: clampString(link.url, 300),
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
    safePageSeo[key] = {
      title: clampString(entry.title || DEFAULT_PAGE_SEO[key].title, 160),
      description: clampString(
        entry.description || DEFAULT_PAGE_SEO[key].description,
        320
      ),
      keywords: clampString(entry.keywords || '', 400),
      canonicalUrl: clampString(entry.canonicalUrl || '', 300),
      ogImageUrl: clampString(entry.ogImageUrl || '', 700000),
    };
  }

  return {
    brandName: clampString(source.brandName, 100),
    heroHeading: clampString(source.heroHeading, 140),
    tagline: clampString(source.tagline, 140),
    profession: clampString(source.profession, 160),
    location: clampString(source.location, 80),
    heroDescription: clampString(source.heroDescription, 500),
    heroPortraitUrl:
      clampString(source.heroPortraitUrl, 700000) ||
      DEFAULT_LIVE_CONTENT.heroPortraitUrl,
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
    welcomeDurationMs: Math.min(
      6000,
      Math.max(2000, Number(source.welcomeDurationMs) || 3600)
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
    seoOgImageUrl: clampString(source.seoOgImageUrl, 700000),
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
