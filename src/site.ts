/**
 * Facts about the product and its maker that appear on more than one page.
 * A `null` is an open question: pages show a visible "to be added" note instead of inventing an answer.
 */
export const site = {
  name: 'Lumenoir',
  appVersion: '1.1',
  /** Public support address. Required by Apple before the app is submitted for review. */
  contactEmail: 'gogl1907@icloud.com' as string | null,
  /** The people who make Lumenoir, as they want to be named in public, in both languages. */
  developers: ['Arty Brew', 'V.\u00A0Shevchenko'],
  /** Who answers the support mail. */
  supportName: 'V.\u00A0Shevchenko',
  /** Set to the App Store link on release day; the "coming soon" line then becomes a link. */
  appStoreUrl: null as string | null,
  policyDate: '2026-12-12',
};
