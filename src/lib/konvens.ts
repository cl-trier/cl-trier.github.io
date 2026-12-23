// single source of the KONVENS 2027 dates: the calls and dates pages, the banner and the calendar file all read them from here
// (page descriptions are plain frontmatter; tests/browser/site-metadata.spec.ts checks them against these dates)

// ISO dates; "end" is inclusive
export const DATES = {
    conference: { start: "2027-09-06", end: "2027-09-09" },
    workshops: { start: "2027-09-06", end: "2027-09-07" }, // workshops, tutorials and shared tasks: full day, then half day
    main: { start: "2027-09-07", end: "2027-09-09" }, // half day, then full days
    welcome: "2027-09-07",
    social: "2027-09-08",
    proposals: "2027-01-24",
    proposalNotification: "2027-02-15",
    paperSubmission: "2027-04-25",
    paperNotification: "2027-07-12",
    paperCameraReady: "2027-07-25",
    workshopCameraReady: "2027-08-01",
} as const;

const part = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });

const weekday = (date: string) => part(date, { weekday: "short" });
const dayOfMonth = (date: string) => date.slice(8);
const year = (date: string) => date.slice(0, 4);

const nextDay = (date: string) => {
    const next = new Date(`${date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    return next.toISOString().slice(0, 10);
};

// "Jan. 24 (Sun)"
const shortDay = (date: string) => `${part(date, { month: "short" })}. ${dayOfMonth(date)} (${weekday(date)})`;
// "Jan. 24 (Sun), 2027"
const day = (date: string) => `${shortDay(date)}, ${year(date)}`;
// "September 6–9"; both days are in the same month
const longRange = ({ start, end }: { start: string; end: string }) =>
    `${part(start, { month: "long", day: "numeric" })}–${Number(dayOfMonth(end))}`;

const { conference, workshops, main } = DATES;
const mainFull = nextDay(main.start);

// the dates as text for the .mdx pages: {D.proposals}
export const D = {
    conference: `${shortDay(conference.start)} – ${dayOfMonth(conference.end)} (${weekday(conference.end)}), ${year(conference.end)}`,
    conferenceShort: `${part(conference.start, { month: "short" })}. ${dayOfMonth(conference.start)}-${dayOfMonth(conference.end)}, ${year(conference.end)}`,
    conferenceLong: `${longRange(conference)}, ${year(conference.end)}`,
    workshopsLong: longRange(workshops),
    workshopsFull: day(workshops.start),
    workshopsFullShort: shortDay(workshops.start),
    workshopsHalf: day(workshops.end),
    workshopsHalfShort: shortDay(workshops.end),
    mainLong: longRange(main),
    mainHalf: day(main.start),
    mainFull: `${part(mainFull, { month: "short" })}. ${dayOfMonth(mainFull)}/${dayOfMonth(main.end)} (${weekday(mainFull)}/${weekday(main.end)}), ${year(main.end)}`,
    welcome: day(DATES.welcome),
    social: day(DATES.social),
    proposals: day(DATES.proposals),
    proposalNotification: day(DATES.proposalNotification),
    paperSubmission: day(DATES.paperSubmission),
    paperNotification: day(DATES.paperNotification),
    paperCameraReady: day(DATES.paperCameraReady),
    workshopCameraReady: day(DATES.workshopCameraReady),
};

// fills {D.name} in the source of a page, for the search text, which is not rendered
export const fillDates = (source: string) =>
    source.replace(/\{D\.(\w+)\}/g, (match, key: string) => (key in D ? D[key as keyof typeof D] : match));

// "Sunday, January 24, 2027"
export const fullDate = (date: string) =>
    part(date, { weekday: "long", month: "long", day: "numeric", year: "numeric" });

// the last minute of a day in Trier, with its UTC offset: "2027-01-24T23:59:00+01:00"
export const endOfDay = (date: string) => {
    const offset = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", timeZoneName: "longOffset" })
        .formatToParts(new Date(`${date}T21:00:00Z`))
        .find(({ type }) => type === "timeZoneName")!.value.replace("GMT", "");
    return `${date}T23:59:00${offset}`;
};

// "CET" in winter, "CEST" in summer
export const timeZoneName = (date: string) => (endOfDay(date).endsWith("+01:00") ? "CET" : "CEST");
