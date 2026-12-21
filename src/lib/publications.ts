export const isFlagshipVenue = (venue: string) =>
    /^(?:ACL|EMNLP|NAACL|EACL|AACL|COLING)$/i.test(venue.trim());
