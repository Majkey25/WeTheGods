// Preview builds select one treatment for the entire site, including deep links.
const name = process.env.WTG_CUT;
export const cut =
  name === 'eclipse' || name === 'fracture' || name === 'sleeves' ? name : undefined;
